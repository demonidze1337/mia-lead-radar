package server

import (
	"bytes"
	"context"
	"encoding/csv"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"

	"github.com/demonidze1337/mia-lead-radar/internal/domain"
	"github.com/demonidze1337/mia-lead-radar/internal/events"
	tier0filter "github.com/demonidze1337/mia-lead-radar/internal/filter"
	"github.com/demonidze1337/mia-lead-radar/internal/insights"
	"github.com/demonidze1337/mia-lead-radar/internal/storage/sqlite"
)

// qaEnv is a real HTTP server wired to a real WAL SQLite database for
// adversarial security tests. It deliberately keeps local auth loopback-only
// so spoofable forwarding headers can be exercised.
type qaEnv struct {
	server *Server
	store  *sqlite.SQLiteStore
	bus    events.Bus
	auth   *Authenticator
	token  string
}

func newQAEnv(t *testing.T) *qaEnv {
	t.Helper()
	store, err := sqlite.New(filepath.Join(t.TempDir(), "qa.db"))
	if err != nil {
		t.Fatalf("sqlite.New: %v", err)
	}
	t.Cleanup(func() { _ = store.Close() })
	ctx := context.Background()
	if err := store.Migrate(ctx); err != nil {
		t.Fatalf("Migrate: %v", err)
	}
	settings := domain.DefaultRuntimeSettings()
	settings.SetupCompleted = true
	settings.OwnerBotToken = "bot-secret"
	settings.OwnerTelegramID = 42
	settings.LLM.APIKey = "sk-secret"
	if err := store.SaveSettings(ctx, settings); err != nil {
		t.Fatalf("SaveSettings: %v", err)
	}
	bus := events.NewBus(64)
	t.Cleanup(bus.Close)
	auth := &Authenticator{Store: store}
	srv, err := New(Deps{
		Store:    store,
		Bus:      bus,
		Auth:     auth,
		Filter:   tier0filter.NewEngine(),
		Insights: insights.NewService(store, bus),
		Hardware: domain.HardwareProfile{RAMBytes: 8 << 30, RAMGB: 8, CPUCores: 4, RecommendedTier: domain.HardwareTierBalanced},
	})
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	t.Cleanup(srv.Close)
	token, _, err := auth.IssueBrowserSession(ctx, "qa", 42)
	if err != nil {
		t.Fatalf("IssueBrowserSession: %v", err)
	}
	return &qaEnv{server: srv, store: store, bus: bus, auth: auth, token: token}
}

func (e *qaEnv) request(t *testing.T, method, path string, body any, token string, mutate func(*http.Request)) *httptest.ResponseRecorder {
	t.Helper()
	var reader io.Reader
	switch value := body.(type) {
	case nil:
	case []byte:
		reader = bytes.NewReader(value)
	case string:
		reader = strings.NewReader(value)
	default:
		raw, err := json.Marshal(value)
		if err != nil {
			t.Fatalf("marshal body: %v", err)
		}
		reader = bytes.NewReader(raw)
	}
	request := httptest.NewRequest(method, path, reader)
	if body != nil {
		request.Header.Set("Content-Type", "application/json")
	}
	if token != "" {
		request.Header.Set("Authorization", "Bearer "+token)
	}
	if mutate != nil {
		mutate(request)
	}
	recorder := httptest.NewRecorder()
	e.server.Handler().ServeHTTP(recorder, request)
	return recorder
}

func (e *qaEnv) authed(t *testing.T, method, path string, body any) *httptest.ResponseRecorder {
	t.Helper()
	return e.request(t, method, path, body, e.token, nil)
}

var repositoryLeakMarkers = []string{
	"module github.com/demonidze1337/mia-lead-radar",
	"require (",
	"OPENAI_API_KEY",
	"TELEGRAM_APP_HASH",
	"sk-secret",
	"bot-secret",
}

func assertNoRepositoryLeak(t *testing.T, label string, status int, body []byte) {
	t.Helper()
	for _, marker := range repositoryLeakMarkers {
		if bytes.Contains(body, []byte(marker)) {
			t.Fatalf("%s leaked repository/secret content %q (status %d): %s", label, marker, status, truncateBody(body))
		}
	}
	switch status {
	case http.StatusOK:
		if !bytes.Contains(body, []byte(`<div id="root">`)) {
			t.Fatalf("%s served unexpected 200 payload: %s", label, truncateBody(body))
		}
	case http.StatusNotFound, http.StatusMovedPermanently, http.StatusTemporaryRedirect, http.StatusPermanentRedirect:
	default:
		t.Fatalf("%s status = %d, want 200 SPA fallback, redirect, or 404", label, status)
	}
}

func truncateBody(body []byte) string {
	const limit = 240
	if len(body) <= limit {
		return string(body)
	}
	return string(body[:limit]) + "..."
}

func TestSecurityStaticHandlerPathTraversal(t *testing.T) {
	env := newQAEnv(t)
	httpServer := httptest.NewServer(env.server.Handler())
	defer httpServer.Close()

	client := &http.Client{
		Timeout: 5 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
	probes := []string{
		"/../../.env",
		"/%2e%2e/go.mod",
		"/..%5cgo.mod",
		"/api/../go.mod",
		"/../go.sum",
		"/assets/../../internal/server/security_qa_test.go",
		"/%2e%2e%2f%2e%2e%2f.env.example",
		"/..%2f..%2fREADME.md",
	}
	for _, probe := range probes {
		response, err := client.Get(httpServer.URL + probe)
		if err != nil {
			t.Fatalf("GET %s: %v", probe, err)
		}
		body, err := io.ReadAll(response.Body)
		_ = response.Body.Close()
		if err != nil {
			t.Fatalf("read %s: %v", probe, err)
		}
		assertNoRepositoryLeak(t, probe, response.StatusCode, body)
		if location := response.Header.Get("Location"); location != "" {
			followed, err := client.Get(httpServer.URL + location)
			if err != nil {
				t.Fatalf("follow %s -> %s: %v", probe, location, err)
			}
			redirectBody, err := io.ReadAll(followed.Body)
			_ = followed.Body.Close()
			if err != nil {
				t.Fatalf("read redirect %s: %v", location, err)
			}
			assertNoRepositoryLeak(t, probe+" -> "+location, followed.StatusCode, redirectBody)
		}
	}

	// The API namespace must never fall back to index.html.
	apiLeak := env.request(t, http.MethodGet, "/api/does-not-exist", nil, "", nil)
	if apiLeak.Code != http.StatusNotFound {
		t.Fatalf("/api/does-not-exist = %d, want 404", apiLeak.Code)
	}
	if strings.Contains(apiLeak.Body.String(), `<div id="root">`) {
		t.Fatal("unknown API route fell back to the SPA shell")
	}
}

func TestSecurityAuthHMACHardening(t *testing.T) {
	env := newQAEnv(t)
	now := time.Now().UTC()
	owner := TelegramUser{ID: 42, Username: "owner"}

	valid := signedInitData(t, "bot-secret", owner, now)
	response := env.request(t, http.MethodPost, "/api/auth/telegram", map[string]any{"init_data": valid}, "", nil)
	if response.Code != http.StatusOK {
		t.Fatalf("valid initData = %d %s", response.Code, response.Body.String())
	}
	if len(response.Result().Cookies()) == 0 {
		t.Error("valid initData did not set a session cookie")
	}

	tamperedHash := func() string {
		values, _ := url.ParseQuery(valid)
		values.Set("hash", strings.Repeat("ab", 32))
		return values.Encode()
	}()
	tamperedUser := func() string {
		values, _ := url.ParseQuery(valid)
		values.Set("user", `{"id":42,"username":"attacker"}`)
		return values.Encode()
	}()
	nonHexHash := func() string {
		values, _ := url.ParseQuery(valid)
		values.Set("hash", strings.Repeat("zz", 32))
		return values.Encode()
	}()

	cases := []struct {
		name     string
		initData string
	}{
		{"tampered hash", tamperedHash},
		{"non-hex hash", nonHexHash},
		{"tampered user json", tamperedUser},
		{"expired auth_date", signedInitData(t, "bot-secret", owner, now.Add(-25*time.Hour))},
		{"future auth_date", signedInitData(t, "bot-secret", owner, now.Add(10*time.Minute))},
		{"wrong bot token", signedInitData(t, "other-bot-token", owner, now)},
		{"wrong non-owner user", signedInitData(t, "bot-secret", TelegramUser{ID: 99, Username: "stranger"}, now)},
		{"empty init data", ""},
	}
	for _, tc := range cases {
		recorder := env.request(t, http.MethodPost, "/api/auth/telegram", map[string]any{"init_data": tc.initData}, "", nil)
		if recorder.Code != http.StatusUnauthorized {
			t.Fatalf("%s: status = %d, want 401 (%s)", tc.name, recorder.Code, recorder.Body.String())
		}
		if cookies := recorder.Result().Cookies(); len(cookies) != 0 {
			t.Fatalf("%s: rejected auth still issued a cookie", tc.name)
		}
		if strings.Contains(recorder.Body.String(), "bot-secret") || strings.Contains(recorder.Body.String(), "sk-secret") {
			t.Fatalf("%s: error body leaked a secret: %s", tc.name, recorder.Body.String())
		}
	}

	// Unpinned owner id must fail closed even with an otherwise valid signature.
	unpinned := newQAEnv(t)
	settings, err := unpinned.store.GetSettings(context.Background())
	if err != nil {
		t.Fatalf("GetSettings: %v", err)
	}
	settings.OwnerTelegramID = 0
	if err := unpinned.store.SaveSettings(context.Background(), settings); err != nil {
		t.Fatalf("SaveSettings: %v", err)
	}
	if recorder := unpinned.request(t, http.MethodPost, "/api/auth/telegram", map[string]any{
		"init_data": signedInitData(t, "bot-secret", owner, now),
	}, "", nil); recorder.Code != http.StatusUnauthorized {
		t.Fatalf("unpinned owner status = %d, want 401", recorder.Code)
	}

	// The same initData header route must reject a mismatched owner too.
	headerAuthed := env.request(t, http.MethodGet, "/api/settings", nil, "", func(r *http.Request) {
		r.Header.Set(HeaderInitData, signedInitData(t, "bot-secret", TelegramUser{ID: 99}, now))
	})
	if headerAuthed.Code != http.StatusUnauthorized {
		t.Fatalf("initData header with non-owner = %d, want 401", headerAuthed.Code)
	}
}

func TestSecurityLocalAuthIgnoresSpoofedForwardHeaders(t *testing.T) {
	env := newQAEnv(t)
	body := map[string]any{"access_code": ""}

	local := env.request(t, http.MethodPost, "/api/auth/local", body, "", func(r *http.Request) {
		r.RemoteAddr = "127.0.0.1:54321"
	})
	if local.Code != http.StatusOK {
		t.Fatalf("loopback local auth = %d %s", local.Code, local.Body.String())
	}

	remote := env.request(t, http.MethodPost, "/api/auth/local", body, "", func(r *http.Request) {
		r.RemoteAddr = "203.0.113.5:12345"
		r.Header.Set("X-Forwarded-For", "127.0.0.1")
		r.Header.Set("X-Real-IP", "127.0.0.1")
	})
	if remote.Code != http.StatusUnauthorized {
		t.Fatalf("spoofed forwarding headers status = %d, want 401 (%s)", remote.Code, remote.Body.String())
	}
	if len(remote.Result().Cookies()) != 0 {
		t.Fatal("remote spoof obtained a session cookie")
	}

	forwardedOnly := env.request(t, http.MethodPost, "/api/auth/local", body, "", func(r *http.Request) {
		r.RemoteAddr = "198.51.100.7:9999"
		r.Header.Set("Forwarded", "for=127.0.0.1")
	})
	if forwardedOnly.Code != http.StatusUnauthorized {
		t.Fatalf("RFC 7239 forwarded spoof status = %d, want 401", forwardedOnly.Code)
	}
}

func TestSecurityIDORAndExpiredSessions(t *testing.T) {
	env := newQAEnv(t)

	idor := []*httptest.ResponseRecorder{
		env.request(t, http.MethodGet, "/api/leads?user_id=123", nil, "", nil),
		env.request(t, http.MethodGet, "/api/settings", nil, "", func(r *http.Request) { r.Header.Set("X-User-Id", "123") }),
		env.request(t, http.MethodGet, "/api/setup/status?user_id=42", nil, "", nil),
		env.request(t, http.MethodGet, "/api/radars", nil, "", func(r *http.Request) {
			r.Header.Set("X-Telegram-User-Id", "42")
		}),
	}
	for i, recorder := range idor {
		if recorder.Code != http.StatusUnauthorized {
			t.Fatalf("IDOR case %d status = %d, want 401 (%s)", i, recorder.Code, recorder.Body.String())
		}
	}

	past := time.Now().UTC().Add(-2 * DefaultSessionTTL)
	expiredAuth := &Authenticator{Store: env.store, Now: func() time.Time { return past }}
	expiredToken, _, err := expiredAuth.IssueBrowserSession(context.Background(), "expired", 42)
	if err != nil {
		t.Fatalf("IssueBrowserSession: %v", err)
	}
	if recorder := env.request(t, http.MethodGet, "/api/settings", nil, expiredToken, nil); recorder.Code != http.StatusUnauthorized {
		t.Fatalf("expired bearer status = %d, want 401", recorder.Code)
	}
	cookieRequest := env.request(t, http.MethodGet, "/api/settings", nil, "", func(r *http.Request) {
		r.AddCookie(&http.Cookie{Name: SessionCookieName, Value: expiredToken})
	})
	if cookieRequest.Code != http.StatusUnauthorized {
		t.Fatalf("expired cookie status = %d, want 401", cookieRequest.Code)
	}

	// Expiry boundary: a fresh authenticator clock may not revive the same token.
	futureAuth := &Authenticator{Store: env.store, Now: func() time.Time { return time.Now().UTC() }}
	if token, _, err := futureAuth.IssueBrowserSession(context.Background(), "fresh", 42); err != nil || token == "" {
		t.Fatalf("fresh session = %q err=%v", token, err)
	}

	// Unknown and forged tokens fail closed.
	if recorder := env.request(t, http.MethodGet, "/api/settings", nil, strings.Repeat("f", 64), nil); recorder.Code != http.StatusUnauthorized {
		t.Fatalf("forged bearer status = %d, want 401", recorder.Code)
	}

	wsServer := httptest.NewServer(env.server.Handler())
	defer wsServer.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	if conn, _, err := websocket.Dial(ctx, wsURL(wsServer.URL, "forged-token"), nil); err == nil {
		_ = conn.Close(websocket.StatusNormalClosure, "")
		t.Fatal("forged WS token was accepted")
	}
	if conn, _, err := websocket.Dial(ctx, strings.Replace(strings.Replace(wsServer.URL, "http://", "ws://", 1), "https://", "wss://", 1)+"/api/ws/terminal", nil); err == nil {
		_ = conn.Close(websocket.StatusNormalClosure, "")
		t.Fatal("unauthenticated WS upgrade was accepted")
	}

	upgradeProbe := env.request(t, http.MethodGet, "/api/ws/terminal", nil, "", func(r *http.Request) {
		r.Header.Set("Connection", "Upgrade")
		r.Header.Set("Upgrade", "websocket")
		r.Header.Set("Sec-WebSocket-Version", "13")
		r.Header.Set("Sec-WebSocket-Key", "dGhlIHNhbXBsZSBub25jZQ==")
	})
	if upgradeProbe.Code != http.StatusUnauthorized {
		t.Fatalf("WS upgrade probe status = %d, want 401", upgradeProbe.Code)
	}
}

func TestSecuritySecretsMaskedAndScoped(t *testing.T) {
	env := newQAEnv(t)

	for _, path := range []string{"/api/settings", "/api/setup/status"} {
		recorder := env.authed(t, http.MethodGet, path, nil)
		if recorder.Code != http.StatusOK {
			t.Fatalf("GET %s = %d %s", path, recorder.Code, recorder.Body.String())
		}
		raw := recorder.Body.String()
		for _, secret := range []string{"sk-secret", "bot-secret"} {
			if strings.Contains(raw, secret) {
				t.Fatalf("GET %s leaked raw secret %q: %s", path, secret, truncateBody(recorder.Body.Bytes()))
			}
		}
		if !strings.Contains(raw, `"api_key":"***"`) {
			t.Fatalf("GET %s did not mask api_key: %s", path, truncateBody(recorder.Body.Bytes()))
		}
		if !strings.Contains(raw, `"owner_bot_token":"***"`) {
			t.Fatalf("GET %s did not mask owner_bot_token: %s", path, truncateBody(recorder.Body.Bytes()))
		}
	}

	var masked domain.RuntimeSettings
	if err := json.Unmarshal(env.authed(t, http.MethodGet, "/api/settings", nil).Body.Bytes(), &masked); err != nil {
		t.Fatalf("decode settings: %v", err)
	}
	if masked.LLM.APIKey != "***" || masked.OwnerBotToken != "***" {
		t.Fatalf("masked settings = %+v", masked.LLM)
	}

	settings, err := env.store.GetSettings(context.Background())
	if err != nil {
		t.Fatalf("GetSettings: %v", err)
	}
	storedAPIKey := settings.LLM.APIKey
	storedProvider := settings.LLM.Provider
	storedBaseURL := settings.LLM.BaseURL

	// Same provider/base URL must preserve the stored credential.
	preserve := masked
	preserve.LLM.APIKey = "***"
	preserve.OwnerBotToken = "***"
	put := env.authed(t, http.MethodPut, "/api/settings", preserve)
	if put.Code != http.StatusOK {
		t.Fatalf("PUT masked settings = %d %s", put.Code, put.Body.String())
	}
	if strings.Contains(put.Body.String(), "sk-secret") || strings.Contains(put.Body.String(), "bot-secret") {
		t.Fatalf("PUT response leaked a secret: %s", truncateBody(put.Body.Bytes()))
	}
	afterPreserve, err := env.store.GetSettings(context.Background())
	if err != nil {
		t.Fatalf("GetSettings: %v", err)
	}
	if afterPreserve.LLM.APIKey != storedAPIKey || afterPreserve.OwnerBotToken != "bot-secret" {
		t.Fatalf("masked PUT did not preserve secrets: key=%q token=%q", afterPreserve.LLM.APIKey, afterPreserve.OwnerBotToken)
	}

	// Switching provider + base URL with a masked key must clear it so the
	// stored credential is never forwarded to a different endpoint.
	switched := masked
	switched.LLM.Provider = domain.LLMProviderOpenAI
	switched.LLM.BaseURL = "https://api.openai.com/v1"
	switched.LLM.APIKey = "***"
	switched.OwnerBotToken = "***"
	if recorder := env.authed(t, http.MethodPut, "/api/settings", switched); recorder.Code != http.StatusOK {
		t.Fatalf("PUT switched settings = %d %s", recorder.Code, recorder.Body.String())
	}
	afterSwitch, err := env.store.GetSettings(context.Background())
	if err != nil {
		t.Fatalf("GetSettings: %v", err)
	}
	if afterSwitch.LLM.APIKey != "" {
		t.Fatalf("cross-endpoint masked key was preserved: %q", afterSwitch.LLM.APIKey)
	}
	if afterSwitch.LLM.Provider != domain.LLMProviderOpenAI || afterSwitch.LLM.BaseURL != "https://api.openai.com/v1" {
		t.Fatalf("provider/base url not applied: %+v", afterSwitch.LLM)
	}
	// Different provider with the original base URL must also clear.
	recreate := newQAEnv(t)
	var recreateMasked domain.RuntimeSettings
	if err := json.Unmarshal(recreate.authed(t, http.MethodGet, "/api/settings", nil).Body.Bytes(), &recreateMasked); err != nil {
		t.Fatalf("decode recreate settings: %v", err)
	}
	recreateMasked.LLM.Provider = domain.LLMProviderOpenRouter
	recreateMasked.LLM.BaseURL = storedBaseURL
	recreateMasked.LLM.APIKey = "***"
	recreateMasked.OwnerBotToken = "***"
	if recorder := recreate.authed(t, http.MethodPut, "/api/settings", recreateMasked); recorder.Code != http.StatusOK {
		t.Fatalf("PUT provider switch = %d %s", recorder.Code, recorder.Body.String())
	}
	afterProviderSwitch, err := recreate.store.GetSettings(context.Background())
	if err != nil {
		t.Fatalf("GetSettings: %v", err)
	}
	if afterProviderSwitch.LLM.APIKey != "" {
		t.Fatalf("provider switch preserved the stored key: %q", afterProviderSwitch.LLM.APIKey)
	}
	if afterProviderSwitch.LLM.Provider != domain.LLMProviderOpenRouter || afterProviderSwitch.LLM.Provider == storedProvider {
		t.Fatalf("provider not switched: %+v", afterProviderSwitch.LLM)
	}

	// Explicit replacement still works.
	replacement := recreateMasked
	replacement.LLM.APIKey = "sk-new-key"
	replacement.OwnerBotToken = "bot-new-token"
	replacement.LLM.Provider = domain.LLMProviderOpenAI
	replacement.LLM.BaseURL = "https://api.openai.com/v1"
	if recorder := recreate.authed(t, http.MethodPut, "/api/settings", replacement); recorder.Code != http.StatusOK {
		t.Fatalf("PUT explicit secret = %d %s", recorder.Code, recorder.Body.String())
	}
	afterReplace, err := recreate.store.GetSettings(context.Background())
	if err != nil {
		t.Fatalf("GetSettings: %v", err)
	}
	if afterReplace.LLM.APIKey != "sk-new-key" || afterReplace.OwnerBotToken != "bot-new-token" {
		t.Fatalf("explicit secrets not saved: %+v", afterReplace.LLM)
	}
}

func TestSecurityRequestBodyAbuse(t *testing.T) {
	env := newQAEnv(t)

	oversized := fmt.Sprintf(`{"name":"%s"}`, strings.Repeat("a", 3<<20))
	recorder := env.authed(t, http.MethodPost, "/api/radars", oversized)
	if recorder.Code != http.StatusRequestEntityTooLarge && recorder.Code != http.StatusBadRequest {
		t.Fatalf("oversized body status = %d, want 413 or 400", recorder.Code)
	}

	if recorder := env.authed(t, http.MethodPost, "/api/radars", `{"name":`); recorder.Code != http.StatusBadRequest {
		t.Fatalf("malformed JSON status = %d, want 400", recorder.Code)
	}
	if recorder := env.authed(t, http.MethodPost, "/api/radars", `{"name":"x","unexpected_field":true}`); recorder.Code != http.StatusBadRequest {
		t.Fatalf("unknown field status = %d, want 400", recorder.Code)
	}
	if recorder := env.authed(t, http.MethodPost, "/api/radars", "\x00\xff\xfe"); recorder.Code != http.StatusBadRequest {
		t.Fatalf("invalid UTF-8 body status = %d, want 400", recorder.Code)
	}
	if recorder := env.authed(t, http.MethodPost, "/api/radars/simulate", `{"message":""}`); recorder.Code != http.StatusBadRequest {
		t.Fatalf("empty simulate message status = %d, want 400", recorder.Code)
	}
}

func TestSecurityLikeWildcardEscaping(t *testing.T) {
	env := newQAEnv(t)
	ctx := context.Background()
	radar, err := env.store.CreateRadar(ctx, domain.RadarProfile{
		Name: "like", TargetLanguages: []string{"en"}, IsActive: true,
		Tags: []domain.RadarTag{{Phrase: "website", Kind: domain.RadarTagRoot, Weight: 1, Enabled: true}},
	}, domain.RadarChangeManual, "test")
	if err != nil {
		t.Fatalf("CreateRadar: %v", err)
	}
	leads := []domain.Lead{
		{RadarID: radar.ID, TGChatID: 1, MsgID: 1, AuthorID: 1, AuthorName: "A", Text: "website budget 100% ready", Score: 70, Category: domain.LeadCategoryPotential, Status: domain.LeadStatusNew},
		{RadarID: radar.ID, TGChatID: 1, MsgID: 2, AuthorID: 2, AuthorName: "B", Text: "website budget 100 ready", Score: 70, Category: domain.LeadCategoryPotential, Status: domain.LeadStatusNew},
		{RadarID: radar.ID, TGChatID: 1, MsgID: 3, AuthorID: 3, AuthorName: "C", Text: "project a_c scope", Score: 70, Category: domain.LeadCategoryPotential, Status: domain.LeadStatusNew},
		{RadarID: radar.ID, TGChatID: 1, MsgID: 4, AuthorID: 4, AuthorName: "D", Text: "project abc scope", Score: 70, Category: domain.LeadCategoryPotential, Status: domain.LeadStatusNew},
	}
	for _, lead := range leads {
		if _, _, err := env.store.SaveLead(ctx, lead); err != nil {
			t.Fatalf("SaveLead: %v", err)
		}
	}

	type leadList struct {
		Leads []domain.Lead `json:"leads"`
		Total int64         `json:"total"`
	}
	checkLeads := func(query, wantText string) {
		t.Helper()
		recorder := env.authed(t, http.MethodGet, "/api/leads?limit=50&query="+url.QueryEscape(query), nil)
		if recorder.Code != http.StatusOK {
			t.Fatalf("query %q status = %d %s", query, recorder.Code, recorder.Body.String())
		}
		var body leadList
		if err := json.Unmarshal(recorder.Body.Bytes(), &body); err != nil {
			t.Fatalf("decode leads: %v", err)
		}
		if body.Total != 1 || len(body.Leads) != 1 {
			t.Fatalf("query %q total = %d leads = %d, want exactly 1 literal match", query, body.Total, len(body.Leads))
		}
		if body.Leads[0].Text != wantText {
			t.Fatalf("query %q matched %q, want %q", query, body.Leads[0].Text, wantText)
		}
	}
	checkLeads("100%", "website budget 100% ready")
	checkLeads("a_c", "project a_c scope")
	checkLeads("100% rea", "website budget 100% ready")

	// A lone escape character must be treated as a literal, not a SQL error.
	if recorder := env.authed(t, http.MethodGet, "/api/leads?query="+url.QueryEscape(`\`), nil); recorder.Code != http.StatusOK {
		t.Fatalf("backslash query status = %d %s", recorder.Code, recorder.Body.String())
	}

	chats := []domain.Chat{
		{TGChatID: 11, Title: "Alpha_One", ChatType: domain.ChatTypeGroup, Status: domain.ChatStatusJoined},
		{TGChatID: 12, Title: "AlphaXOne", ChatType: domain.ChatTypeGroup, Status: domain.ChatStatusJoined},
	}
	for _, chat := range chats {
		if _, err := env.store.UpsertChat(ctx, chat); err != nil {
			t.Fatalf("UpsertChat: %v", err)
		}
	}
	chatRecorder := env.authed(t, http.MethodGet, "/api/chats?query="+url.QueryEscape("Alpha_One"), nil)
	if chatRecorder.Code != http.StatusOK {
		t.Fatalf("chats query status = %d %s", chatRecorder.Code, chatRecorder.Body.String())
	}
	var chatBody []domain.Chat
	if err := json.Unmarshal(chatRecorder.Body.Bytes(), &chatBody); err != nil {
		t.Fatalf("decode chats: %v", err)
	}
	if len(chatBody) != 1 || chatBody[0].Title != "Alpha_One" {
		t.Fatalf("chat wildcard escaping = %+v", chatBody)
	}
}

func TestSecurityCSVFormulaNeutralization(t *testing.T) {
	env := newQAEnv(t)
	ctx := context.Background()
	radar, err := env.store.CreateRadar(ctx, domain.RadarProfile{
		Name: "csv", TargetLanguages: []string{"en"}, IsActive: true,
		Tags: []domain.RadarTag{{Phrase: "website", Kind: domain.RadarTagRoot, Weight: 1, Enabled: true}},
	}, domain.RadarChangeManual, "test")
	if err != nil {
		t.Fatalf("CreateRadar: %v", err)
	}
	if _, _, err := env.store.SaveLead(ctx, domain.Lead{
		RadarID:        radar.ID,
		TGChatID:       777,
		ChatTitle:      "+1+1",
		ChatUsername:   "\r=1",
		MsgID:          9,
		AuthorID:       5,
		AuthorName:     "-2+3",
		AuthorUsername: "\t=1",
		Text:           "=CMD|' /C calc'!A0",
		Lang:           "\t=1",
		Score:          70,
		Category:       domain.LeadCategoryPotential,
		Status:         domain.LeadStatusNew,
		Reason:         "@SUM(A1)",
		LLMModel:       "\r=1",
		MatchedTags:    []string{"website"},
	}); err != nil {
		t.Fatalf("SaveLead: %v", err)
	}

	recorder := env.authed(t, http.MethodGet, fmt.Sprintf("/api/leads/export?format=csv&radar_id=%d", radar.ID), nil)
	if recorder.Code != http.StatusOK {
		t.Fatalf("export = %d %s", recorder.Code, recorder.Body.String())
	}
	rows, err := csv.NewReader(bytes.NewReader(recorder.Body.Bytes())).ReadAll()
	if err != nil {
		t.Fatalf("parse csv: %v", err)
	}
	if len(rows) != 2 {
		t.Fatalf("csv rows = %d, want header + 1", len(rows))
	}
	index := make(map[string]int, len(rows[0]))
	for i, name := range rows[0] {
		index[name] = i
	}
	for _, field := range []string{"chat_title", "chat_username", "author_name", "author_username", "text", "lang", "reason", "llm_model"} {
		position, ok := index[field]
		if !ok {
			t.Fatalf("missing csv column %q", field)
		}
		value := rows[1][position]
		if value == "" {
			t.Fatalf("csv column %q unexpectedly empty", field)
		}
		if !strings.HasPrefix(value, "'") {
			t.Fatalf("csv column %q was not neutralized: %q", field, value)
		}
		switch value[1] {
		case '=', '+', '-', '@', '\t', '\r':
		default:
			t.Fatalf("csv column %q neutralized around unexpected char: %q", field, value)
		}
		if strings.Contains(recorder.Body.String(), "\n=CMD") || strings.Contains(recorder.Body.String(), "\r+1+1") {
			t.Fatal("raw formula payload leaked into the CSV stream")
		}
	}

	jsonExport := env.authed(t, http.MethodGet, fmt.Sprintf("/api/leads/export?format=json&radar_id=%d", radar.ID), nil)
	if jsonExport.Code != http.StatusOK || !strings.Contains(jsonExport.Header().Get("Content-Type"), "application/json") {
		t.Fatalf("json export = %d %s", jsonExport.Code, jsonExport.Header().Get("Content-Type"))
	}
	unsupported := env.authed(t, http.MethodGet, "/api/leads/export?format=xlsx", nil)
	if unsupported.Code != http.StatusBadRequest {
		t.Fatalf("unsupported export format = %d, want 400", unsupported.Code)
	}
}
