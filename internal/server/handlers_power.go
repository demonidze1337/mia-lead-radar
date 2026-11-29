package server

import (
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/demonidze1337/mia-lead-radar/internal/domain"
	tier0filter "github.com/demonidze1337/mia-lead-radar/internal/filter"
	"github.com/demonidze1337/mia-lead-radar/internal/prompts"
)

func (s *Server) handleAccountCredentials(w http.ResponseWriter, r *http.Request) {
	configured := false
	appID := 0
	if s.deps.Accounts != nil {
		if id, _, err := s.deps.Accounts.ResolveCredentials(r.Context()); err == nil {
			configured = true
			appID = id
		}
	} else if s.deps.Telegram != nil {
		configured = true
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"configured": configured,
		"app_id":     appID,
	})
}

func (s *Server) handleAccountConnectStart(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Method  string `json:"method"` // "qr" | "phone"
		Phone   string `json:"phone"`
		Label   string `json:"label"`
		AppID   int    `json:"app_id"`
		AppHash string `json:"app_hash"`
	}
	if !decodeJSON(w, r, &body) {
		return
	}
	if s.deps.Accounts == nil {
		writeError(w, fmt.Errorf("%w: multi-account pool is not configured", domain.ErrInvalidInput))
		return
	}
	state, err := s.deps.Accounts.StartConnect(r.Context(), body.Method, body.Phone, body.Label, body.AppID, body.AppHash)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, state)
}

func (s *Server) handleAccountConnectCode(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Code string `json:"code"`
	}
	if !decodeJSON(w, r, &body) {
		return
	}
	if s.deps.Accounts == nil {
		writeError(w, fmt.Errorf("%w: multi-account pool is not configured", domain.ErrInvalidInput))
		return
	}
	state, err := s.deps.Accounts.SubmitCode(r.Context(), body.Code)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, state)
}

func (s *Server) handleAccountConnectPassword(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Password string `json:"password"`
	}
	if !decodeJSON(w, r, &body) {
		return
	}
	if s.deps.Accounts == nil {
		writeError(w, fmt.Errorf("%w: multi-account pool is not configured", domain.ErrInvalidInput))
		return
	}
	state, err := s.deps.Accounts.SubmitPassword(r.Context(), body.Password)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, state)
}

func (s *Server) handleAccountConnectStatus(w http.ResponseWriter, r *http.Request) {
	if s.deps.Accounts == nil {
		writeError(w, fmt.Errorf("%w: multi-account pool is not configured", domain.ErrInvalidInput))
		return
	}
	state, err := s.deps.Accounts.PendingStatus(r.Context())
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, state)
}

func (s *Server) handleChatPause(w http.ResponseWriter, r *http.Request) {
	id, err := parseID(r.PathValue("id"))
	if err != nil {
		writeError(w, err)
		return
	}
	var body struct {
		Paused bool `json:"paused"`
	}
	if !decodeJSON(w, r, &body) {
		return
	}
	if err := s.deps.Store.SetChatPaused(r.Context(), id, body.Paused); err != nil {
		writeError(w, err)
		return
	}
	chat, err := s.deps.Store.GetChatByID(r.Context(), id)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, chat)
}

func (s *Server) handleChatsPauseNoisy(w http.ResponseWriter, r *http.Request) {
	var body struct {
		MinMessages int64 `json:"min_messages"`
	}
	_ = decodeOptionalJSON(r, &body)
	if body.MinMessages <= 0 {
		body.MinMessages = 100
	}
	paused, err := s.deps.Store.PauseNoisyChats(r.Context(), body.MinMessages)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"paused": paused})
}

func (s *Server) handleLeadCRM(w http.ResponseWriter, r *http.Request) {
	id, err := parseID(r.PathValue("id"))
	if err != nil {
		writeError(w, err)
		return
	}
	var body struct {
		CRMStage      domain.CRMStage `json:"crm_stage"`
		Notes         string          `json:"notes"`
		FollowUpHours int             `json:"followup_hours"`
		ClearFollowUp bool            `json:"clear_followup"`
	}
	if !decodeJSON(w, r, &body) {
		return
	}
	existing, err := s.deps.Store.GetLeadByID(r.Context(), id)
	if err != nil {
		writeError(w, err)
		return
	}
	stage := body.CRMStage
	if stage == "" {
		stage = existing.CRMStage
	}
	followUpAt := existing.FollowUpAt
	if body.ClearFollowUp {
		followUpAt = nil
	} else if body.FollowUpHours > 0 {
		t := time.Now().UTC().Add(time.Duration(body.FollowUpHours) * time.Hour)
		followUpAt = &t
	}
	updated, err := s.deps.Store.UpdateLeadCRM(r.Context(), id, stage, body.Notes, followUpAt)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, updated)
}

func (s *Server) handleLeadDraft(w http.ResponseWriter, r *http.Request) {
	id, err := parseID(r.PathValue("id"))
	if err != nil {
		writeError(w, err)
		return
	}
	var body struct {
		Message string `json:"message"`
	}
	if !decodeJSON(w, r, &body) {
		return
	}
	msg := strings.TrimSpace(body.Message)
	if msg == "" {
		writeError(w, fmt.Errorf("%w: draft message is required", domain.ErrInvalidInput))
		return
	}
	lead, err := s.deps.Store.GetLeadByID(r.Context(), id)
	if err != nil {
		writeError(w, err)
		return
	}
	if s.deps.Accounts == nil {
		writeError(w, fmt.Errorf("%w: connect a Telegram account first to save drafts", domain.ErrInvalidInput))
		return
	}
	if err := s.deps.Accounts.SaveDraft(r.Context(), lead.AuthorUsername, lead.AuthorID, msg); err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"saved": true, "username": lead.AuthorUsername})
}

func (s *Server) handleLeadMuteAuthor(w http.ResponseWriter, r *http.Request) {
	id, err := parseID(r.PathValue("id"))
	if err != nil {
		writeError(w, err)
		return
	}
	var body struct {
		Muted bool `json:"muted"`
	}
	if err := decodeOptionalJSON(r, &body); err != nil {
		writeError(w, err)
		return
	}
	lead, err := s.deps.Store.GetLeadByID(r.Context(), id)
	if err != nil {
		writeError(w, err)
		return
	}
	if lead.AuthorID <= 0 {
		writeError(w, fmt.Errorf("%w: lead has no author_id", domain.ErrInvalidInput))
		return
	}
	if err := s.deps.Store.SetAuthorMuted(r.Context(), lead.AuthorID, body.Muted); err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"author_id": lead.AuthorID, "muted": body.Muted})
}

func (s *Server) handleRadarTemplates(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, prompts.DefaultRadarTemplates())
}

func (s *Server) handleRadarReplay(w http.ResponseWriter, r *http.Request) {
	id, err := parseID(r.PathValue("id"))
	if err != nil {
		writeError(w, err)
		return
	}
	radar, err := s.deps.Store.GetRadarByID(r.Context(), id)
	if err != nil {
		writeError(w, err)
		return
	}
	if s.deps.Filter == nil {
		writeError(w, fmt.Errorf("%w: Tier-0 engine is not configured", domain.ErrInvalidInput))
		return
	}
	limit := intQuery(r.URL.Query().Get("limit"), 100)
	messages, err := s.deps.Store.ListRecentMessages(r.Context(), limit)
	if err != nil {
		writeError(w, err)
		return
	}
	throttles := make(map[string]time.Time)
	if stats, err := s.deps.Store.ListTagStats(r.Context(), radar.ID); err == nil {
		now := time.Now().UTC()
		for _, stat := range stats {
			if stat.ThrottledUntil != nil && stat.ThrottledUntil.After(now) {
				throttles[stat.Tag] = *stat.ThrottledUntil
			}
		}
	}
	out := domain.ReplayResult{
		TotalMessages: len(messages),
		Matches:       make([]domain.ReplayMatch, 0),
	}
	for _, msg := range messages {
		eval := s.deps.Filter.Evaluate(tier0filter.CandidateInput{
			ChatID:     msg.TGChatID,
			MsgID:      msg.MsgID,
			AuthorID:   msg.AuthorID,
			AuthorName: msg.AuthorName,
			Text:       msg.Text,
			Timestamp:  msg.CreatedAt,
			DryRun:     true,
		}, radar, throttles)
		if eval.Passed {
			out.PassedCount++
			out.Matches = append(out.Matches, domain.ReplayMatch{
				ChatTitle:   msg.ChatTitle,
				AuthorName:  msg.AuthorName,
				Text:        msg.Text,
				Passed:      true,
				Tier0Score:  eval.Score,
				MatchedTags: eval.MatchedTags,
				CreatedAt:   msg.CreatedAt.Format(time.RFC3339),
			})
		} else {
			out.RejectedCount++
			out.EstTokensSaved += 420 // avg tokens saved per skipped LLM call
		}
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handleRadarExport(w http.ResponseWriter, r *http.Request) {
	id, err := parseID(r.PathValue("id"))
	if err != nil {
		writeError(w, err)
		return
	}
	radar, err := s.deps.Store.GetRadarByID(r.Context(), id)
	if err != nil {
		writeError(w, err)
		return
	}
	exportPayload := map[string]any{
		"schema":              "mia-lead-radar/v1.1",
		"exported_at":         time.Now().UTC().Format(time.RFC3339),
		"name":                radar.Name,
		"description":         radar.Description,
		"mode":                radar.Mode,
		"case_studies":        radar.CaseStudies,
		"target_languages":    radar.TargetLanguages,
		"tags":                radar.Tags,
		"stop_phrases":        radar.StopPhrases,
		"allow_hr_vacancies":  radar.AllowHRVacancies,
		"allow_partnerships":  radar.AllowPartnerships,
	}
	w.Header().Set("Content-Disposition", fmt.Sprintf("attachment; filename=\"radar-%d.json\"", radar.ID))
	writeJSON(w, http.StatusOK, exportPayload)
}

func (s *Server) handleRadarImport(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Name              string            `json:"name"`
		Description       string            `json:"description"`
		Mode              domain.RadarMode  `json:"mode"`
		CaseStudies       string            `json:"case_studies"`
		TargetLanguages   []string          `json:"target_languages"`
		Tags              []domain.RadarTag `json:"tags"`
		StopPhrases       []string          `json:"stop_phrases"`
		AllowHRVacancies  bool              `json:"allow_hr_vacancies"`
		AllowPartnerships bool              `json:"allow_partnerships"`
	}
	if !decodeJSON(w, r, &body) {
		return
	}
	if strings.TrimSpace(body.Name) == "" {
		body.Name = "Imported Radar"
	}
	created, err := s.deps.Store.CreateRadar(r.Context(), domain.RadarProfile{
		Name:              body.Name,
		Description:       body.Description,
		Mode:              body.Mode,
		CaseStudies:       body.CaseStudies,
		TargetLanguages:   body.TargetLanguages,
		Tags:              body.Tags,
		StopPhrases:       body.StopPhrases,
		AllowHRVacancies:  body.AllowHRVacancies,
		AllowPartnerships: body.AllowPartnerships,
		IsActive:          true,
	}, domain.RadarChangeWizard, "imported from JSON")
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, created)
}
