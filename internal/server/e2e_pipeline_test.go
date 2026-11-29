package server

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/coder/websocket"

	"github.com/demonidze1337/mia-lead-radar/internal/domain"
	"github.com/demonidze1337/mia-lead-radar/internal/events"
	tier0filter "github.com/demonidze1337/mia-lead-radar/internal/filter"
	"github.com/demonidze1337/mia-lead-radar/internal/insights"
	"github.com/demonidze1337/mia-lead-radar/internal/llm"
	"github.com/demonidze1337/mia-lead-radar/internal/prompts"
	"github.com/demonidze1337/mia-lead-radar/internal/storage"
	"github.com/demonidze1337/mia-lead-radar/internal/storage/sqlite"
	"github.com/demonidze1337/mia-lead-radar/internal/telegram"
)

// e2eTransport is a deterministic AccountTransport that replays queued MTProto
// messages and honours the pipeline's minID cursor.
type e2eTransport struct {
	mu       sync.Mutex
	account  int64
	messages []telegram.IncomingMessage
}

func (t *e2eTransport) AccountID() int64 { return t.account }

func (t *e2eTransport) append(messages ...telegram.IncomingMessage) {
	t.mu.Lock()
	t.messages = append(t.messages, messages...)
	t.mu.Unlock()
}

func (t *e2eTransport) GetRecentMessages(_ context.Context, tgChatID, _ int64, minID, limit int) ([]telegram.IncomingMessage, error) {
	t.mu.Lock()
	defer t.mu.Unlock()
	out := make([]telegram.IncomingMessage, 0, len(t.messages))
	for _, message := range t.messages {
		if message.TGChatID != 0 && message.TGChatID != tgChatID {
			continue
		}
		if message.MsgID > minID {
			out = append(out, message)
		}
	}
	if limit > 0 && len(out) > limit {
		out = out[:limit]
	}
	return out, nil
}

func (t *e2eTransport) ListDialogs(context.Context, int) ([]telegram.DialogPreview, error) {
	return nil, nil
}
func (t *e2eTransport) SearchGlobal(context.Context, string, int) ([]telegram.DialogPreview, error) {
	return nil, nil
}
func (t *e2eTransport) ResolveUsername(_ context.Context, username string) (telegram.DialogPreview, error) {
	return telegram.DialogPreview{Username: username, Title: username}, nil
}
func (t *e2eTransport) CheckChatInvite(context.Context, string) (telegram.DialogPreview, bool, error) {
	return telegram.DialogPreview{}, false, nil
}
func (t *e2eTransport) JoinChannel(_ context.Context, username string, tgChatID, accessHash int64) (telegram.DialogPreview, error) {
	return telegram.DialogPreview{Username: username, TGChatID: tgChatID, AccessHash: accessHash, Title: username}, nil
}
func (t *e2eTransport) ImportInvite(context.Context, string) (telegram.DialogPreview, error) {
	return telegram.DialogPreview{}, nil
}
func (t *e2eTransport) ImportChatList(context.Context, string) ([]telegram.DialogPreview, error) {
	return nil, nil
}
func (t *e2eTransport) ReadHistory(context.Context, int64, int64, int) error { return nil }
func (t *e2eTransport) PressButton(context.Context, int64, int64, int, []byte) error {
	return nil
}
func (t *e2eTransport) SendReply(context.Context, int64, int64, int, string) error { return nil }
func (t *e2eTransport) SaveDraft(context.Context, string, int64, string) error      { return nil }
func (t *e2eTransport) DownloadMessageImage(context.Context, int64, int64, int) (string, error) {
	return "", errors.New("e2e: image download not configured")
}

// e2eLLM is a deterministic llm.Provider that records every prompt it receives.
type e2eLLM struct {
	mu       sync.Mutex
	prompts  []string
	icebreak string
}

func (f *e2eLLM) Complete(context.Context, llm.ChatRequest) (llm.ChatResponse, error) {
	return llm.ChatResponse{Content: "{}", Model: "e2e-model"}, nil
}

func (f *e2eLLM) CompleteJSON(_ context.Context, req llm.ChatRequest, target any) (llm.ChatResponse, error) {
	f.mu.Lock()
	var combined strings.Builder
	for _, message := range req.Messages {
		combined.WriteString(message.Content)
		combined.WriteString("\n")
	}
	f.prompts = append(f.prompts, combined.String())
	draft := f.icebreak
	f.mu.Unlock()
	if draft == "" {
		draft = "Hi! Saw your post about a website - happy to share a quick idea."
	}
	switch value := target.(type) {
	case *prompts.QualifyResult:
		value.Score = 88
		value.IsLead = true
		value.Category = string(domain.LeadCategoryClear)
		// Leave Lang empty so the pipeline keeps the Tier-0 detected language,
		// which is what makes the multilingual assertion meaningful.
		value.Reason = "clear buyer intent with budget"
		value.MatchedConcepts = []string{"website"}
	case *prompts.IcebreakerResult:
		value.Lang = "en"
		value.Drafts = []string{draft}
	case *prompts.AuditResult:
		value.Reply = "Tighten the broad chat tag and keep the website root."
		value.Diagnosis = "healthy funnel, one noisy tag"
		value.Recommendations = []string{"rotate broad tag", "keep stop words"}
		value.ApplyRadarSettings = &prompts.RadarPatch{
			Apply:       true,
			Description: "patched by e2e audit",
			Tags: []domain.RadarTag{
				{Phrase: "website", Kind: domain.RadarTagRoot, Weight: 1, Enabled: true},
				{Phrase: "landing page", Kind: domain.RadarTagRoot, Weight: 1, Enabled: true},
			},
			StopPhrases: []string{"giveaway"},
			Summary:     "e2e audit patch",
		}
	default:
		return llm.ChatResponse{}, fmt.Errorf("e2e: unexpected target %T", target)
	}
	return llm.ChatResponse{Content: "{}", Model: "e2e-model"}, nil
}

func (f *e2eLLM) Ping(context.Context) error { return nil }
func (f *e2eLLM) ListModels(context.Context) ([]string, error) {
	return []string{"e2e-model"}, nil
}

func (f *e2eLLM) promptContaining(substrings ...string) bool {
	f.mu.Lock()
	defer f.mu.Unlock()
	for _, prompt := range f.prompts {
		matched := true
		for _, substring := range substrings {
			if !strings.Contains(prompt, substring) {
				matched = false
				break
			}
		}
		if matched {
			return true
		}
	}
	return false
}

type e2eHarness struct {
	store     *sqlite.SQLiteStore
	bus       events.Bus
	engine    *tier0filter.Tier0Engine
	llm       *e2eLLM
	insights  *insights.Manager
	pipeline  *telegram.Pipeline
	server    *Server
	http      *httptest.Server
	client    *http.Client
	transport *e2eTransport
	radar     domain.RadarProfile
	chat      domain.Chat
	token     string
}

func newE2EHarness(t *testing.T) *e2eHarness {
	t.Helper()
	ctx := context.Background()
	store, err := sqlite.New(filepath.Join(t.TempDir(), "e2e.db"))
	if err != nil {
		t.Fatalf("sqlite.New: %v", err)
	}
	t.Cleanup(func() { _ = store.Close() })
	if err := store.Migrate(ctx); err != nil {
		t.Fatalf("Migrate: %v", err)
	}
	settings := domain.DefaultRuntimeSettings()
	settings.SetupCompleted = true
	settings.OwnerBotToken = "e2e-bot-token"
	settings.OwnerTelegramID = 42
	settings.UILanguage = "en"
	settings.MinLeadScore = 31
	settings.NoiseGuardEnabled = true
	settings.NoiseTrashThresholdPct = 75
	if err := store.SaveSettings(ctx, settings); err != nil {
		t.Fatalf("SaveSettings: %v", err)
	}
	radar, err := store.CreateRadar(ctx, domain.RadarProfile{
		Name:            "e2e radar",
		Description:     "Website design and development studio",
		TargetLanguages: []string{"en", "ru"},
		Tags: []domain.RadarTag{
			{Phrase: "website", Kind: domain.RadarTagRoot, Weight: 1, Enabled: true},
			{Phrase: "landing page", Kind: domain.RadarTagRoot, Weight: 1, Enabled: true},
			{Phrase: "сайт", Kind: domain.RadarTagRoot, Weight: 1, Enabled: true},
			{Phrase: "chat", Kind: domain.RadarTagRoot, Weight: 1, Enabled: true},
		},
		IsActive: true,
	}, domain.RadarChangeManual, "e2e bootstrap")
	if err != nil {
		t.Fatalf("CreateRadar: %v", err)
	}
	account, err := store.UpsertAccount(ctx, domain.TelegramAccount{Label: "e2e", TGUserID: 501, Status: domain.AccountStatusActive})
	if err != nil {
		t.Fatalf("UpsertAccount: %v", err)
	}
	chat, err := store.UpsertChat(ctx, domain.Chat{
		TGChatID: 500, AccessHash: 44, Username: "buyerchat", Title: "Buyer Chat",
		ChatType: domain.ChatTypeSupergroup, Status: domain.ChatStatusJoined, AssignedAccountID: account.ID,
	})
	if err != nil {
		t.Fatalf("UpsertChat: %v", err)
	}

	bus := events.NewBus(512)
	t.Cleanup(bus.Close)
	engine := tier0filter.NewEngine()
	mockLLM := &e2eLLM{}
	service := insights.NewService(store, bus)
	transport := &e2eTransport{account: account.ID}
	pipeline := telegram.NewPipeline(telegram.PipelineDeps{
		Store:        store,
		Bus:          bus,
		Filter:       engine,
		LLM:          mockLLM,
		Insights:     service,
		Transports:   []telegram.AccountTransport{transport},
		ScanInterval: 15 * time.Millisecond,
		JoinInterval: time.Hour,
		ReadInterval: time.Hour,
	})
	srv, err := New(Deps{
		Store:    store,
		Bus:      bus,
		Auth:     &Authenticator{Store: store},
		Filter:   engine,
		Insights: service,
		LLM:      mockLLM,
		Pipeline: pipeline,
		Hardware: domain.HardwareProfile{RAMBytes: 16 << 30, RAMGB: 16, CPUCores: 8, RecommendedTier: domain.HardwareTierBalanced},
	})
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	t.Cleanup(srv.Close)
	httpServer := httptest.NewServer(srv.Handler())
	t.Cleanup(httpServer.Close)
	return &e2eHarness{
		store: store, bus: bus, engine: engine, llm: mockLLM, insights: service,
		pipeline: pipeline, server: srv, http: httpServer,
		client:    &http.Client{Timeout: 20 * time.Second},
		transport: transport, radar: radar, chat: chat,
	}
}

func (h *e2eHarness) tryCall(method, path string, body any) (int, []byte, error) {
	var reader io.Reader
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			return 0, nil, fmt.Errorf("marshal body: %w", err)
		}
		reader = bytes.NewReader(raw)
	}
	request, err := http.NewRequest(method, h.http.URL+path, reader)
	if err != nil {
		return 0, nil, fmt.Errorf("build request: %w", err)
	}
	if body != nil {
		request.Header.Set("Content-Type", "application/json")
	}
	if h.token != "" {
		request.Header.Set("Authorization", "Bearer "+h.token)
	}
	response, err := h.client.Do(request)
	if err != nil {
		return 0, nil, err
	}
	defer response.Body.Close()
	payload, err := io.ReadAll(response.Body)
	if err != nil {
		return 0, nil, err
	}
	return response.StatusCode, payload, nil
}

func (h *e2eHarness) call(t *testing.T, method, path string, body any) (int, []byte) {
	t.Helper()
	status, payload, err := h.tryCall(method, path, body)
	if err != nil {
		t.Fatalf("%s %s: %v", method, path, err)
	}
	return status, payload
}

func (h *e2eHarness) mustCall(t *testing.T, method, path string, body any, target any) {
	t.Helper()
	status, payload := h.call(t, method, path, body)
	if status != http.StatusOK && status != http.StatusCreated {
		t.Fatalf("%s %s = %d: %s", method, path, status, truncateBody(payload))
	}
	if target != nil {
		if err := json.Unmarshal(payload, target); err != nil {
			t.Fatalf("decode %s %s: %v (%s)", method, path, err, truncateBody(payload))
		}
	}
}

func (h *e2eHarness) authenticateLocal(t *testing.T) {
	t.Helper()
	var body struct {
		Token string `json:"token"`
	}
	h.mustCall(t, http.MethodPost, "/api/auth/local", map[string]any{"access_code": ""}, &body)
	if body.Token == "" {
		t.Fatal("local auth returned an empty token")
	}
	h.token = body.Token
}

type wsEventLog struct {
	mu     sync.Mutex
	events []domain.Event
	types  map[domain.EventType]int
}

func newWSEventLog() *wsEventLog {
	return &wsEventLog{types: make(map[domain.EventType]int)}
}

func (l *wsEventLog) add(event domain.Event) {
	l.mu.Lock()
	l.events = append(l.events, event)
	l.types[event.Type]++
	l.mu.Unlock()
}

func (l *wsEventLog) count(eventType domain.EventType) int {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.types[eventType]
}

func (l *wsEventLog) find(eventType domain.EventType, predicate func(domain.Event) bool) (domain.Event, bool) {
	l.mu.Lock()
	defer l.mu.Unlock()
	for _, event := range l.events {
		if event.Type != eventType {
			continue
		}
		if predicate == nil || predicate(event) {
			return event, true
		}
	}
	return domain.Event{}, false
}

func eventIntData(event domain.Event, key string) int64 {
	if event.Data == nil {
		return 0
	}
	switch value := event.Data[key].(type) {
	case float64:
		return int64(value)
	case int64:
		return value
	case int:
		return int64(value)
	case json.Number:
		parsed, _ := value.Int64()
		return parsed
	default:
		return 0
	}
}

func eventStringData(event domain.Event, key string) string {
	if event.Data == nil {
		return ""
	}
	value, _ := event.Data[key].(string)
	return value
}

func readWSEvents(t *testing.T, conn *websocket.Conn, log *wsEventLog, done func(*wsEventLog) bool) {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	for !done(log) {
		_, data, err := conn.Read(ctx)
		if err != nil {
			t.Fatalf("websocket read: %v (events so far: %+v)", err, log.types)
		}
		var event domain.Event
		if err := json.Unmarshal(data, &event); err != nil {
			t.Fatalf("decode ws event: %v (%s)", err, truncateBody(data))
		}
		log.add(event)
	}
}

func TestE2EPipelineSecurityAndAnalytics(t *testing.T) {
	h := newE2EHarness(t)
	ctx := context.Background()

	// 1. Loopback local auth issues a real browser session.
	h.authenticateLocal(t)
	status, payload := h.call(t, http.MethodGet, "/api/leads?limit=1", nil)
	if status != http.StatusOK {
		t.Fatalf("authenticated /api/leads = %d: %s", status, truncateBody(payload))
	}

	// 2. Dry-run simulator must never poison the dedup cache, even twice in a row.
	buyerText := "Looking for a website developer to rebuild our bakery menu, budget 5000"
	simulateBody := map[string]any{"radar_id": h.radar.ID, "message": buyerText, "use_llm": false}
	var first, second struct {
		Eval tier0filter.EvalResult `json:"eval"`
	}
	h.mustCall(t, http.MethodPost, "/api/radars/simulate", simulateBody, &first)
	h.mustCall(t, http.MethodPost, "/api/radars/simulate", simulateBody, &second)
	if !first.Eval.Passed || !second.Eval.Passed {
		t.Fatalf("dry-run simulator rejected a valid buyer message: first=%+v second=%+v", first.Eval, second.Eval)
	}
	if first.Eval.RejectReason == tier0filter.RejectDuplicate || second.Eval.RejectReason == tier0filter.RejectDuplicate {
		t.Fatal("dry-run simulator poisoned the dedup cache")
	}
	if first.Eval.Fingerprint == "" || first.Eval.Fingerprint != second.Eval.Fingerprint {
		t.Fatalf("fragile fingerprints: %q vs %q", first.Eval.Fingerprint, second.Eval.Fingerprint)
	}

	// 3. Queue the real MTProto batch: buyer, seller promo, duplicate, broad tag,
	//    a multilingual buyer, and eight broad-tag noise messages.
	base := time.Now().UTC()
	h.transport.append(telegram.IncomingMessage{
		TGChatID: h.chat.TGChatID, MsgID: 1, AuthorID: 42, AuthorName: "Buyer", Text: buyerText, Timestamp: base,
	})
	h.transport.append(telegram.IncomingMessage{
		TGChatID: h.chat.TGChatID, MsgID: 2, AuthorID: 43, AuthorName: "Seller",
		Text: "I offer website development services, dm me for price list", Timestamp: base.Add(time.Second),
	})
	h.transport.append(telegram.IncomingMessage{
		TGChatID: h.chat.TGChatID, MsgID: 3, AuthorID: 42, AuthorName: "Buyer", Text: buyerText, Timestamp: base.Add(2 * time.Second),
	})
	h.transport.append(telegram.IncomingMessage{
		TGChatID: h.chat.TGChatID, MsgID: 4, AuthorID: 44, AuthorName: "Lurker",
		Text: "Thanks for the chat everyone, see you tomorrow", Timestamp: base.Add(3 * time.Second),
	})
	h.transport.append(telegram.IncomingMessage{
		TGChatID: h.chat.TGChatID, MsgID: 5, AuthorID: 45, AuthorName: "Покупатель",
		Text: "Ищу разработчика для сайта, бюджет 5000, нужно срочно", Timestamp: base.Add(4 * time.Second),
	})
	for i := 0; i < 8; i++ {
		h.transport.append(telegram.IncomingMessage{
			TGChatID: h.chat.TGChatID, MsgID: 6 + i, AuthorID: int64(50 + i), AuthorName: fmt.Sprintf("Noise %d", i),
			Text: fmt.Sprintf("Chat number %d is now open for everyone", i), Timestamp: base.Add(time.Duration(5+i) * time.Second),
		})
	}

	// 4. Connect the live terminal before work starts so no event is missed.
	wsCtx, wsCancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer wsCancel()
	conn, _, err := websocket.Dial(wsCtx, wsURL(h.http.URL, h.token), nil)
	if err != nil {
		t.Fatalf("websocket dial: %v", err)
	}
	defer conn.Close(websocket.StatusNormalClosure, "done")
	log := newWSEventLog()

	// 5. Run the real pipeline against the real WAL store.
	runCtx, cancelRun := context.WithCancel(ctx)
	defer cancelRun()
	runDone := make(chan error, 1)
	go func() { runDone <- h.pipeline.Run(runCtx) }()
	t.Cleanup(func() {
		cancelRun()
		select {
		case err := <-runDone:
			if err != nil {
				t.Errorf("pipeline.Run: %v", err)
			}
		case <-time.After(5 * time.Second):
			t.Error("pipeline did not stop")
		}
	})

	readWSEvents(t, conn, log, func(l *wsEventLog) bool { return l.count(domain.EventLeadNew) >= 2 })

	for _, want := range []domain.EventType{
		domain.EventTier0Rejected, domain.EventTier0Passed, domain.EventLLMQualified, domain.EventLeadNew,
	} {
		if log.count(want) == 0 {
			t.Errorf("live socket did not receive %q", want)
		}
	}
	duplicateEvent, ok := log.find(domain.EventTier0Rejected, func(event domain.Event) bool {
		return eventIntData(event, "msg_id") == 3 && eventStringData(event, "reason") == string(tier0filter.RejectDuplicate)
	})
	if !ok {
		t.Fatal("duplicate message was not rejected as a duplicate")
	}
	if duplicateEvent.Level != "info" {
		t.Errorf("duplicate event level = %q", duplicateEvent.Level)
	}
	if _, poisoned := log.find(domain.EventTier0Rejected, func(event domain.Event) bool {
		return eventIntData(event, "msg_id") == 1 && eventStringData(event, "reason") == string(tier0filter.RejectDuplicate)
	}); poisoned {
		t.Fatal("pipeline treated the first buyer message as a duplicate after dry-runs")
	}
	if _, broad := log.find(domain.EventTier0Rejected, func(event domain.Event) bool {
		return eventIntData(event, "msg_id") == 4 && eventStringData(event, "reason") == string(tier0filter.RejectBroadTagNoProof)
	}); !broad {
		t.Error("broad tag without intent proof was not rejected")
	}

	// 6. Leads are persisted exactly once per unique message.
	var leadList struct {
		Leads []domain.Lead `json:"leads"`
		Total int64         `json:"total"`
	}
	h.mustCall(t, http.MethodGet, fmt.Sprintf("/api/leads?radar_id=%d&limit=50", h.radar.ID), nil, &leadList)
	if leadList.Total != 2 || len(leadList.Leads) != 2 {
		t.Fatalf("persisted leads = %d (%d rows), want 2", leadList.Total, len(leadList.Leads))
	}
	var buyerLead, russianLead domain.Lead
	for _, lead := range leadList.Leads {
		switch lead.MsgID {
		case 1:
			buyerLead = lead
		case 5:
			russianLead = lead
		}
	}
	if buyerLead.ID == 0 || russianLead.ID == 0 {
		t.Fatalf("missing expected leads: %+v", leadList.Leads)
	}
	if buyerLead.Lang != "en" || buyerLead.LLMModel != "e2e-model" || buyerLead.Score != 88 {
		t.Fatalf("english lead = %+v", buyerLead)
	}
	if buyerLead.MsgLink != "https://t.me/buyerchat/1" {
		t.Errorf("english lead msg link = %q", buyerLead.MsgLink)
	}
	if russianLead.Lang != "ru" {
		t.Errorf("russian lead lang = %q, want ru (multilingual Tier-0)", russianLead.Lang)
	}

	// 7. Funnel actions are strictly idempotent.
	for i := 0; i < 2; i++ {
		h.mustCall(t, http.MethodPost, fmt.Sprintf("/api/leads/%d/view", buyerLead.ID), nil, nil)
		h.mustCall(t, http.MethodPost, fmt.Sprintf("/api/leads/%d/profile-opened", buyerLead.ID), nil, nil)
	}
	var funnel domain.FunnelSummary
	h.mustCall(t, http.MethodGet, fmt.Sprintf("/api/analytics/funnel?radar_id=%d&days=1", h.radar.ID), nil, &funnel)
	if funnel.ViewedCount != 1 {
		t.Fatalf("viewed count = %d, want idempotent 1", funnel.ViewedCount)
	}
	if funnel.ProfileOpenedCount != 1 {
		t.Fatalf("profile opened count = %d, want idempotent 1", funnel.ProfileOpenedCount)
	}

	// 8. Icebreaker drafts are persisted and counted once.
	var icebreaker struct {
		Lang   string   `json:"lang"`
		Drafts []string `json:"drafts"`
	}
	h.mustCall(t, http.MethodPost, fmt.Sprintf("/api/leads/%d/icebreaker", buyerLead.ID), map[string]any{
		"style": "friendly",
	}, &icebreaker)
	if len(icebreaker.Drafts) == 0 {
		t.Fatalf("icebreaker drafts = %+v", icebreaker)
	}
	storedLead, err := h.store.GetLeadByID(ctx, buyerLead.ID)
	if err != nil {
		t.Fatalf("GetLeadByID: %v", err)
	}
	if len(storedLead.Icebreakers) != 1 || storedLead.IcebreakerCount != 1 {
		t.Fatalf("icebreaker persistence = %+v (count %d)", storedLead.Icebreakers, storedLead.IcebreakerCount)
	}
	h.mustCall(t, http.MethodGet, fmt.Sprintf("/api/analytics/funnel?radar_id=%d&days=1", h.radar.ID), nil, &funnel)
	if funnel.IcebreakerCount != 1 {
		t.Fatalf("icebreaker funnel count = %d, want 1", funnel.IcebreakerCount)
	}

	// 9. False-positive learning bumps the radar version and teaches Tier-0.
	radarBefore, err := h.store.GetRadarByID(ctx, h.radar.ID)
	if err != nil {
		t.Fatalf("GetRadarByID: %v", err)
	}
	var falsePositive struct {
		Status string              `json:"status"`
		Radar  domain.RadarProfile `json:"radar"`
	}
	h.mustCall(t, http.MethodPost, fmt.Sprintf("/api/leads/%d/false-positive", buyerLead.ID), map[string]any{
		"learn_stop_words": true,
	}, &falsePositive)
	if falsePositive.Radar.Version <= radarBefore.Version {
		t.Fatalf("radar version did not advance: %d -> %d", radarBefore.Version, falsePositive.Radar.Version)
	}
	radarAfterLearn, err := h.store.GetRadarByID(ctx, h.radar.ID)
	if err != nil {
		t.Fatalf("GetRadarByID: %v", err)
	}
	if len(radarAfterLearn.LearnedStopWords) == 0 {
		t.Fatal("false-positive learning stored no stop words")
	}
	markedLead, err := h.store.GetLeadByID(ctx, buyerLead.ID)
	if err != nil {
		t.Fatalf("GetLeadByID: %v", err)
	}
	if markedLead.Status != domain.LeadStatusFalsePositive {
		t.Fatalf("lead status = %q, want false_positive", markedLead.Status)
	}

	learned := radarAfterLearn.LearnedStopWords[0]
	stopWordText := fmt.Sprintf("Need a website %s urgently, budget 3000", learned)
	h.transport.append(telegram.IncomingMessage{
		TGChatID: h.chat.TGChatID, MsgID: 14, AuthorID: 77, AuthorName: "Buyer 2",
		Text: stopWordText, Timestamp: base.Add(20 * time.Second),
	})
	readWSEvents(t, conn, log, func(l *wsEventLog) bool {
		_, found := l.find(domain.EventTier0Rejected, func(event domain.Event) bool {
			return eventIntData(event, "msg_id") == 14 && eventStringData(event, "reason") == string(tier0filter.RejectStopPhrase)
		})
		return found
	})
	h.mustCall(t, http.MethodGet, fmt.Sprintf("/api/leads?radar_id=%d&limit=50", h.radar.ID), nil, &leadList)
	if leadList.Total != 2 {
		t.Fatalf("learned stop word leaked a new lead: total = %d", leadList.Total)
	}

	// 10. Noise Guard throttles the broad tag after enough trash hits.
	var noiseGuard struct {
		Alert     *insights.NoiseAlert `json:"alert"`
		Triggered bool                 `json:"triggered"`
	}
	h.mustCall(t, http.MethodPost, "/api/analytics/noise-guard/check", map[string]any{"radar_id": h.radar.ID}, &noiseGuard)
	if !noiseGuard.Triggered || noiseGuard.Alert == nil {
		t.Fatalf("noise guard did not trigger: %+v", noiseGuard)
	}
	throttled := false
	for _, tag := range noiseGuard.Alert.ThrottledTags {
		if tag == "chat" {
			throttled = true
		}
	}
	if !throttled {
		t.Fatalf("noisy broad tag was not throttled: %+v", noiseGuard.Alert)
	}
	readWSEvents(t, conn, log, func(l *wsEventLog) bool { return l.count(domain.EventNoiseGuard) > 0 })

	// 11. Consultant audit receives real trash samples and radar history.
	var audit prompts.AuditResult
	h.mustCall(t, http.MethodPost, "/api/consultant/audit", map[string]any{
		"radar_id": h.radar.ID, "question": "What is noisy?",
	}, &audit)
	if audit.Reply == "" {
		t.Fatalf("audit reply is empty: %+v", audit)
	}
	if !h.llm.promptContaining(`"trash_samples"`, `"radar_history"`) {
		t.Fatal("audit prompt did not include trash_samples and radar_history")
	}
	if !h.llm.promptContaining("I offer website development services") {
		t.Fatal("audit prompt did not include the real rejected trash sample")
	}
	if !h.llm.promptContaining(`"version":2`) {
		t.Error("audit prompt did not include the learned radar evolution history")
	}

	// 12. Applying the AI patch persists a new radar version.
	versionBeforePatch, err := h.store.GetRadarByID(ctx, h.radar.ID)
	if err != nil {
		t.Fatalf("GetRadarByID: %v", err)
	}
	var patched domain.RadarProfile
	h.mustCall(t, http.MethodPost, "/api/consultant/apply-patch", map[string]any{
		"radar_id": h.radar.ID,
		"patch": map[string]any{
			"apply":        true,
			"description":  "patched by e2e audit",
			"summary":      "e2e audit patch",
			"stop_phrases": []string{"giveaway"},
			"tags": []domain.RadarTag{
				{Phrase: "website", Kind: domain.RadarTagRoot, Weight: 1, Enabled: true},
				{Phrase: "landing page", Kind: domain.RadarTagRoot, Weight: 1, Enabled: true},
			},
		},
	}, &patched)
	if patched.Version != versionBeforePatch.Version+1 || patched.Description != "patched by e2e audit" {
		t.Fatalf("patched radar = %+v (before %d)", patched, versionBeforePatch.Version)
	}
	var versions []domain.RadarVersion
	h.mustCall(t, http.MethodGet, fmt.Sprintf("/api/radars/%d/versions?limit=10", h.radar.ID), nil, &versions)
	if len(versions) < 3 || versions[0].ChangeSource != domain.RadarChangeAIAudit {
		t.Fatalf("radar versions = %+v", versions)
	}

	// 13. Sixteen goroutines hammer Tier-0, SQLite, the event bus, and HTTP.
	var waitGroup sync.WaitGroup
	errCh := make(chan error, 16)
	start := make(chan struct{})

	for worker := 0; worker < 4; worker++ {
		waitGroup.Add(1)
		go func(worker int) {
			defer waitGroup.Done()
			<-start
			for iteration := 0; iteration < 120; iteration++ {
				result := h.engine.Evaluate(tier0filter.CandidateInput{
					AuthorID: int64(1000 + worker),
					Text:     fmt.Sprintf("I need a website for project %d iteration %d with budget %d", worker, iteration, 2000+iteration),
				}, h.radar, nil)
				if !result.Passed {
					errCh <- fmt.Errorf("engine worker %d rejected a valid message: %s", worker, result.RejectReason)
					return
				}
			}
		}(worker)
	}

	for worker := 0; worker < 4; worker++ {
		waitGroup.Add(1)
		go func(worker int) {
			defer waitGroup.Done()
			<-start
			for iteration := 0; iteration < 25; iteration++ {
				if _, _, err := h.store.SaveLead(ctx, domain.Lead{
					RadarID: h.radar.ID, TGChatID: int64(9000 + worker), MsgID: iteration,
					AuthorID: int64(5000 + worker), AuthorName: "stress", Text: fmt.Sprintf("stress lead %d-%d", worker, iteration),
					Lang: "en", Score: 70, Category: domain.LeadCategoryPotential, Status: domain.LeadStatusNew,
				}); err != nil {
					errCh <- fmt.Errorf("store SaveLead %d-%d: %w", worker, iteration, err)
					return
				}
				if _, _, err := h.store.ListLeads(ctx, storage.LeadFilter{RadarID: h.radar.ID, Limit: 5}); err != nil {
					errCh <- fmt.Errorf("store ListLeads %d-%d: %w", worker, iteration, err)
					return
				}
				if err := h.store.IncrementDailyMetric(ctx, time.Now().UTC().Format("2006-01-02"), h.radar.ID, domain.DailyMetric{MessagesSeen: 1}); err != nil {
					errCh <- fmt.Errorf("store IncrementDailyMetric %d-%d: %w", worker, iteration, err)
					return
				}
			}
		}(worker)
	}

	for worker := 0; worker < 4; worker++ {
		waitGroup.Add(1)
		go func(worker int) {
			defer waitGroup.Done()
			<-start
			for iteration := 0; iteration < 200; iteration++ {
				h.bus.Publish(ctx, domain.Event{
					Type: domain.EventTerminalLog, Level: "info",
					Message: fmt.Sprintf("stress %d-%d", worker, iteration),
				})
				if iteration%20 == 0 {
					_ = h.bus.Recent(20)
				}
			}
		}(worker)
	}

	for worker := 0; worker < 4; worker++ {
		waitGroup.Add(1)
		go func(worker int) {
			defer waitGroup.Done()
			<-start
			for iteration := 0; iteration < 15; iteration++ {
				status, payload, err := h.tryCall(http.MethodGet, fmt.Sprintf("/api/leads?radar_id=%d&limit=5", h.radar.ID), nil)
				if err != nil {
					errCh <- fmt.Errorf("stress GET /api/leads: %w", err)
					return
				}
				if status != http.StatusOK {
					errCh <- fmt.Errorf("stress GET /api/leads = %d: %s", status, truncateBody(payload))
					return
				}
				status, payload, err = h.tryCall(http.MethodPost, "/api/radars/simulate", map[string]any{
					"radar_id": h.radar.ID,
					"message":  fmt.Sprintf("I need a website for stress project %d iteration %d, budget 4000", worker, iteration),
				})
				if err != nil {
					errCh <- fmt.Errorf("stress POST /api/radars/simulate: %w", err)
					return
				}
				if status != http.StatusOK {
					errCh <- fmt.Errorf("stress POST /api/radars/simulate = %d: %s", status, truncateBody(payload))
					return
				}
			}
		}(worker)
	}

	close(start)
	waitGroup.Wait()
	close(errCh)
	for err := range errCh {
		if err == nil {
			continue
		}
		if strings.Contains(err.Error(), "SQLITE_BUSY") || strings.Contains(err.Error(), "database is locked") {
			t.Fatalf("concurrency hazard: %v", err)
		}
		t.Fatalf("concurrency error: %v", err)
	}

	var pipelineStats telegram.PipelineStats
	h.mustCall(t, http.MethodGet, "/api/pipeline/stats", nil, &pipelineStats)
	if !pipelineStats.Running || pipelineStats.ProcessedMsgs == 0 || pipelineStats.QualifiedLeads == 0 {
		t.Fatalf("pipeline stats = %+v", pipelineStats)
	}
	if pipelineStats.LastError != "" {
		t.Fatalf("pipeline reported errors: %s", pipelineStats.LastError)
	}
}
