# MASTER PROMPT — Полная переработка и оптимизация MIA Lead Radar

Ты — Senior Full-Stack & AI Systems Engineer (Go + TypeScript/React + MTProto + LLM Systems).
Твоя задача — **с нуля чисто спроектировать и написать** open-source self-hosted приложение **MIA Lead Radar** в этом репозитории, взяв бизнес-механику старой SaaS-версии **исключительно как референс** (см. [`REFERENCE_SPEC.md`](./REFERENCE_SPEC.md)), устранив все архитектурные, сетевые, промптовые и UI/UX-косяки, и сразу пуша чистые коммиты в GitHub (`origin main`).

---

## 1. Философия продукта (Критично!)

1. **Никакого SaaS-биллинга и костылей:**
   - Полностью вырезаем подписки, триалы, оплату Stars, lock-оверлеи (`LockOverlay`), хардкод Vercel-прокси, хардкод IP серверов и чужие/личные Telegram ID в дефолтах кода.
   - Это **локальный / self-hosted софт для открытого кода и портфолио**: любой человек скачивает репо, запускает `go run ./cmd/mia` (или `docker compose up` / бинарник), открывает `http://localhost:8080` и настраивает всё через **UI Setup Wizard** (или `.env`):
     - подключает свой LLM (локальная модель через Ollama/llama.cpp ИЛИ свой API-ключ OpenRouter / OpenAI / Gemini);
     - авторизует свой Telegram-аккаунт (MTProto через QR/телефон/код прямо из веб-UI или CLI);
     - при желании подключает токен своего Telegram-бота — и получает полноценный **Telegram Mini App** + уведомления о лидах в бота/Избранное.
2. **Двойной режим работы UI:**
   - **Standalone Web Dashboard (`localhost:8080`):** работает в обычном браузере без Telegram WebView (локальная авторизация сессии, Setup Wizard, управление аккаунтами и радаром).
   - **Telegram Mini App:** работает внутри Telegram Web, Desktop, iOS и Android, с **настоящей серверной HMAC-SHA256 валидацией `Telegram.WebApp.initData`** (никакого доверия голому `user_id` с клиента!).

---

## 2. Оптимальный стек (без оверинжиниринга)

- **Backend:** `Go 1.27+`, `github.com/gotd/td` (MTProto), `modernc.org/sqlite` (SQLite с `PRAGMA journal_mode=WAL` и `busy_timeout=5000` по умолчанию для мгновенного локального старта; опционально интерфейс `Store` с поддержкой Postgres через `pgx/v5`), `github.com/coder/websocket`, `log/slog`, `//go:embed` для раздачи собранного фронтенда прямо из одного бинарника.
- **Frontend:** `React 18` + `TypeScript` + `Vite` + `Tailwind CSS` + `Framer Motion` + `Lucide Icons` + `@twa-dev/sdk`.
- **LLM & Local Intelligence Layer:**
  - **НИКАКИХ удалённых embedding API-вызовов на горячем пути!** Раньше вызов `text-embedding` на каждое сообщение тормозил весь конвейер.
  - Заменяем на **3-уровневый локально-быстрый пайплайн** (подробности ниже).

---

## 3. Архитектура кода (вместо монолитов на 5 700 строк)

Разбей проект на строгие, тестируемые пакеты (никаких файлов по 4 000+ строк!):

```text
mia-lead-radar/
├── cmd/mia/main.go                 # Entrypoint, graceful shutdown (с таймаутом), embed UI
├── internal/
│   ├── config/                     # Чистый конфиг (.env + runtime DB settings без мёртвых флагов)
│   ├── storage/                    # Интерфейс Store + SQLite (WAL, context-aware tx) + миграции
│   ├── filter/                     # Tier-0: <1ms детерминированный + морфологический + BM25/intent префильтр
│   ├── llm/                        # Провайдер-агностичный клиент (Ollama/OpenRouter/OpenAI/Gemini), JSON Schema
│   ├── prompts/                    # Чистые, лаконичные системные промпты + few-shot примеры
│   ├── telegram/
│   │   ├── client.go               # Жизненный цикл gotd-клиента, QR/Phone auth flow
│   │   ├── ratelimit.go            # Token-bucket Rate Governor + FloodWait circuit breaker
│   │   ├── scout.go                # Глобальный поиск, разбор addlist-папок, проверка качества чатов
│   │   ├── joiner.go               # Безопасное вступление в чаты, классификация ошибок
│   │   ├── captcha.go              # Авторешение капч (кнопки, математика, Vision OCR)
│   │   ├── links.go                # Нормализация и парсинг t.me / joinchat / addlist ссылок
│   │   └── pipeline.go             # Обработка новых сообщений, дедуп, вызов filter -> llm -> notify
│   ├── bot/                        # Опциональный Telegram Bot (уведомления о лидах + кнопка Mini App + /stats)
│   ├── server/
│   │   ├── router.go               # HTTP-роутер + embed SPA + CORS + rate-limit
│   │   ├── auth.go                 # Telegram initData HMAC-SHA256 + Localhost session auth
│   │   ├── handlers_leads.go       # CRUD лидов, скрытие, icebreaker
│   │   ├── handlers_radar.go       # Настройки радара, AI-подбор фраз, score
│   │   ├── handlers_consultant.go  # Консультант, аудит радара, тренировка диалога
│   │   ├── handlers_setup.go       # Setup Wizard API (LLM key/Ollama test, MTProto login WS, Bot token)
│   │   └── ws_terminal.go          # Неблокирующий per-subscriber WebSocket writer с таймаутом
│   └── events/                     # Типизированная шина событий для Live AI Terminal
├── frontend/
│   └── src/
│       ├── lib/telegramLinks.ts    # Надёжная навигация в профиль/сообщение на Desktop/Web/iOS/Android
│       ├── lib/api.ts              # Единый типизированный API/WS клиент (initData / localhost token)
│       ├── components/             # UI-компоненты (SetupWizard, LeadCard, LeadStrip, LiveTerminal, Radar...)
│       └── pages/                  # Экраны (Feed, Radar, Consultant, Stats, Settings/Setup)
├── Dockerfile
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## 4. Оптимизация механик и исправление всех багов старого кода

### 4.1. Замена медленных embedding-моделей на сверхбыстрый локальный пайплайн + BYOK
1. **Tier 0 — Локальный префильтр в памяти (`<1 ms`, 0 сети, 0 GPU):**
   - Отсев мусора: слишком короткие сообщения, сервисные сообщения ботов/модерации, резюме соискателей (`#резюме`, `ищу работу`), HR-вакансии (`#вакансия`, `в штат`), спекулятивные объявления (`куплю/продам Stars/USDT/инвестиции`).
   - **Морфологический стемминг (RU + EN) + BM25 / взвешенный скоринг спроса:**
     - Повышаем вес маркеров **клиентского спроса/боли** (`ищу`, `нужен`, `посоветуйте`, `кто сделает`, `бюджет`, `застрял`, `не получается`, `ТЗ`, `подрядчик`) и *наказываем* маркеры **продавца/конкурента** (`сделаю`, `помогу`, `предлагаю`, `прайс`, `кейсы`, `пишите в лс`, `оказываю услуги`).
     - Убираем проблему «широких одиночных тегов» (одно слово вроде `реклама` без intent-глагола не проходит без подтверждения вторым сигналом).
   - **Ранний дедуп (in-memory LRU + DB fingerprint):** точный и нечёткий Jaccard-дедуп по автору/тексту до вызова любой LLM.
2. **Tier 1 / Tier 2 — Единый интерфейс `llm.Provider` (Локально бесплатно ИЛИ BYOK):**
   - Никакого принудительного биллинга! Пользователь выбирает провайдера в UI:
     - **Local (Ollama / llama.cpp / LM Studio, `http://localhost:11434/v1`):**
       - Рекомендуемые пресеты под обычные ПК/Mac (8–16 GB RAM): `qwen3.5:4b`, `qwen3:4b` / `qwen3:8b`, `gemma4`, `phi4-mini` (и ультра-быстрый `qwen3:1.7b` для слабого CPU в качестве преклассификатора).
       - Рекомендуемые пресеты для мощных машин (24–32+ GB RAM) или OpenRouter: **`thinkingmachines/inkling-2-mini`** (26.4B-A5.4B) и **`raon-1-mini`** (30B-A4B).
     - **Cloud BYOK (свой API-ключ пользователя):** **OpenRouter** (включая `:free` модели и `inkling-2-mini`), **OpenAI**, **Google Gemini** (OpenAI-compat endpoint) или любой custom `BaseURL`.
   - Используй **Structured Outputs (`response_format: json_schema`, strict)** с авто-фоллбэком на `json_object` для локальных моделей, не поддерживающих `json_schema`.
   - **Двухмодельная маршрутизация:** лёгкая/локальная модель (`FastModel`) для массовой квалификации лидов и подбора фраз, более умная (`SmartModel`) — для Icebreaker, Консультанта, Аудита радара и Vision-капчи.

### 4.2. Фикс критичного бага с кнопкой перехода в профиль (Desktop / Web / Mobile)
В старом `App.tsx` кнопка профиля ломалась, потому что при отсутствии `@username` код запускал гонку из 4 `setTimeout` с `tg://user?id=...` и `window.location.href`. В Telegram Web (iframe) `tg://` режется, а в Telegram Desktop `tg://user?id=...` не открывается, если клиент пользователя не закешировал `access_hash` автора.

**Как реализовать правильно (`lib/telegramLinks.ts` + backend):**
1. На бэкенде при получении сообщения **всегда** доставай `username` из `entities.Users` (и кешируй `user_id -> username` с TTL, используя `singleflight` без спама `UsersGetUsers`), а также всегда сохраняй **прямую ссылку на сообщение в чате** (`https://t.me/<chat_username>/<msg_id>` или `https://t.me/c/<channel_id>/<msg_id>`).
2. На фронтенде в карточке лида делай **чистую и предсказуемую UX-цепочку**:
   - **Кнопка 1 (Основная):**
     - Если есть `@username` -> `openTelegramLink("https://t.me/<username>")` (в браузере вне Mini App — `window.open(..., "_blank", "noopener")`). Работает везде: Web, Desktop, iOS, Android!
     - Если `@username` отсутствует, но есть ссылка на сообщение -> открываем **сообщение в чате** (`https://t.me/<chat>/<msg_id>`): это загружает чат в клиент пользователя, где автор открывается в 1 клик.
     - Дополнительный переход по ID (`https://t.me/@id<authorId>` или `tg://openmessage?user_id=<authorId>` через единичный вызов без гонок `setTimeout`) + понятный бейдж, если профиль скрыт настройками приватности Telegram.
   - **Кнопка 2 (Всегда рядом):** «Скопировать @username / ID» в 1 клик с мгновенным тостом.

### 4.3. Telegram Rate Limits, Concurrency & Надежность
- Централизованный `RateGovernor` (per-account token bucket + jitter) для всех тяжёлых MTProto-методов (`ResolveUsername`, `CheckChatInvite`, `SearchGlobal`, `JoinChannel`, `GetHistory`).
- `FloodGate` с экспоненциальным backoff и сохранением `flood_until` в БД (чтобы перезапуск контейнера не сбрасывал FloodWait и не добивал аккаунт!).
- **Запрещено:** блокирующие `time.Sleep(...)` без `select { case <-ctx.Done(): ... }`, небуферизованная запись в WebSocket без таймаута, молчаливое отбрасывание ссылок при заполнении канала (используй персистентную таблицу `link_queue` в SQLite/Postgres!).
- Graceful Shutdown HTTP-сервера с дедлайном (`context.WithTimeout(5s)`).

### 4.4. Переписывание промптов (чистота и точность)
Напиши новые, кристально ясные промпты (вместо противоречивых простыней):
1. **Lead Qualifier Prompt:** чёткое разделение «Владелец радара (продавец/заказчик по профилю)» vs «Автор сообщения», жёсткие критерии спроса vs самореклама конкурента/резюме/вакансия, шкала скоринга `0–30` (Trash) / `31–60` (Doubtful) / `61–84` (Potential) / `85–100` (Clear) + краткий `verdict` (до 15 слов) и `reasoning` (2–3 факта).
2. **Radar Phrase Suggester Prompt:** гибрид 70/30 (короткие корневые запросы 2–4 слова + живые разговорные формулировки из чатов), строго от лица покупателя/клиента.
3. **Icebreaker Prompt:** 2–3 живых предложения без клише *«Привет, увидел ваше сообщение»*, опираясь на текст лида и профиль владельца.
4. **Consultant + Audit + Roleplay Trainer Prompts:** разделённые по режимам системные промпты без смешения ролей; для Аудита — строгий JSON `ConsultantAuditResult` с `APPLY_RADAR_SETTINGS`.

### 4.5. Переработка фронтенда (чистый, быстрый, современный UI/UX)
- **Убрать тормоза:** удалить глобальное `body, body * { transition-duration: 420ms; }` и тяжёлые 5-слойные анимированные SVG из `AnimatedBackground.tsx`.
- **Дизайн-система:** тёмная и светлая темы, аккуратный лёгкий mesh-gradient фон (CSS/GPU, 60fps на любом мобильном WebView), чёткая типографика, скелетоны загрузки, плавные spring-анимации карточек/шторок (`LeadCard`), удобная панель фильтров по скору и источнику, адаптивная вёрстка под широкий десктоп-экран браузера И компактный экран Telegram Mini App.
- **Экраны:**
  1. **Setup Wizard (при первом запуске или в Настройках):** статус подключения LLM (тест пинга Ollama / OpenRouter / OpenAI прямо кнопкой), подключение MTProto-аккаунтов (телефон/код/2FA через WebSocket), опциональный Bot Token + Webhook/Polling режим.
  2. **Live Feed (Главная):** фильтр по скору (Clear / Potential / Doubtful / Hidden), полоса/лента горячих лидов, Live AI Terminal в реальном времени (неблокирующий WS).
  3. **Radar:** описание бизнеса/услуг, теги с AI-подбором (`Подобрать фразы`), локальный + AI-аудит качества радара.
  4. **AI Consultant & Training:** чат с Мией, кнопка полного аудита радара (применяет новые теги и описание в 1 клик), режим тренировки переписки по реальной карточке лида.
  5. **Stats & Logs:** понятная статистика воронки (Trash / Doubtful / Potential / Clear, сколько времени сэкономлено), статус MTProto-аккаунтов и квот/FloodGate.

---

## 5. План выполнения для следующей сессии

1. Прочитай [`REFERENCE_SPEC.md`](./REFERENCE_SPEC.md), чтобы опираться на точные доменные эвристики.
2. Сформируй план архитектуры (рекомендуется `/plan`), разбей на понятные модули.
3. Реализуй backend (`config`, `storage` SQLite WAL + миграции, `filter` Tier-0, `llm` Ollama/BYOK, `telegram` MTProto + rate governor + captcha, `server` HTTP/WS + HMAC auth).
4. Напиши unit-тесты на: `filter` (спрос vs самореклама vs вакансия), `links`, `auth` (`initData` HMAC), `storage`, `llm` (мок провайдера), `ratelimit`.
5. Реализуй чистый, быстрый frontend (`React + TS + Tailwind + Framer Motion`), встрой `dist` через `go:embed` для работы из одного бинарника.
6. Проверь сборку и тесты (`go test ./...`, `go vet ./...`, `npm run build`), проверь запуск на `localhost:8080`.
7. Сделай аккуратный `README.md` (с бейджами, схемой архитектуры, быстрым стартом за 3 шага, `.env.example`, скриншотами/описанием) и запушь чистые коммиты в GitHub (`origin main`). **Никогда не коммить `.env`, `*.db`, `*.session*` или бинарники.**
