import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Link2,
  Pause,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  VolumeX,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { api, type AuthSessionState, type Chat, type TelegramAccount } from '../api/client';
import {
  Badge,
  CardHeader,
  EmptyState,
  ErrorState,
  FieldLabel,
  HelpTip,
  Modal,
  Panel,
  SectionTitle,
  Skeletons,
  SpinnerButton,
} from '../components/ui';
import { useI18n } from '../i18n';
import { getUICopy } from '../i18n/copy';

export default function ChatsView() {
  const { t, language } = useI18n();
  const isRu = language === 'ru';
  const copy = useMemo(() => getUICopy(language), [language]);

  const [chats, setChats] = useState<Chat[]>([]);
  const [accounts, setAccounts] = useState<TelegramAccount[]>([]);
  const [credsConfigured, setCredsConfigured] = useState(false);
  const [savedAppId, setSavedAppId] = useState(0);
  const [links, setLinks] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Multi-account connect modal state
  const [connectOpen, setConnectOpen] = useState(false);
  const [connectMethod, setConnectMethod] = useState<'qr' | 'phone'>('qr');
  const [accountLabel, setAccountLabel] = useState('');
  const [appIdInput, setAppIdInput] = useState('');
  const [appHashInput, setAppHashInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authState, setAuthState] = useState<AuthSessionState | null>(null);
  const [connectBusy, setConnectBusy] = useState(false);
  const [connectErr, setConnectErr] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [chatList, accountList, creds] = await Promise.all([
        api.listChats(),
        api.listAccounts(),
        api.accountCredentials().catch(() => ({ configured: false, app_id: 0 })),
      ]);
      setChats(chatList);
      setAccounts(accountList);
      setCredsConfigured(creds.configured);
      setSavedAppId(creds.app_id || 0);
      if (creds.app_id && !appIdInput) {
        setAppIdInput(String(creds.app_id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  // Poll QR / auth state while connect modal is waiting for scan
  useEffect(() => {
    if (!connectOpen || !authState || authState.step !== 'qr_pending') return;
    const timer = setInterval(() => {
      void api
        .connectAccountStatus()
        .then((next) => {
          setAuthState(next);
          if (next.step === 'authorized') {
            setNotice(
              isRu
                ? `Аккаунт ${next.username ? '@' + next.username : next.first_name || ''} успешно подключён!`
                : `Account ${next.username ? '@' + next.username : next.first_name || ''} connected!`,
            );
            setConnectOpen(false);
            setAuthState(null);
            void load();
          }
        })
        .catch(() => {});
    }, 2000);
    return () => clearInterval(timer);
  }, [connectOpen, authState, isRu]);

  const openConnectModal = () => {
    setConnectErr('');
    setAuthState(null);
    setCodeInput('');
    setPasswordInput('');
    setAccountLabel(isRu ? `Аккаунт #${accounts.length + 1}` : `Account #${accounts.length + 1}`);
    setConnectOpen(true);
  };

  const startConnect = async () => {
    setConnectBusy(true);
    setConnectErr('');
    try {
      const parsedAppId = appIdInput.trim() ? Number(appIdInput.trim()) : 0;
      const state = await api.connectAccountStart({
        method: connectMethod,
        phone: connectMethod === 'phone' ? phoneInput.trim() : undefined,
        label: accountLabel.trim() || undefined,
        app_id: parsedAppId > 0 ? parsedAppId : undefined,
        app_hash: appHashInput.trim() || undefined,
      });
      setAuthState(state);
      if (parsedAppId > 0 && appHashInput.trim()) {
        setCredsConfigured(true);
        setSavedAppId(parsedAppId);
      }
      if (state.step === 'authorized') {
        setNotice(isRu ? 'Telegram-аккаунт подключён и запущен!' : 'Telegram account connected and active!');
        setConnectOpen(false);
        setAuthState(null);
        await load();
      }
    } catch (err) {
      setConnectErr(err instanceof Error ? err.message : String(err));
    } finally {
      setConnectBusy(false);
    }
  };

  const submitCode = async () => {
    if (!codeInput.trim()) return;
    setConnectBusy(true);
    setConnectErr('');
    try {
      const state = await api.connectAccountCode(codeInput.trim());
      setAuthState(state);
      if (state.step === 'authorized') {
        setNotice(isRu ? 'Telegram-аккаунт подключён и запущен!' : 'Telegram account connected and active!');
        setConnectOpen(false);
        setAuthState(null);
        await load();
      }
    } catch (err) {
      setConnectErr(err instanceof Error ? err.message : String(err));
    } finally {
      setConnectBusy(false);
    }
  };

  const submitPassword = async () => {
    if (!passwordInput) return;
    setConnectBusy(true);
    setConnectErr('');
    try {
      const state = await api.connectAccountPassword(passwordInput);
      setAuthState(state);
      if (state.step === 'authorized') {
        setNotice(isRu ? 'Telegram-аккаунт подключён и запущен!' : 'Telegram account connected and active!');
        setConnectOpen(false);
        setAuthState(null);
        await load();
      }
    } catch (err) {
      setConnectErr(err instanceof Error ? err.message : String(err));
    } finally {
      setConnectBusy(false);
    }
  };

  const importDialogs = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await api.importDialogs();
      setNotice(isRu ? `Импортировано чатов: ${res.imported}` : `Imported chats: ${res.imported}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const enqueue = async () => {
    const values = links
      .split(/\s+/)
      .map((item) => item.trim())
      .filter(Boolean);
    if (values.length === 0) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.enqueueLinks(values);
      setLinks('');
      setNotice(
        isRu
          ? `Добавлено в очередь: ${res.inserted}. Подключённый аккаунт вступит в них автоматически.`
          : `Queued ${res.inserted} links. Your connected account will join them automatically.`,
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const toggleChatPause = async (chat: Chat) => {
    setBusy(true);
    try {
      const updated = await api.setChatPaused(chat.id, !chat.is_paused);
      setChats((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const pauseNoisy = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await api.pauseNoisyChats(100);
      setNotice(
        isRu
          ? res.paused > 0
            ? `Поставлено на паузу шумных чатов: ${res.paused}`
            : 'Шумных чатов (100+ сообщений и 0 лидов) пока нет.'
          : res.paused > 0
            ? `Paused ${res.paused} noisy chats`
            : 'No noisy chats (100+ msgs with 0 leads) found.',
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const clearFlood = async (id: number) => {
    setBusy(true);
    try {
      await api.clearFlood(id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: number) => {
    if (!window.confirm(copy.confirmDeleteAccount)) return;
    setBusy(true);
    try {
      await api.deleteAccount(id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const accountStatusLabel = (status: string) => {
    switch (status) {
      case 'active':
        return copy.accActive;
      case 'flood_wait':
        return copy.accFlood;
      case 'pending_auth':
        return copy.accPending;
      case 'banned':
        return copy.accBanned;
      case 'channels_full':
        return copy.accFull;
      default:
        return copy.accDisabled;
    }
  };

  const chatStatusLabel = (status: string) => {
    switch (status) {
      case 'joined':
        return copy.chatJoined;
      case 'queued':
        return copy.chatQueued;
      case 'validating':
        return copy.chatValidating;
      case 'requires_approval':
        return copy.chatApproval;
      case 'bad':
        return copy.chatBad;
      case 'banned':
        return copy.chatBanned;
      default:
        return copy.chatSkipped;
    }
  };

  if (loading) return <Skeletons rows={4} />;
  if (error && chats.length === 0 && accounts.length === 0) {
    return <ErrorState error={error} onRetry={() => void load()} />;
  }

  return (
    <div>
      <SectionTitle
        eyebrow={copy.eyebrowChats}
        title={t('chats')}
        subtitle={
          isRu
            ? 'Подключайте один или несколько Telegram-аккаунтов (юзербот gotd/td), импортируйте свои чаты и следите за КПД каждого источника.'
            : 'Connect one or more Telegram accounts (gotd/td userbot), import your chats, and monitor per-chat ROI.'
        }
        actions={
          <>
            <button type="button" className="btn-primary" onClick={openConnectModal}>
              <Plus className="h-4 w-4" /> {isRu ? 'Подключить Telegram-аккаунт' : 'Connect Telegram Account'}
            </button>
            <button type="button" className="btn" onClick={() => void load()}>
              <RefreshCw className="h-4 w-4" /> {t('refresh')}
            </button>
          </>
        }
      />

      {error && (
        <p className="mb-4 rounded-xl border border-live/40 bg-live/10 p-3 text-sm text-live">
          {error}
        </p>
      )}
      {notice && (
        <p className="mb-4 flex items-center gap-2 rounded-xl border border-success/40 bg-success/10 p-3 text-sm text-success">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {notice}
        </p>
      )}

      {/* How gotd multi-account parsing works */}
      <Panel className="mb-5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-sm font-bold text-ink-text">
              <Sparkles className="h-4 w-4 text-accent" />
              <span>
                {isRu ? 'Как работает парсинг через юзербот (gotd/td)' : 'How userbot parsing works (gotd/td)'}
              </span>
              <HelpTip
                text={
                  isRu
                    ? 'В отличие от обычного Telegram-бота, юзербот на базе gotd/td работает от имени подключённого аккаунта: он может читать любые публичные и закрытые группы без прав администратора, сам вступать по ссылкам и сохранять черновики ответов.'
                    : 'Unlike a regular Bot API bot, a gotd/td userbot runs as a real Telegram account: it can read public/private groups without admin rights, join invite links safely, and save DM drafts.'
                }
              />
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {isRu
                ? '1. Подключите 1 или несколько Telegram-аккаунтов (QR или телефон) → 2. Нажмите «Импорт моих чатов» или вставьте ссылки на группы → 3. Аккаунты сами вступают с защитой от FloodWait и сканируют сообщения в фоне.'
                : '1. Connect 1+ Telegram accounts (QR or phone) → 2. Click "Import my chats" or paste group links → 3. Accounts join with FloodWait protection and scan messages in the background.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={accounts.length > 0 ? 'mint' : 'amber'}>
              {isRu ? `Аккаунтов: ${accounts.length}` : `Accounts: ${accounts.length}`}
            </Badge>
            <Badge tone={credsConfigured ? 'mint' : 'slate'}>
              {credsConfigured
                ? `API ID: ${savedAppId || 'OK'}`
                : isRu
                  ? 'Нужен API ID'
                  : 'API ID needed'}
            </Badge>
          </div>
        </div>
      </Panel>

      <div className="grid gap-5 xl:grid-cols-2">
        {/* Accounts column */}
        <Panel className="p-5">
          <CardHeader
            icon={<ShieldAlert className="h-4 w-4 text-accent" />}
            title={isRu ? 'Telegram-аккаунты (юзерботы)' : 'Telegram Accounts (Userbots)'}
            help={copy.help.floodGate}
            action={
              <button type="button" className="btn-primary btn-sm" onClick={openConnectModal}>
                <Plus className="h-3.5 w-3.5" /> {isRu ? 'Добавить' : 'Add'}
              </button>
            }
          />
          {accounts.length === 0 ? (
            <EmptyState
              text={isRu ? 'Нет подключённых аккаунтов Telegram' : 'No Telegram accounts connected yet'}
              hint={
                isRu
                  ? 'Подключите свой или рабочий аккаунт по QR-коду или номеру телефона, чтобы MIA начала читать чаты.'
                  : 'Connect your personal or dedicated Telegram account via QR or phone to start scanning chats.'
              }
              action={
                <button type="button" className="btn-primary" onClick={openConnectModal}>
                  <Plus className="h-4 w-4" /> {isRu ? 'Подключить первый аккаунт' : 'Connect First Account'}
                </button>
              }
            />
          ) : (
            <div className="space-y-2.5">
              {accounts.map((account) => {
                const flooded =
                  account.flood_until && new Date(account.flood_until).getTime() > Date.now();
                return (
                  <div
                    key={account.id}
                    className="rounded-xl border border-line bg-raised p-3.5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink-text">
                        {account.label || account.first_name || account.username || `#${account.id}`}
                      </span>
                      {account.username && (
                        <span className="mono text-xs text-muted">@{account.username}</span>
                      )}
                      <Badge
                        tone={
                          account.status === 'active'
                            ? 'mint'
                            : account.status === 'flood_wait'
                              ? 'amber'
                              : 'rose'
                        }
                      >
                        {accountStatusLabel(account.status)}
                      </Badge>
                      {flooded && (
                        <Badge tone="amber">
                          {copy.floodLeft(formatRemaining(account.flood_until!))}
                        </Badge>
                      )}
                      <span className="ml-auto text-xs text-muted">
                        {copy.chatsCount(account.joined_chats_count)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-muted">
                      {account.phone_masked || 'QR-сессия'} · {copy.dailyJoins(account.daily_joins_count)}
                    </p>
                    {account.last_error && (
                      <p className="mt-1 truncate text-xs text-live">{account.last_error}</p>
                    )}
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        className="btn-sm"
                        disabled={busy}
                        onClick={() => void clearFlood(account.id)}
                      >
                        {t('clearFlood')}
                      </button>
                      <button
                        type="button"
                        className="btn-danger btn-sm"
                        disabled={busy}
                        onClick={() => void remove(account.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" /> {t('delete')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>

        {/* Chats & Chat ROI column */}
        <Panel className="p-5">
          <CardHeader
            icon={<Link2 className="h-4 w-4 text-sky" />}
            title={isRu ? 'Чаты и КПД источников (ROI)' : 'Chats & Source ROI'}
            help={copy.help.importChats}
            action={
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  className="btn-sm"
                  disabled={busy}
                  onClick={() => void pauseNoisy()}
                  title={
                    isRu
                      ? 'Поставить на паузу чаты со 100+ сообщениями и 0 лидов'
                      : 'Pause chats with 100+ messages and 0 leads'
                  }
                >
                  <VolumeX className="h-3.5 w-3.5 text-warn" /> {isRu ? 'Пауза шумных' : 'Pause noisy'}
                </button>
                <button
                  type="button"
                  className="btn-sm"
                  disabled={busy}
                  onClick={() => void importDialogs()}
                >
                  <Upload className="h-3.5 w-3.5 text-accent" /> {t('importChats')}
                </button>
              </div>
            }
          />
          <div>
            <FieldLabel label={copy.linksLabel} help={copy.help.enqueueLinks} />
            <textarea
              className="field min-h-24 resize-y"
              value={links}
              onChange={(event) => setLinks(event.target.value)}
              placeholder={copy.linksPlaceholder}
            />
          </div>
          <button
            type="button"
            className="btn-primary mt-2.5 w-full"
            disabled={busy || !links.trim()}
            onClick={() => void enqueue()}
          >
            {t('enqueue')}
          </button>

          <div className="mt-4 max-h-[48vh] space-y-2 overflow-y-auto pr-1">
            {chats.length === 0 ? (
              <EmptyState text={t('empty')} />
            ) : (
              chats.map((chat) => {
                const scanned = chat.messages_scanned || 0;
                const leadsFound = chat.leads_found || 0;
                const falseCnt = chat.false_leads_count || 0;
                const isGolden = leadsFound >= 2 && scanned > 0 && leadsFound / scanned >= 0.005;
                const isNoisy = scanned >= 100 && leadsFound === 0;
                const precision =
                  leadsFound > 0 ? Math.max(0, Math.round(((leadsFound - falseCnt) / leadsFound) * 100)) : null;

                return (
                  <div
                    key={chat.id}
                    className={`rounded-xl border p-3 transition-colors ${
                      chat.is_paused
                        ? 'border-line bg-raised/35 opacity-70'
                        : 'border-line bg-raised'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-semibold text-ink-text">
                        {chat.title || chat.username || `#${chat.id}`}
                      </span>
                      <Badge
                        tone={
                          chat.is_paused
                            ? 'slate'
                            : chat.status === 'joined'
                              ? 'mint'
                              : chat.status === 'bad' || chat.status === 'banned'
                                ? 'rose'
                                : 'amber'
                        }
                      >
                        {chat.is_paused ? (isRu ? 'На паузе' : 'Paused') : chatStatusLabel(chat.status)}
                      </Badge>
                      {isGolden && !chat.is_paused && (
                        <Badge tone="mint">{isRu ? 'Золотой чат' : 'Golden'}</Badge>
                      )}
                      {isNoisy && !chat.is_paused && (
                        <Badge tone="amber">{isRu ? 'Шумный' : 'Noisy'}</Badge>
                      )}
                      <button
                        type="button"
                        className="btn-ghost ml-auto h-7 px-2 text-xs"
                        disabled={busy}
                        onClick={() => void toggleChatPause(chat)}
                        title={chat.is_paused ? (isRu ? 'Возобновить' : 'Resume') : isRu ? 'На паузу' : 'Pause'}
                      >
                        {chat.is_paused ? (
                          <>
                            <Play className="h-3.5 w-3.5 text-success" /> {isRu ? 'Вкл' : 'Resume'}
                          </>
                        ) : (
                          <>
                            <Pause className="h-3.5 w-3.5 text-muted" /> {isRu ? 'Пауза' : 'Pause'}
                          </>
                        )}
                      </button>
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      {chat.username ? `@${chat.username}` : chat.chat_type} ·{' '}
                      {copy.membersCount(formatCount(chat.member_count))} ·{' '}
                      {isRu ? `Сканов: ${scanned}` : `Scanned: ${scanned}`} ·{' '}
                      <span className={leadsFound > 0 ? 'font-semibold text-accent' : ''}>
                        {isRu ? `Лидов: ${leadsFound}` : `Leads: ${leadsFound}`}
                      </span>
                      {precision !== null && (
                        <span> · {isRu ? `Точность: ${precision}%` : `Precision: ${precision}%`}</span>
                      )}
                    </p>
                    {chat.error_reason && (
                      <p className="mt-1 truncate text-xs text-live">{chat.error_reason}</p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </Panel>
      </div>

      {/* Multi-Account Connect Modal */}
      <Modal
        open={connectOpen}
        onClose={() => setConnectOpen(false)}
        title={isRu ? 'Подключить Telegram-аккаунт (gotd юзербот)' : 'Connect Telegram Account (gotd Userbot)'}
      >
        <div className="space-y-4">
          <p className="text-xs leading-relaxed text-muted">
            {isRu
              ? 'Подключите свой или отдельный рабочий аккаунт Telegram. Сессия хранится только локально на вашем компьютере (account_N.session). Можно подключить несколько аккаунтов — MIA распределит чаты и защитит от FloodWait.'
              : 'Connect your personal or dedicated Telegram account. The session file stays strictly local on your machine. You can connect multiple accounts to distribute load and avoid FloodWait.'}
          </p>

          {/* API ID / API Hash block if not yet configured */}
          {(!credsConfigured || (!authState && savedAppId === 0)) && (
            <div className="rounded-xl border border-accent/35 bg-accent/5 p-3.5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-accent">
                  {isRu ? 'Шаг 1: Telegram API ключи (один раз)' : 'Step 1: Telegram API Credentials (one-time)'}
                </span>
                <a
                  href="https://my.telegram.org/apps"
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-semibold text-sky underline"
                >
                  my.telegram.org/apps ↗
                </a>
              </div>
              <p className="mb-3 text-[11px] text-muted">
                {isRu
                  ? 'Откройте my.telegram.org → API development tools → создайте любое приложение и скопируйте App api_id и App api_hash.'
                  : 'Open my.telegram.org → API development tools → create an app and copy App api_id & App api_hash.'}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <FieldLabel label="API ID" />
                  <input
                    className="field mono"
                    type="number"
                    placeholder="12345678"
                    value={appIdInput}
                    onChange={(e) => setAppIdInput(e.target.value)}
                  />
                </div>
                <div>
                  <FieldLabel label="API Hash" />
                  <input
                    className="field mono"
                    type="password"
                    placeholder="0123456789abcdef..."
                    value={appHashInput}
                    onChange={(e) => setAppHashInput(e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Account label + method switch */}
          {(!authState || authState.step === 'idle' || authState.step === 'failed') && (
            <>
              <div>
                <FieldLabel
                  label={isRu ? 'Название аккаунта (для себя)' : 'Account label'}
                  help={
                    isRu
                      ? 'Любая метка, чтобы различать аккаунты, если вы подключите несколько (например: «Основной», «Рабочий #2»).'
                      : 'A friendly label to tell multiple connected accounts apart.'
                  }
                />
                <input
                  className="field"
                  value={accountLabel}
                  onChange={(e) => setAccountLabel(e.target.value)}
                  placeholder={isRu ? 'Например: Основной или Рабочий #2' : 'e.g. Main or Sales #2'}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConnectMethod('qr')}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors ${
                    connectMethod === 'qr'
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-line bg-raised text-muted hover:text-ink-text'
                  }`}
                >
                  <QrCode className="h-4 w-4" /> {isRu ? 'Вход по QR-коду' : 'QR Code Login'}
                </button>
                <button
                  type="button"
                  onClick={() => setConnectMethod('phone')}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors ${
                    connectMethod === 'phone'
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-line bg-raised text-muted hover:text-ink-text'
                  }`}
                >
                  <Smartphone className="h-4 w-4" /> {isRu ? 'По номеру телефона' : 'Phone Number'}
                </button>
              </div>

              {connectMethod === 'phone' && (
                <div>
                  <FieldLabel label={isRu ? 'Номер телефона (в международном формате)' : 'Phone number (international)'} />
                  <input
                    className="field mono"
                    placeholder="+79991234567"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                  />
                </div>
              )}

              <SpinnerButton
                loading={connectBusy}
                className="btn-primary w-full"
                onClick={() => void startConnect()}
              >
                {connectMethod === 'qr'
                  ? isRu
                    ? 'Сгенерировать QR-код'
                    : 'Generate QR Code'
                  : isRu
                    ? 'Отправить код в Telegram'
                    : 'Send Telegram Code'}
              </SpinnerButton>
            </>
          )}

          {/* QR Code Display */}
          {authState?.step === 'qr_pending' && (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-line bg-raised p-5 text-center">
              {authState.qr_url ? (
                <div className="rounded-xl bg-white p-3">
                  <QRCodeSVG value={authState.qr_url} size={200} />
                </div>
              ) : (
                <p className="text-sm text-muted">{isRu ? 'Генерация QR-кода...' : 'Generating QR code...'}</p>
              )}
              <p className="text-xs text-muted">
                {isRu
                  ? 'Откройте Telegram на телефоне → Настройки → Устройства → Подключить устройство и наведите камеру.'
                  : 'Open Telegram on your phone → Settings → Devices → Link Desktop Device and scan.'}
              </p>
            </div>
          )}

          {/* SMS / App Code input */}
          {authState?.step === 'phone_code' && (
            <div className="space-y-3 rounded-xl border border-line bg-raised p-4">
              <FieldLabel label={isRu ? 'Код подтверждения из Telegram' : 'Login code from Telegram'} />
              <input
                className="field mono"
                placeholder="12345"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                autoFocus
              />
              <SpinnerButton loading={connectBusy} className="btn-primary w-full" onClick={() => void submitCode()}>
                {isRu ? 'Подтвердить код' : 'Verify Code'}
              </SpinnerButton>
            </div>
          )}

          {/* 2FA Password input */}
          {authState?.step === 'password_2fa' && (
            <div className="space-y-3 rounded-xl border border-line bg-raised p-4">
              <FieldLabel label={isRu ? 'Облачный пароль (2FA)' : '2FA Cloud Password'} />
              <input
                className="field"
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                autoFocus
              />
              <SpinnerButton loading={connectBusy} className="btn-primary w-full" onClick={() => void submitPassword()}>
                {isRu ? 'Войти с паролем 2FA' : 'Sign In with 2FA'}
              </SpinnerButton>
            </div>
          )}

          {(connectErr || authState?.error) && (
            <p className="rounded-lg border border-live/40 bg-live/10 p-3 text-xs text-live">
              {connectErr || authState?.error}
            </p>
          )}
        </div>
      </Modal>
    </div>
  );
}

function formatRemaining(value: string): string {
  const ms = new Date(value).getTime() - Date.now();
  if (ms <= 0) return '0s';
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  return minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
}

function formatCount(value: number): string {
  return new Intl.NumberFormat().format(value || 0);
}
