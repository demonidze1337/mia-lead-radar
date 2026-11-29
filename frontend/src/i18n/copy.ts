import type { Language } from './index';

export interface UICopy {
  // Brand & shell
  selfHostedBadge: string;
  quickChecklist: string;
  checklistSubtitle: string;
  checkLLM: string;
  checkTelegram: string;
  checkRadar: string;
  checkPipeline: string;
  configured: string;
  needsSetup: string;
  configure: string;

  // Categories & Lead statuses
  catClear: string;
  catPotential: string;
  catDoubtful: string;
  catTrash: string;
  stNew: string;
  stInProgress: string;
  stReplied: string;
  stClosed: string;
  stFalsePositive: string;
  stHidden: string;

  // Pipeline & Account & Chat statuses
  pipeRunning: string;
  pipePaused: string;
  pipeStopped: string;
  accActive: string;
  accFlood: string;
  accPending: string;
  accBanned: string;
  accFull: string;
  accDisabled: string;
  chatJoined: string;
  chatQueued: string;
  chatValidating: string;
  chatApproval: string;
  chatBad: string;
  chatBanned: string;
  chatSkipped: string;

  // Dashboard
  eyebrowOverview: string;
  lastNDays: (n: number) => string;
  statusHealthy: string;
  statusClean: string;
  clearCountLabel: (n: number) => string;
  minScoreHint: (n: number) => string;
  accountsSummary: (active: number, flood: number) => string;
  minutesShort: string;
  noiseBannerText: (pct: string, count: number) => string;
  openAnalytics: string;
  noLeadsHint: string;

  // Leads & LeadCard
  eyebrowLeads: string;
  categoryFilter: string;
  statusFilter: string;
  loadMore: (n: number) => string;
  unknownAuthor: string;
  learnStopCheckbox: string;
  iceStyleConsultative: string;
  iceStyleDirect: string;
  iceStyleQuestion: string;
  openInTelegram: string;
  copyDraft: string;

  // Radar
  eyebrowRadar: string;
  radarNameLabel: string;
  radarNamePlaceholder: string;
  radarActiveLabel: string;
  offerLabel: string;
  offerPlaceholder: string;
  targetLanguagesLabel: string;
  tagsHint7030: string;
  tagPlaceholder: string;
  tagRootLabel: string;
  tagLiveLabel: string;
  stopPlaceholder: string;
  learnedEmptyHint: string;
  simTitle: string;
  simPlaceholder: string;
  simUseLLM: string;
  simSaveFirst: string;
  simAddDescFirst: string;
  simScoreLabel: string;
  simMatchedLabel: string;
  simBM25: string;
  simIntent: string;
  simDIY: string;
  simSeller: string;
  simLLMVerdict: string;
  versionSourceManual: string;
  versionSourceAudit: string;
  versionSourceWizard: string;
  versionSourceAuto: string;

  // Terminal
  eyebrowTerminal: string;
  wsOpen: string;
  wsClosed: string;
  wsError: string;
  liveStreamTitle: string;
  eventsCount: (n: number) => string;
  lvlAll: string;
  lvlInfo: string;
  lvlWarn: string;
  lvlError: string;
  lvlSuccess: string;
  clearLog: string;

  // Consultant
  eyebrowConsultant: string;
  tabAudit: string;
  tabRoleplay: string;
  selectRadar: string;
  selectLead: string;
  auditPlaceholder: string;
  applyPatchTitle: string;
  roleplayPlaceholder: string;
  resetDialog: string;
  moodInterested: string;
  moodSkeptical: string;
  moodBusy: string;
  moodReady: string;
  auditEmptyHint: string;
  roleplayEmptyHint: string;

  // Chats & Accounts
  eyebrowChats: string;
  chatsCount: (n: number) => string;
  dailyJoins: (n: number) => string;
  membersCount: (n: string) => string;
  msgPerHour: string;
  lastMsg: (id: number) => string;
  linksLabel: string;
  linksPlaceholder: string;
  confirmDeleteAccount: string;
  floodLeft: (t: string) => string;

  // Analytics
  eyebrowAnalytics: string;
  daysOption: (n: number) => string;
  noNoisyTagsMsg: string;
  throttledBadge: (n: number) => string;
  colTag: string;
  colHits: string;
  colTrash: string;
  colFP: string;
  noiseWarningLine: (pct: string) => string;

  // Setup Wizard
  stepLLM: string;
  stepTelegram: string;
  stepBot: string;
  hwRAM: string;
  hwCPU: string;
  hwCores: (n: number) => string;
  hwTier: string;
  hwOS: string;
  tierWeak: string;
  tierBalanced: string;
  tierWorkstation: string;
  tierBYOK: string;
  presetLocalFree: string;
  presetBYOK: string;
  baseURL: string;
  apiKeyOptional: string;
  connectedOK: string;
  modelsFound: (n: number) => string;
  connectionFailed: string;
  loginByQR: string;
  loginByPhone: string;
  qrPlaceholder: string;
  qrShow: string;
  qrRefresh: string;
  phonePlaceholder: string;
  importLaterHint: string;
  botDescription: string;
  botTokenLabel: string;
  ownerIdLabel: string;
  autoReadLabel: string;
  autoJoinLabel: string;
  authIdle: string;
  authQRPending: string;
  authPhoneCode: string;
  auth2FA: string;
  authAuthorized: string;
  authFailed: string;

  // Settings
  eyebrowSettings: string;
  secGeneral: string;
  secLLM: string;
  secGuardrails: string;
  minLeadScore: string;
  providerLabel: string;
  presetIdLabel: string;
  timeoutSecLabel: string;
  setupDone: string;
  setupPending: string;

  // HelpTip (?) explanations — plain human language!
  help: {
    funnel: string;
    savedTime: string;
    noiseGuard: string;
    radarScore: string;
    radarActive: string;
    radarOffer: string;
    radarLangs: string;
    radarTags: string;
    radarStopPhrases: string;
    radarLearnedStops: string;
    radarHR: string;
    radarPartnerships: string;
    simulator: string;
    simulatorLLM: string;
    versions: string;
    leadScore: string;
    leadLinks: string;
    leadIcebreaker: string;
    leadFalsePositive: string;
    leadRoleplay: string;
    leadExport: string;
    terminalPipeline: string;
    audit: string;
    roleplay: string;
    floodGate: string;
    importChats: string;
    enqueueLinks: string;
    noisyTags: string;
    trashSamples: string;
    hwDetection: string;
    llmFastSmart: string;
    llmApiKey: string;
    ownerBot: string;
    autoRead: string;
    autoJoin: string;
    webhook: string;
    minScore: string;
    noiseThreshold: string;
  };
}

const ruCopy: UICopy = {
  selfHostedBadge: 'Локальный сервер',
  quickChecklist: 'Готовность системы',
  checklistSubtitle: 'Проверьте 4 базовых шага, чтобы радар начал ловить клиентов',
  checkLLM: 'Нейросеть (ИИ)',
  checkTelegram: 'Аккаунт Telegram',
  checkRadar: 'Активный радар',
  checkPipeline: 'Сбор сообщений',
  configured: 'Готово',
  needsSetup: 'Не настроено',
  configure: 'Настроить',

  catClear: 'Явный лид',
  catPotential: 'Потенциальный',
  catDoubtful: 'Сомнительный',
  catTrash: 'Мусор',
  stNew: 'Новый',
  stInProgress: 'В работе',
  stReplied: 'Ответил',
  stClosed: 'Закрыт',
  stFalsePositive: 'Ложный',
  stHidden: 'Скрыт',

  pipeRunning: 'Работает',
  pipePaused: 'На паузе',
  pipeStopped: 'Остановлен',
  accActive: 'Активен',
  accFlood: 'Пауза Telegram',
  accPending: 'Ждёт входа',
  accBanned: 'Ограничен',
  accFull: 'Лимит чатов',
  accDisabled: 'Отключён',
  chatJoined: 'Подключён',
  chatQueued: 'В очереди',
  chatValidating: 'Проверка',
  chatApproval: 'Ждёт одобрения',
  chatBad: 'Недоступен',
  chatBanned: 'Бан',
  chatSkipped: 'Пропущен',

  eyebrowOverview: 'Сводка',
  lastNDays: (n) => `За последние ${n} дн.`,
  statusHealthy: 'Всё чисто',
  statusClean: 'Шум в норме',
  clearCountLabel: (n) => `${n} явных`,
  minScoreHint: (n) => `порог от ${n} баллов`,
  accountsSummary: (active, flood) => `${active} активн. · ${flood} в паузе`,
  minutesShort: 'мин',
  noiseBannerText: (pct, count) => `${pct}% мусора · шумных фраз: ${count}. Откройте Аналитику, чтобы поставить широкие фразы на паузу.`,
  openAnalytics: 'Открыть аналитику',
  noLeadsHint: 'Как только радар найдёт подходящие запросы в чатах, они появятся здесь.',

  eyebrowLeads: 'Входящие заявки',
  categoryFilter: 'Категория',
  statusFilter: 'Статус',
  loadMore: (n) => `Показать ещё (${n})`,
  unknownAuthor: 'Без имени',
  learnStopCheckbox: 'Запомнить стоп-слова',
  iceStyleConsultative: 'Экспертный',
  iceStyleDirect: 'Прямой',
  iceStyleQuestion: 'С вопросом',
  openInTelegram: 'Ссылка t.me',
  copyDraft: 'Скопировать текст',

  eyebrowRadar: 'Настройка поиска',
  radarNameLabel: 'Название радара',
  radarNamePlaceholder: 'Например: Веб-разработка и боты',
  radarActiveLabel: 'Активен',
  offerLabel: 'Описание вашего предложения (оффер)',
  offerPlaceholder: 'Разрабатываю сайты, Telegram-ботов и интеграции CRM под ключ для малого бизнеса...',
  targetLanguagesLabel: 'Языки целевых чатов',
  tagsHint7030: 'Рекомендуем: 70% ключевые слова · 30% живые фразы',
  tagPlaceholder: 'Например: разработка сайта, ищу программиста...',
  tagRootLabel: 'Ключевое',
  tagLiveLabel: 'Живая фраза',
  stopPlaceholder: 'розыгрыш\nкрипта\nказино',
  learnedEmptyHint: 'Появятся автоматически, когда вы пометите нерелевантный лид как «Ложный».',
  simTitle: 'Проверка радара (песочница)',
  simPlaceholder: 'Вставьте сюда любое сообщение из Telegram-чата, чтобы проверить, поймает ли его радар...',
  simUseLLM: 'С проверкой нейросетью',
  simSaveFirst: 'Сначала сохраните радар, затем запускайте проверку.',
  simAddDescFirst: 'Сначала заполните описание вашего предложения, чтобы ИИ подобрал фразы.',
  simScoreLabel: 'Балл фильтра',
  simMatchedLabel: 'Совпавшие теги',
  simBM25: 'Совпадение тегов',
  simIntent: 'Сигнал спроса',
  simDIY: 'Боль / усталость',
  simSeller: 'Штраф за саморекламу',
  simLLMVerdict: 'Вердикт нейросети',
  versionSourceManual: 'Вручную',
  versionSourceAudit: 'AI-аудит',
  versionSourceWizard: 'Мастер',
  versionSourceAuto: 'Автообучение',

  eyebrowTerminal: 'Поток в реальном времени',
  wsOpen: 'Подключён',
  wsClosed: 'Отключён',
  wsError: 'Ошибка связи',
  liveStreamTitle: 'Лента событий конвейера',
  eventsCount: (n) => `${n} соб.`,
  lvlAll: 'Все уровни',
  lvlInfo: 'Инфо',
  lvlWarn: 'Внимание',
  lvlError: 'Ошибки',
  lvlSuccess: 'Успех',
  clearLog: 'Очистить ленту',

  eyebrowConsultant: 'Помощник по продажам',
  tabAudit: 'Аудит радара',
  tabRoleplay: 'Тренировка переписки',
  selectRadar: 'Выберите радар',
  selectLead: 'Выберите лида для тренировки',
  auditPlaceholder: 'Например: почему много мусора по слову «бот» и какие фразы лучше добавить?',
  applyPatchTitle: 'Готовые правки радара от ИИ',
  roleplayPlaceholder: 'Напишите ваш ответ потенциальному клиенту...',
  resetDialog: 'Начать заново',
  moodInterested: 'Заинтересован',
  moodSkeptical: 'Сомневается',
  moodBusy: 'Занят',
  moodReady: 'Готов к созвону',
  auditEmptyHint: 'Нажмите «Запустить аудит» — ИИ изучит воронку, примеры отсеянного мусора и историю радара.',
  roleplayEmptyHint: 'Отправьте первое сообщение, чтобы потренировать диалог на реальном лиде.',

  eyebrowChats: 'Источники Telegram',
  chatsCount: (n) => `${n} чат.`,
  dailyJoins: (n) => `Вступлений за день: ${n}`,
  membersCount: (n) => `${n} уч.`,
  msgPerHour: 'сообщ./ч',
  lastMsg: (id) => `посл. #${id}`,
  linksLabel: 'Ссылки на чаты или папки (по одной или через пробел)',
  linksPlaceholder: 'https://t.me/chat_name\nhttps://t.me/+invite_hash\nhttps://t.me/addlist/folder_slug',
  confirmDeleteAccount: 'Удалить этот аккаунт и ссылку на его сессию?',
  floodLeft: (t) => `Пауза · ${t}`,

  eyebrowAnalytics: 'Контроль качества',
  daysOption: (n) => `${n} дн.`,
  noNoisyTagsMsg: 'Шумных тегов выше порога не обнаружено.',
  throttledBadge: (n) => `на паузе: ${n}`,
  colTag: 'Фраза',
  colHits: 'Всего',
  colTrash: 'Мусор',
  colFP: 'Ложные',
  noiseWarningLine: (pct) => `Доля мусора достигла ${pct}%. Поставьте широкие теги на паузу или запустите AI-аудит.`,

  stepLLM: '1. Нейросеть',
  stepTelegram: '2. Telegram',
  stepBot: '3. Уведомления',
  hwRAM: 'ОЗУ',
  hwCPU: 'Процессор',
  hwCores: (n) => `${n} ядер`,
  hwTier: 'Класс ПК',
  hwOS: 'Система',
  tierWeak: 'Эконом (до 12 ГБ)',
  tierBalanced: 'Оптимальный (12–24 ГБ)',
  tierWorkstation: 'Мощный (24+ ГБ)',
  tierBYOK: 'Облако (свой ключ)',
  presetLocalFree: 'Локально',
  presetBYOK: 'Свой ключ',
  baseURL: 'Адрес API',
  apiKeyOptional: 'Не нужен для локальной Ollama',
  connectedOK: 'Подключение успешно',
  modelsFound: (n) => `найдено моделей: ${n}`,
  connectionFailed: 'Не удалось подключиться',
  loginByQR: 'По QR-коду',
  loginByPhone: 'По номеру',
  qrPlaceholder: 'Нажмите «Показать QR» для входа',
  qrShow: 'Показать QR',
  qrRefresh: 'Обновить QR',
  phonePlaceholder: '+7 999 000 00 00',
  importLaterHint: 'Необязательно — чаты можно импортировать позже.',
  botDescription: 'Личный бот только для вас: шлёт уведомления о новых лидах с кнопкой открытия и принимает команды /status, /pause, /resume, /stats.',
  botTokenLabel: 'Токен бота (от @BotFather)',
  ownerIdLabel: 'Ваш Telegram ID',
  autoReadLabel: 'Автопрочтение чатов (анти-бан)',
  autoJoinLabel: 'Автоматическое вступление в чаты',
  authIdle: 'Ожидание запуска',
  authQRPending: 'Отсканируйте QR в Telegram',
  authPhoneCode: 'Введите код из Telegram',
  auth2FA: 'Введите облачный пароль (2FA)',
  authAuthorized: 'Аккаунт подключён',
  authFailed: 'Ошибка входа',

  eyebrowSettings: 'Параметры системы',
  secGeneral: 'Основные настройки',
  secLLM: 'Модель ИИ (локальная или свой ключ)',
  secGuardrails: 'Фильтры оффера',
  minLeadScore: 'Минимальный балл лида',
  providerLabel: 'Провайдер',
  presetIdLabel: 'ID пресета',
  timeoutSecLabel: 'Таймаут запроса (сек)',
  setupDone: 'Первичная настройка завершена',
  setupPending: 'Требуется первичная настройка',

  help: {
    funnel: 'Показывает путь сообщений: сколько прочитано в чатах → сколько прошло быстрый локальный фильтр → сколько подтвердила нейросеть → сколько вы открыли.',
    savedTime: 'Оценка времени, которое агент сэкономил вам, отфильтровав шум и подготовив черновики ответов.',
    noiseGuard: 'Автозащита от «мусорных» фраз: если слово приносит слишком много нерелевантных сообщений, система сама ставит его на паузу и предупреждает вас.',
    radarScore: 'Оценка точности ваших фраз от 0 до 100. Появляется после AI-подбора фраз или аудита.',
    radarActive: 'Только активный радар сейчас сканирует входящие сообщения из ваших Telegram-чатов.',
    radarOffer: 'Опишите простыми словами, что вы продаёте и кому помогаете. По этому тексту нейросеть понимает, подходит ли вам клиент.',
    radarLangs: 'На каких языках радар будет искать клиентов. Можно выбрать сразу несколько языков.',
    radarTags: 'Рекомендуем соотношение 70/30: 70% «Ключевые» (точные термины вашей ниши) и 30% «Живые фразы» (как клиенты обычно просят помощи в чатах).',
    radarStopPhrases: 'Слова и фразы (по одной на строку), при встрече которых сообщение сразу отбрасывается без вызова ИИ.',
    radarLearnedStops: 'Слова, которые радар запомнил автоматически, когда вы нажимали «Ложный лид» на карточке.',
    radarHR: 'По умолчанию вакансии в штат и резюме отсеиваются. Включите, если вы сами ищете вакансии или HR-запросы.',
    radarPartnerships: 'Включите, если вам интересны предложения о партнёрстве и коллаборациях, а не только прямые заказы.',
    simulator: 'Безопасная песочница: вставьте любое сообщение из чата, чтобы проверить, поймает ли его радар. Не сохраняется в ленту и не влияет на дедупликацию.',
    simulatorLLM: 'Если включено — после мгновенного локального фильтра (<1 мс) сообщение дополнительно оценит ваша нейросеть.',
    versions: 'Каждое сохранение, автообучение или AI-аудит создаёт снимок версии. История помогает AI-консультанту не повторять старые ошибки.',
    leadScore: 'Оценка от 0 до 100: 85+ — явный запрос на услугу; 61–84 — потенциальный спрос; 31–60 — косвенная боль; 0–30 — мусор.',
    leadLinks: '«Открыть сообщение» переходит прямо к посту в чате — это гарантированно прогружает профиль автора в Telegram Desktop/Web, даже если у него скрыт @username.',
    leadIcebreaker: 'ИИ пишет 3 естественных варианта первого сообщения строго на языке самого лида, без шаблонного спама.',
    leadFalsePositive: 'Убирает лид из ленты, обновляет статистику тега и (если стоит галочка) запоминает характерные лишние слова в стоп-лист.',
    leadRoleplay: 'Открывает тренажёр переписки: ИИ отыграет роль именно этого клиента, чтобы вы проверили свой оффер до реальной отправки.',
    leadExport: 'Выгрузка всех найденных лидов в CSV (для Excel/Google Таблиц с защитой от формул) или JSON.',
    terminalPipeline: 'Конвейер обработки в реальном времени: 1) Быстрый фильтр (<1 мс, без сети) → 2) Оценка нейросетью → 3) Сохранение лида и уведомление.',
    audit: 'Глубокий разбор радара: ИИ анализирует вашу воронку, реальные примеры отсеянного мусора и историю прошлых версий, предлагая точные правки в 1 клик.',
    roleplay: 'Тренажёр продаж на реальном лиде: ИИ отвечает в стиле клиента и даёт разбор сильных/слабых мест вашей переписки.',
    floodGate: 'Встроенная защита от временных лимитов Telegram (FLOOD_WAIT). Если Telegram попросил подождать, пауза сохраняется в базе даже после перезапуска.',
    importChats: 'Загружает список ваших текущих Telegram-чатов и папок из подключённого аккаунта для мониторинга.',
    enqueueLinks: 'Добавляет публичные чаты, инвайт-ссылки (+hash) и папки (addlist) в безопасную очередь вступления с анти-бан задержками.',
    noisyTags: 'Показывает, какие фразы чаще всего ловят мусор. Кнопка «На паузу» временно отключает шумный тег без удаления.',
    trashSamples: 'Последние отсеянные сообщения. Они не засоряют ленту лидов, но передаются в AI-аудит, чтобы точно находить слабые фразы.',
    hwDetection: 'Мы определили объём ОЗУ и ядра процессора вашего компьютера, чтобы подобрать локальную модель без тормозов (или вы можете указать свой API-ключ).',
    llmFastSmart: 'Быстрая модель (Fast) массово просеивает сообщения из чатов; Умная (Smart) пишет первые сообщения и проводит аудит. Можно указать одну и ту же.',
    llmApiKey: 'Для локальной Ollama ключ не нужен. Для OpenRouter, OpenAI или Gemini вставьте ваш личный ключ (хранится только локально).',
    ownerBot: 'Опциональный бот для уведомлений в личку Telegram и команд управления (/status, /pause, /resume). Никаких сторонних серверов и подписок.',
    autoRead: 'Периодически отмечает сообщения в чатах прочитанными — имитирует обычное поведение человека и снижает риск ограничений Telegram.',
    autoJoin: 'Разрешает агенту аккуратно вступать в новые найденные чаты из очереди с соблюдением лимитов.',
    webhook: 'URL вашего сервера, CRM, Make или n8n — на него будут отправляться JSON-уведомления о каждом новом лиде.',
    minScore: 'Минимальная оценка нейросети (0–100), начиная с которой сообщение попадает в вашу ленту лидов. Рекомендуется 31–60.',
    noiseThreshold: 'При превышении этого процента мусора по фразе включится «Защита от шума» и предложит оптимизацию.',
  },
};

const enCopy: UICopy = {
  selfHostedBadge: 'Self-hosted',
  quickChecklist: 'System Readiness',
  checklistSubtitle: 'Complete 4 quick steps so your radar starts catching buyers',
  checkLLM: 'AI Model',
  checkTelegram: 'Telegram Account',
  checkRadar: 'Active Radar',
  checkPipeline: 'Monitoring',
  configured: 'Ready',
  needsSetup: 'Needs setup',
  configure: 'Configure',

  catClear: 'Clear lead',
  catPotential: 'Potential',
  catDoubtful: 'Doubtful',
  catTrash: 'Trash',
  stNew: 'New',
  stInProgress: 'In progress',
  stReplied: 'Replied',
  stClosed: 'Closed',
  stFalsePositive: 'False positive',
  stHidden: 'Hidden',

  pipeRunning: 'Running',
  pipePaused: 'Paused',
  pipeStopped: 'Stopped',
  accActive: 'Active',
  accFlood: 'Flood pause',
  accPending: 'Pending login',
  accBanned: 'Restricted',
  accFull: 'Chat limit',
  accDisabled: 'Disabled',
  chatJoined: 'Joined',
  chatQueued: 'Queued',
  chatValidating: 'Validating',
  chatApproval: 'Pending approval',
  chatBad: 'Unavailable',
  chatBanned: 'Banned',
  chatSkipped: 'Skipped',

  eyebrowOverview: 'Overview',
  lastNDays: (n) => `Last ${n} days`,
  statusHealthy: 'Healthy',
  statusClean: 'Noise normal',
  clearCountLabel: (n) => `${n} clear`,
  minScoreHint: (n) => `min score ${n}+`,
  accountsSummary: (active, flood) => `${active} active · ${flood} paused`,
  minutesShort: 'min',
  noiseBannerText: (pct, count) => `${pct}% trash · ${count} noisy tag(s). Open Analytics to pause overly broad phrases.`,
  openAnalytics: 'Open Analytics',
  noLeadsHint: 'Qualified buyer-intent messages from your Telegram chats will appear here.',

  eyebrowLeads: 'Incoming leads',
  categoryFilter: 'Category',
  statusFilter: 'Status',
  loadMore: (n) => `Load more (${n})`,
  unknownAuthor: 'Unknown author',
  learnStopCheckbox: 'Learn stop words',
  iceStyleConsultative: 'Consultative',
  iceStyleDirect: 'Direct',
  iceStyleQuestion: 'Question',
  openInTelegram: 't.me link',
  copyDraft: 'Copy draft',

  eyebrowRadar: 'Matching rules',
  radarNameLabel: 'Radar name',
  radarNamePlaceholder: 'e.g. Web & Telegram Bot Development',
  radarActiveLabel: 'Active',
  offerLabel: 'Business offer / description',
  offerPlaceholder: 'I build high-converting websites, Telegram bots and CRM integrations for SMBs...',
  targetLanguagesLabel: 'Target chat languages',
  tagsHint7030: 'Recommended: 70% core terms · 30% conversational phrases',
  tagPlaceholder: 'e.g. website development, looking for developer...',
  tagRootLabel: 'Core term',
  tagLiveLabel: 'Live phrase',
  stopPlaceholder: 'giveaway\ncrypto\ncasino',
  learnedEmptyHint: 'Automatically populated when you mark irrelevant leads as False positive.',
  simTitle: 'Radar Sandbox (Dry-Run)',
  simPlaceholder: 'Paste any sample Telegram chat message to test whether your radar catches it...',
  simUseLLM: 'Include AI check',
  simSaveFirst: 'Save the radar before running a sandbox test.',
  simAddDescFirst: 'Add your business offer description first so AI can suggest phrases.',
  simScoreLabel: 'Filter score',
  simMatchedLabel: 'Matched tags',
  simBM25: 'Tag match',
  simIntent: 'Buyer intent',
  simDIY: 'Pain / DIY fatigue',
  simSeller: 'Self-promo penalty',
  simLLMVerdict: 'AI verdict',
  versionSourceManual: 'Manual',
  versionSourceAudit: 'AI Audit',
  versionSourceWizard: 'Wizard',
  versionSourceAuto: 'Auto-learn',

  eyebrowTerminal: 'Real-time stream',
  wsOpen: 'Connected',
  wsClosed: 'Disconnected',
  wsError: 'Connection error',
  liveStreamTitle: 'Pipeline event stream',
  eventsCount: (n) => `${n} events`,
  lvlAll: 'All levels',
  lvlInfo: 'Info',
  lvlWarn: 'Warnings',
  lvlError: 'Errors',
  lvlSuccess: 'Success',
  clearLog: 'Clear stream',

  eyebrowConsultant: 'AI Sales Assistant',
  tabAudit: 'Radar Audit',
  tabRoleplay: 'Reply Practice',
  selectRadar: 'Select radar',
  selectLead: 'Select lead to practice with',
  auditPlaceholder: 'e.g. Why is the word "bot" catching noise and which phrases should replace it?',
  applyPatchTitle: 'Ready-to-apply AI radar improvements',
  roleplayPlaceholder: 'Write your outreach reply to this buyer...',
  resetDialog: 'Reset chat',
  moodInterested: 'Interested',
  moodSkeptical: 'Skeptical',
  moodBusy: 'Busy',
  moodReady: 'Ready to call',
  auditEmptyHint: 'Run an audit — AI reviews your funnel, real rejected trash samples, and radar version history.',
  roleplayEmptyHint: 'Send your opening reply to practice handling objections with this real lead.',

  eyebrowChats: 'Telegram sources',
  chatsCount: (n) => `${n} chats`,
  dailyJoins: (n) => `Daily joins: ${n}`,
  membersCount: (n) => `${n} members`,
  msgPerHour: 'msg/h',
  lastMsg: (id) => `last #${id}`,
  linksLabel: 'Chat or folder links (one per line or space-separated)',
  linksPlaceholder: 'https://t.me/chat_name\nhttps://t.me/+invite_hash\nhttps://t.me/addlist/folder_slug',
  confirmDeleteAccount: 'Delete this account and its session reference?',
  floodLeft: (t) => `Paused · ${t}`,

  eyebrowAnalytics: 'Quality control',
  daysOption: (n) => `${n}d`,
  noNoisyTagsMsg: 'No noisy tags above threshold right now.',
  throttledBadge: (n) => `paused: ${n}`,
  colTag: 'Phrase',
  colHits: 'Total',
  colTrash: 'Trash',
  colFP: 'False',
  noiseWarningLine: (pct) => `Trash share reached ${pct}%. Pause broad phrases or run an AI Audit.`,

  stepLLM: '1. AI Model',
  stepTelegram: '2. Telegram',
  stepBot: '3. Alerts Bot',
  hwRAM: 'RAM',
  hwCPU: 'CPU',
  hwCores: (n) => `${n} cores`,
  hwTier: 'Machine tier',
  hwOS: 'OS',
  tierWeak: 'Light (<12 GB)',
  tierBalanced: 'Balanced (12–24 GB)',
  tierWorkstation: 'Workstation (24+ GB)',
  tierBYOK: 'Cloud (BYOK)',
  presetLocalFree: 'Local',
  presetBYOK: 'BYOK',
  baseURL: 'API Base URL',
  apiKeyOptional: 'Optional for local Ollama',
  connectedOK: 'Connected',
  modelsFound: (n) => `${n} models available`,
  connectionFailed: 'Connection failed',
  loginByQR: 'QR Code',
  loginByPhone: 'Phone',
  qrPlaceholder: 'Click "Show QR" to sign in',
  qrShow: 'Show QR',
  qrRefresh: 'Refresh QR',
  phonePlaceholder: '+1 555 000 0000',
  importLaterHint: 'Optional — you can also import chats later.',
  botDescription: 'Personal owner-only bot: sends instant lead alerts with open buttons and accepts /status, /pause, /resume, /stats.',
  botTokenLabel: 'Bot token (from @BotFather)',
  ownerIdLabel: 'Your Telegram ID',
  autoReadLabel: 'Auto-read history (anti-ban)',
  autoJoinLabel: 'Auto-join queued chats',
  authIdle: 'Ready to start',
  authQRPending: 'Scan QR in Telegram app',
  authPhoneCode: 'Enter Telegram login code',
  auth2FA: 'Enter 2FA cloud password',
  authAuthorized: 'Account connected',
  authFailed: 'Login failed',

  eyebrowSettings: 'Runtime configuration',
  secGeneral: 'General settings',
  secLLM: 'AI Provider (Local or BYOK)',
  secGuardrails: 'Offer guardrails',
  minLeadScore: 'Minimum lead score',
  providerLabel: 'Provider',
  presetIdLabel: 'Preset ID',
  timeoutSecLabel: 'Request timeout (sec)',
  setupDone: 'Initial setup complete',
  setupPending: 'Initial setup pending',

  help: {
    funnel: 'Tracks how chat messages flow from raw volume → instant local prefilter → AI qualification → leads you opened.',
    savedTime: 'Estimated time saved by filtering out spam and drafting outreach messages for you.',
    noiseGuard: 'Automatically detects overly broad tags generating mostly trash, pauses them temporarily, and alerts you.',
    radarScore: 'Quality rating (0–100) reflecting how specific and noise-resistant your offer and tags are.',
    radarActive: 'Only the active radar currently monitors incoming Telegram chat messages.',
    radarOffer: 'Describe what you sell and who you help. The AI uses this to judge whether a message is a real client.',
    radarLangs: 'Select one or more languages of the Telegram chats you want to monitor.',
    radarTags: 'Best ratio is 70/30: 70% Core terms (precise niche keywords) and 30% Live phrases (how real buyers ask for help).',
    radarStopPhrases: 'One phrase per line. Any message matching a stop phrase is immediately rejected before calling AI.',
    radarLearnedStops: 'Words learned automatically whenever you mark an irrelevant lead as False positive.',
    radarHR: 'Job vacancies and resumes are rejected by default. Enable if you want to catch hiring posts.',
    radarPartnerships: 'Enable if you also want B2B partnership and collaboration requests.',
    simulator: 'Safe sandbox: paste any chat message to test your radar without saving leads or affecting deduplication.',
    simulatorLLM: 'When enabled, messages that pass the <1 ms local filter are also scored by your AI model.',
    versions: 'Every save, auto-learn, or AI audit stores a snapshot so the AI Consultant knows what changed before.',
    leadScore: 'Score 0–100: 85+ Clear buyer request; 61–84 Potential demand; 31–60 Indirect pain; 0–30 Trash.',
    leadLinks: '"Open message" jumps right to the chat post, forcing Telegram Desktop/Web to load the author even without a public @username.',
    leadIcebreaker: 'Drafts 3 natural, non-spammy DM openers written strictly in the lead’s own language.',
    leadFalsePositive: 'Hides the lead, records negative tag feedback, and optionally adds noisy words to your learned stop-list.',
    leadRoleplay: 'Opens a practice chat where AI plays this exact buyer so you can test your pitch first.',
    leadExport: 'Download leads as formula-safe CSV (Excel / Google Sheets) or structured JSON.',
    terminalPipeline: 'Real-time pipeline stages: 1) Instant local filter (<1 ms, zero network) → 2) AI scoring → 3) Save & alert.',
    audit: 'Deep radar review: AI inspects your funnel stats, real rejected trash samples, and past radar versions to suggest 1-click fixes.',
    roleplay: 'Sales practice simulator: chat with an AI playing your lead and get a detailed coach critique.',
    floodGate: 'Persistent Telegram rate-limit protection (FLOOD_WAIT). Active cooldowns survive server restarts.',
    importChats: 'Fetches your existing Telegram groups, channels, and folders from the connected account.',
    enqueueLinks: 'Adds public chats, invite links (+hash), and folders (addlist) to the rate-limited join queue.',
    noisyTags: 'Shows which tags generate the most trash. Pause noisy phrases temporarily without deleting them.',
    trashSamples: 'Recent rejected messages kept out of your lead feed and fed into AI Audit to diagnose noise.',
    hwDetection: 'Detected host RAM and CPU cores so we can recommend a smooth local model (or use your own cloud API key).',
    llmFastSmart: 'Fast model screens bulk chat messages; Smart model writes icebreakers and runs audits. They can be the same model.',
    llmApiKey: 'Not required for local Ollama. For OpenRouter, OpenAI, or Gemini, paste your personal key (stored locally only).',
    ownerBot: 'Optional personal Telegram bot for instant lead alerts and /status, /pause, /resume commands. Zero SaaS billing.',
    autoRead: 'Periodically marks monitored chats as read to mimic normal human reading and reduce anti-spam flags.',
    autoJoin: 'Allows the worker to gradually join queued Telegram links within strict anti-ban rate limits.',
    webhook: 'Your server, CRM, Make, or n8n endpoint to receive JSON POST payloads for every new qualified lead.',
    minScore: 'Minimum AI score (0–100) required for a message to enter your Leads feed. Recommended: 31–60.',
    noiseThreshold: 'When a tag exceeds this trash percentage, Smart Noise Guard triggers and pauses it.',
  },
};

export function getUICopy(lang: Language): UICopy {
  if (lang === 'ru' || lang === 'uk') return ruCopy;
  return enCopy;
}

/** Localizes built-in hardware preset titles & descriptions for Russian/Ukrainian UI. */
export function localizePreset(
  id: string,
  fallbackTitle: string,
  fallbackDesc: string,
  lang: Language,
): { title: string; description: string } {
  if (lang !== 'ru' && lang !== 'uk') {
    return { title: fallbackTitle, description: fallbackDesc };
  }
  const map: Record<string, { title: string; description: string }> = {
    weak_qwen3_1_7b: {
      title: 'Qwen3 1.7B — Эконом',
      description: 'Лёгкая локальная модель для слабых ПК и ноутбуков (~8 ГБ ОЗУ). Быстрый отбор лидов без облака.',
    },
    weak_qwen3_0_6b: {
      title: 'Qwen3 0.6B — Ультралёгкая',
      description: 'Минимальное потребление памяти на слабом CPU. Подходит для базового первичного отсева.',
    },
    weak_phi4_mini: {
      title: 'Phi-4 Mini — Компактная',
      description: 'Компактная локальная модель с хорошей точностью JSON на машинах с 8–12 ГБ ОЗУ.',
    },
    balanced_qwen35_4b: {
      title: 'Qwen3.5 4B — Рекомендуем',
      description: 'Лучший баланс скорости, мультиязычности и точного JSON для большинства ПК и Mac (12–16 ГБ ОЗУ).',
    },
    balanced_gemma4_e4b: {
      title: 'Gemma 4 E4B — Сбалансированная',
      description: 'Быстрая мультиязычная локальная модель от Google, уверенно работает на 16 ГБ ОЗУ.',
    },
    balanced_qwen3_8b: {
      title: 'Qwen3 8B — Повышенное качество',
      description: 'Более глубокое понимание контекста для 16+ ГБ ОЗУ / Apple Silicon.',
    },
    workstation_inkling_2_mini: {
      title: 'Inkling 2 Mini — Рабочая станция',
      description: 'Мощная MoE-модель для станций с 24–32+ ГБ ОЗУ/VRAM: высокая точность аудита и писем.',
    },
    workstation_raon_1_mini: {
      title: 'Raon 1 Mini — Рабочая станция',
      description: 'Высококачественная локальная модель для мощных систем (24+ ГБ ОЗУ/VRAM).',
    },
    workstation_qwen3_14b: {
      title: 'Qwen3 14B — Максимум качества',
      description: 'Тяжёлая локальная модель для глубокой квалификации и сложных ниш (24+ ГБ).',
    },
    byok_openrouter_free: {
      title: 'OpenRouter — Бесплатные модели',
      description: 'Ноль нагрузки на ваш ПК: облачные :free модели через ваш личный ключ OpenRouter.',
    },
    byok_openai: {
      title: 'OpenAI — Свой ключ (BYOK)',
      description: 'Стабильный облачный API OpenAI (GPT-5 mini / 4o-mini) без нагрузки на компьютер.',
    },
    byok_gemini: {
      title: 'Google Gemini — Свой ключ (BYOK)',
      description: 'Быстрый облачный API Google Gemini (Flash) через OpenAI-совместимый шлюз.',
    },
  };
  return map[id] ?? { title: fallbackTitle, description: fallbackDesc };
}
