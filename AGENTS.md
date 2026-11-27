# AGENTS.md — MIA Lead Radar

Этот файл задаёт проектные правила поверх универсальной системы оркестрирования (`DEEPSEEK_ORCHESTRATOR.md` / глобальный скилл `deepseek-orchestrator` / OpenCode-агенты `boss` и `deepseek-worker`).

## 1. Главная документация проекта
Перед началом любой задачи обязательно прочитай:
1. [`MASTER_PROMPT.md`](./MASTER_PROMPT.md) — архитектура, стек, фиксы багов, промпты, модели ИИ.
2. [`REFERENCE_SPEC.md`](./REFERENCE_SPEC.md) — проверенные бизнес-механики, скоринг, MTProto/Tier-0 эвристики.

## 2. Ветвление Git (обязательно)
- Никогда не коммить сырые правки прямо в `main`.
- На каждую сессию / крупный блок создавай отдельную ветку:
  - например `feat/core-storage-filter`, `feat/mtproto-engine`, `feat/server-ws-auth`, `feat/frontend-ui`.
- Мерж/пуш в `main` — только после прохождения всех проверок и ревью Босса.

## 3. Стек и границы модулей
- **Backend:** Go 1.27+ (`gotd/td`, `modernc.org/sqlite` с WAL, `coder/websocket`, `log/slog`, `//go:embed`).
- **Frontend:** React 18 + TypeScript + Vite + Tailwind + Framer Motion + `@twa-dev/sdk`.
- **LLM:** OpenAI-compatible провайдер (пресеты Ollama под слабое/среднее/мощное железо + BYOK OpenRouter/OpenAI/Gemini), БЕЗ удалённых embedding API на горячем пути и БЕЗ SaaS-биллинга.

## 4. Разделение труда: Босс vs DeepSeek V4.1 Flash (MAX)
- **Босс (Hydrogen / Neon) держит у себя:** архитектуру, схемы БД, `initData` HMAC-валидацию, MTProto `FloodGate`/конкурентность, все системные промпты и финальную приёмку `git diff`.
- **DeepSeek Worker (`opencode-go/deepseek-v4.1-flash#max`) берёт блоками:**
  - `internal/storage` (миграции, CRUD, контекстные транзакции + тесты);
  - `internal/filter` (мультиязычный Tier-0 префильтр, BM25, стемминг, дедуп + unit-тесты);
  - `internal/llm` (клиент, JSON Schema fallback, пресеты железа + мок-тесты);
  - `internal/server` handlers + неблокирующий WS writer + тесты;
  - `frontend/` экраны, i18n-словари, `telegramLinks.ts`, `SetupWizard`, `LeadCard`.
- **Перед каждой функцией:** DeepSeek обязан выполнить 5-шаговый анализ механики (Раздел 0 в `MASTER_PROMPT.md`) — искать пути оптимизации и улучшения, а не копировать старый код.

## 5. Команды проверки (обязательны для Self-Review)
- Backend: `go test ./...` и `go vet ./...`
- Frontend: `npm run build` (и `npx tsc --noEmit`)
- Запрещено коммитить `.env`, `*.db`, `*.session*`, `*.log` или скомпилированные бинарники.
