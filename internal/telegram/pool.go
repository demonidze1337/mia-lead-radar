package telegram

import (
	"context"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/demonidze1337/mia-lead-radar/internal/domain"
	"github.com/demonidze1337/mia-lead-radar/internal/storage"
)

// AccountPool manages multiple live gotd/td MTProto clients at runtime,
// enabling hot-plugging additional Telegram accounts (QR / Phone / 2FA)
// directly from the UI without restarting the server.
type AccountPool struct {
	mu          sync.RWMutex
	baseCtx     context.Context
	store       storage.Store
	pipeline    *Pipeline
	governor    *RateGovernor
	sessionsDir string
	envAppID    int
	envAppHash  string

	clients        map[int64]*MTProtoClient
	pendingClient  *MTProtoClient
	pendingCancel  context.CancelFunc
	pendingLabel   string
	pendingSlotID  int64
	nextSlotOffset int64
}

// AccountPoolConfig wires runtime multi-account management.
type AccountPoolConfig struct {
	BaseCtx     context.Context
	Store       storage.Store
	Pipeline    *Pipeline
	Governor    *RateGovernor
	SessionsDir string
	EnvAppID    int
	EnvAppHash  string
}

// NewAccountPool creates a multi-account MTProto manager.
func NewAccountPool(cfg AccountPoolConfig) *AccountPool {
	baseCtx := cfg.BaseCtx
	if baseCtx == nil {
		baseCtx = context.Background()
	}
	return &AccountPool{
		baseCtx:     baseCtx,
		store:       cfg.Store,
		pipeline:    cfg.Pipeline,
		governor:    cfg.Governor,
		sessionsDir: cfg.SessionsDir,
		envAppID:    cfg.EnvAppID,
		envAppHash:  strings.TrimSpace(cfg.EnvAppHash),
		clients:     make(map[int64]*MTProtoClient),
	}
}

// RegisterExisting registers an already-started MTProtoClient into the pool.
func (p *AccountPool) RegisterExisting(accountID int64, client *MTProtoClient) {
	if p == nil || client == nil || accountID <= 0 {
		return
	}
	p.mu.Lock()
	p.clients[accountID] = client
	p.mu.Unlock()
	if p.pipeline != nil {
		p.pipeline.AddTransport(client.Transport())
	}
}

// ResolveCredentials returns Telegram API ID and Hash from DB RuntimeSettings,
// falling back to environment variables.
func (p *AccountPool) ResolveCredentials(ctx context.Context) (int, string, error) {
	var appID int
	var appHash string
	if p.store != nil {
		if settings, err := p.store.GetSettings(ctx); err == nil {
			appID = settings.TelegramAppID
			appHash = strings.TrimSpace(settings.TelegramAppHash)
		}
	}
	if appID <= 0 {
		appID = p.envAppID
	}
	if appHash == "" {
		appHash = p.envAppHash
	}
	if appID <= 0 || appHash == "" {
		return 0, "", fmt.Errorf("%w: Telegram API ID and API Hash are not configured (get them at my.telegram.org)", domain.ErrInvalidInput)
	}
	return appID, appHash, nil
}

// HasCredentials reports whether Telegram API ID and Hash are available.
func (p *AccountPool) HasCredentials(ctx context.Context) bool {
	if p == nil {
		return false
	}
	_, _, err := p.ResolveCredentials(ctx)
	return err == nil
}

// StartConnect spawns a fresh MTProtoClient for adding a new Telegram account
// via QR code or Phone number. If appID/appHash are provided, they are persisted to settings.
func (p *AccountPool) StartConnect(ctx context.Context, method, phone, label string, appID int, appHash string) (AuthSessionState, error) {
	if p == nil {
		return AuthSessionState{}, fmt.Errorf("%w: account pool is not configured", domain.ErrInvalidInput)
	}
	if appID > 0 && strings.TrimSpace(appHash) != "" && p.store != nil {
		if settings, err := p.store.GetSettings(ctx); err == nil {
			settings.TelegramAppID = appID
			settings.TelegramAppHash = strings.TrimSpace(appHash)
			_ = p.store.SaveSettings(ctx, settings)
		}
	}
	resolvedID, resolvedHash, err := p.ResolveCredentials(ctx)
	if err != nil {
		return AuthSessionState{}, err
	}

	// Pick a unique session slot ID so each connected account gets its own session file.
	slotID := p.allocateSlotID(ctx)

	p.mu.Lock()
	if p.pendingCancel != nil {
		p.pendingCancel()
		p.pendingCancel = nil
	}
	if p.pendingClient != nil {
		_ = p.pendingClient.Close()
		p.pendingClient = nil
	}
	clientCtx, cancel := context.WithCancel(p.baseCtx)
	client, err := NewMTProtoClient(MTProtoConfig{
		AccountID:   slotID,
		AppID:       resolvedID,
		AppHash:     resolvedHash,
		SessionsDir: p.sessionsDir,
	})
	if err != nil {
		cancel()
		p.mu.Unlock()
		return AuthSessionState{}, err
	}
	p.pendingClient = client
	p.pendingCancel = cancel
	p.pendingLabel = strings.TrimSpace(label)
	p.pendingSlotID = slotID
	p.mu.Unlock()

	startCtx, startCancel := context.WithTimeout(ctx, 15*time.Second)
	defer startCancel()
	if err := client.Start(clientCtx); err != nil {
		p.clearPending(client)
		return AuthSessionState{}, fmt.Errorf("telegram connect start: %w", err)
	}
	_ = startCtx

	switch strings.ToLower(strings.TrimSpace(method)) {
	case "phone":
		if err := client.Auth().SubmitPhone(ctx, phone); err != nil {
			return client.State(), err
		}
	default:
		if err := client.Auth().StartQR(clientCtx); err != nil {
			return client.State(), err
		}
		// Give QR generator a brief moment to emit the first tg://login URL.
		deadline := time.Now().Add(3 * time.Second)
		for time.Now().Before(deadline) {
			st := client.State()
			if st.QRURL != "" || st.Step == AuthStepAuthorized || st.Step == AuthStepFailed {
				break
			}
			time.Sleep(120 * time.Millisecond)
		}
	}

	return p.checkAndFinalize(ctx, client)
}

// SubmitCode submits the Telegram SMS/app login code for the pending account.
func (p *AccountPool) SubmitCode(ctx context.Context, code string) (AuthSessionState, error) {
	client := p.getPending()
	if client == nil {
		return AuthSessionState{}, fmt.Errorf("%w: no active Telegram login session", domain.ErrInvalidInput)
	}
	if err := client.Auth().SubmitCode(ctx, code); err != nil {
		return client.State(), err
	}
	return p.checkAndFinalize(ctx, client)
}

// SubmitPassword submits the 2FA cloud password for the pending account.
func (p *AccountPool) SubmitPassword(ctx context.Context, password string) (AuthSessionState, error) {
	client := p.getPending()
	if client == nil {
		return AuthSessionState{}, fmt.Errorf("%w: no active Telegram login session", domain.ErrInvalidInput)
	}
	if err := client.Auth().SubmitPassword(ctx, password); err != nil {
		return client.State(), err
	}
	return p.checkAndFinalize(ctx, client)
}

// PendingStatus polls the current login flow state and promotes the client to active once authorized.
func (p *AccountPool) PendingStatus(ctx context.Context) (AuthSessionState, error) {
	client := p.getPending()
	if client == nil {
		return AuthSessionState{Step: AuthStepIdle, UpdatedAt: time.Now().UTC()}, nil
	}
	return p.checkAndFinalize(ctx, client)
}

// RemoveAccount stops and removes a connected MTProtoClient from the pool and pipeline.
func (p *AccountPool) RemoveAccount(accountID int64) {
	if p == nil || accountID <= 0 {
		return
	}
	p.mu.Lock()
	client, ok := p.clients[accountID]
	delete(p.clients, accountID)
	p.mu.Unlock()
	if p.pipeline != nil {
		p.pipeline.RemoveTransport(accountID)
	}
	if ok && client != nil {
		_ = client.Close()
	}
}

// FirstScout returns a Scout backed by an active transport from the pool.
func (p *AccountPool) FirstScout() *Scout {
	if p == nil || p.store == nil {
		return nil
	}
	p.mu.RLock()
	defer p.mu.RUnlock()
	for _, client := range p.clients {
		if client != nil {
			return NewScout(p.store, p.governor, client.Transport())
		}
	}
	return nil
}

// SaveDraft saves a personalized icebreaker directly into the Telegram user's DM draft box.
func (p *AccountPool) SaveDraft(ctx context.Context, username string, tgUserID int64, message string) error {
	if p == nil {
		return fmt.Errorf("%w: no Telegram account connected", domain.ErrInvalidInput)
	}
	p.mu.RLock()
	var transport AccountTransport
	for _, client := range p.clients {
		if client != nil {
			transport = client.Transport()
			break
		}
	}
	p.mu.RUnlock()
	if transport == nil {
		return fmt.Errorf("%w: connect at least one Telegram account first", domain.ErrInvalidInput)
	}
	return transport.SaveDraft(ctx, username, tgUserID, message)
}

// Close terminates all active and pending MTProto clients.
func (p *AccountPool) Close() {
	if p == nil {
		return
	}
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.pendingCancel != nil {
		p.pendingCancel()
		p.pendingCancel = nil
	}
	if p.pendingClient != nil {
		_ = p.pendingClient.Close()
		p.pendingClient = nil
	}
	for id, c := range p.clients {
		if c != nil {
			_ = c.Close()
		}
		delete(p.clients, id)
	}
}

func (p *AccountPool) getPending() *MTProtoClient {
	p.mu.RLock()
	defer p.mu.RUnlock()
	return p.pendingClient
}

func (p *AccountPool) clearPending(target *MTProtoClient) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.pendingClient == target {
		if p.pendingCancel != nil {
			p.pendingCancel()
			p.pendingCancel = nil
		}
		_ = target.Close()
		p.pendingClient = nil
	}
}

func (p *AccountPool) allocateSlotID(ctx context.Context) int64 {
	var maxID int64
	if p.store != nil {
		if accounts, err := p.store.ListAccounts(ctx); err == nil {
			for _, a := range accounts {
				if a.ID > maxID {
					maxID = a.ID
				}
			}
		}
	}
	p.mu.Lock()
	defer p.mu.Unlock()
	p.nextSlotOffset++
	candidate := maxID + p.nextSlotOffset
	if candidate <= 0 {
		candidate = time.Now().Unix()
	}
	return candidate
}

func (p *AccountPool) checkAndFinalize(ctx context.Context, client *MTProtoClient) (AuthSessionState, error) {
	state := client.State()
	if state.Step != AuthStepAuthorized || state.TGUserID <= 0 {
		return state, nil
	}
	p.mu.Lock()
	label := p.pendingLabel
	isPending := p.pendingClient == client
	if isPending {
		p.pendingClient = nil
		p.pendingCancel = nil // keep running!
		p.pendingLabel = ""
	}
	p.mu.Unlock()

	if label == "" {
		if state.Username != "" {
			label = "@" + state.Username
		} else if state.FirstName != "" {
			label = state.FirstName
		} else {
			label = "Telegram"
		}
	}
	now := time.Now().UTC()
	var savedID int64
	if p.store != nil {
		saved, err := p.store.UpsertAccount(ctx, domain.TelegramAccount{
			Label:        label,
			PhoneMasked:  state.PhoneMasked,
			TGUserID:     state.TGUserID,
			Username:     state.Username,
			FirstName:    state.FirstName,
			SessionPath:  client.SessionPath(),
			Status:       domain.AccountStatusActive,
			LastActiveAt: &now,
		})
		if err != nil {
			return state, err
		}
		savedID = saved.ID
		state.AccountID = saved.ID
	}
	if savedID <= 0 {
		savedID = client.cfg.AccountID
	}
	p.mu.Lock()
	p.clients[savedID] = client
	p.mu.Unlock()
	if p.pipeline != nil {
		p.pipeline.AddTransport(client.Transport())
	}
	return state, nil
}
