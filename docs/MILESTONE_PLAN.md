# MIA Lead Radar — Architecture & Milestone Plan

## 1. Ownership Matrix (Boss vs DeepSeek Worker)

- **Boss (Tech Lead / Architect — Antigravity):**
  - System architecture, package boundaries, `go.mod`, domain contracts (`internal/domain`), interfaces (`Store`, `filter.Engine`, `llm.Provider`, `events.Bus`), and canonical SQLite/Postgres-ready schema (`001_init.sql`).
  - Security boundary: Telegram `initData` HMAC-SHA256 verification + browser session auth (`internal/server/auth.go`).
  - MTProto concurrency & anti-ban: Token-bucket `RateGovernor` + persistent DB `FloodGate` (`internal/telegram/ratelimit.go`).
  - All LLM system prompts & schemas (`internal/prompts/*.go`).
  - Final `git diff` review, verification gate, and git branch/PR hygiene.

- **DeepSeek Worker (`opencode-go/deepseek-v4.1-flash#max`):**
  - Heavy module implementation, unit/integration/concurrency tests, benchmarks, and self-review loop per Milestone block.

---

## 2. Milestone Roadmap

### Milestone 1 — Core Contracts, Config, Storage (SQLite WAL) & Multilingual Tier-0 Filter (`feat/architecture-and-core`)
- **Boss:** `go.mod`, `internal/domain`, `internal/events/bus.go`, `internal/storage/store.go` + `001_init.sql`, `internal/filter/types.go`, `internal/llm/types.go`.
- **DeepSeek:**
  - `internal/config`: `.env` + defaults + cross-platform hardware RAM/CPU detector recommending LLM tier (`weak` / `balanced` / `workstation` / `byok`).
  - `internal/events`: non-blocking pub/sub event bus + bounded ring-buffer terminal history + tests.
  - `internal/storage/sqlite`: full `Store` implementation on `modernc.org/sqlite` (WAL, `busy_timeout=5000`, `foreign_keys=ON`), migrations runner, context-aware `WithTx`, all CRUD/metrics/noise-guard/queue/dedup methods + concurrency tests.
  - `internal/filter`: `<1 ms` multilingual Tier-0 engine (NFKC Unicode normalizer & script-aware tokenizer incl. CJK bigrams, 14+ language detector, modular language packs, stemmer, BM25 + buyer-intent vs seller-promo + DIY-fatigue + HR toggle + broad-tag guard, exact + Jaccard dedup, dry-run diagnostic trace) + unit tests & latency benchmarks.

### Milestone 2 — LLM Provider, Hardware Presets, Prompts & Insights/Noise Guard (`feat/llm-and-insights`)
- **Boss:** `internal/prompts/*.go` (multilingual qualifier, 70/30 phrase generator, lead-language icebreaker, AI audit with funnel + trash samples + radar history + `APPLY_RADAR_SETTINGS`, roleplay trainer).
- **DeepSeek:**
  - `internal/llm`: OpenAI-compatible client, Dual-model routing (`FastModel` + `SmartModel`), `json_schema` strict with `json_object` & fence fallback, hardware preset catalog + Ollama local model discovery + mock HTTP tests.
  - `internal/insights`: Smart Noise Guard (per-tag trash ratio detector + auto-throttle), funnel & `saved_time_seconds` calculator, CSV/JSON/Webhook exporters + tests.

### Milestone 3 — MTProto Engine, RateGovernor, FloodGate, Scout, Captcha & Owner Bot (`feat/mtproto-engine`)
- **Boss:** `internal/telegram/ratelimit.go` (token bucket + persistent DB `FloodGate`, context-cancellable `select` waits) + concurrency review.
- **DeepSeek:**
  - `internal/telegram`: `client.go` (QR/Phone/2FA + Add My Chats/folders), `links.go`, `scout.go`, `joiner.go` (full `tgerr` classification), `captcha.go` (buttons/math/Vision with `msg_id` loop guard), `pipeline.go` (DB-backed queue, `read-history`, Tier-0 -> LLM -> Storage/Events).
  - `internal/bot`: optional Owner Control Bot (alerts with deep links, `/status`, `/pause`, `/resume`, no multi-tenant billing).

### Milestone 4 — HTTP/WS Server, `initData` HMAC Auth, Setup Wizard API & Entrypoint (`feat/server-and-auth`)
- **Boss:** `internal/server/auth.go` (Telegram WebApp `initData` HMAC-SHA256 + local session token auth, zero `user_id` IDOR).
- **DeepSeek:**
  - `internal/server`: REST handlers (Setup Wizard, Radar + history + Dry-Run Simulator, Leads + funnel + Icebreaker + Export, Chats + Add My Chats, AI Consultant/Audit/Roleplay, Accounts, Analytics/Noise Guard), non-blocking per-client WS writer (`coder/websocket`), `//go:embed` SPA handler + tests.
  - `cmd/mia/main.go`: wiring + graceful shutdown with timeout.

### Milestone 5 — Frontend (React 18 + TS + Tailwind + Framer Motion) & E2E Release (`feat/frontend-ui`)
- **Boss:** Visual/UX & `telegramLinks.ts` deterministic Desktop/Web/Mobile navigation review + final E2E QA on `http://localhost:8080`.
- **DeepSeek:** `frontend/` (14-language i18n, GPU-light background, responsive Desktop + Mini App UI, Setup Wizard, LeadCard + status funnel + Icebreaker + false-lead stop-word learning, Radar Builder + Dry-Run Simulator, Live AI Terminal, AI Audit + Roleplay, Analytics/Noise Guard, optional sounds/haptics), `Dockerfile`, `docker-compose.yml`, `.env.example`, `README.md`.
