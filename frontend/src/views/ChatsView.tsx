import { useEffect, useMemo, useState } from 'react';
import { Link2, RefreshCw, ShieldAlert, Trash2, Upload } from 'lucide-react';
import { api, type Chat, type TelegramAccount } from '../api/client';
import {
  Badge, CardHeader, EmptyState, ErrorState, FieldLabel, Panel, SectionTitle, Skeletons,
} from '../components/ui';
import { useI18n } from '../i18n';
import { getUICopy } from '../i18n/copy';

export default function ChatsView() {
  const { t, language } = useI18n();
  const copy = useMemo(() => getUICopy(language), [language]);
  const [chats, setChats] = useState<Chat[]>([]);
  const [accounts, setAccounts] = useState<TelegramAccount[]>([]);
  const [links, setLinks] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [chatList, accountList] = await Promise.all([api.listChats(), api.listAccounts()]);
      setChats(chatList);
      setAccounts(accountList);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const importDialogs = async () => {
    setBusy(true);
    try {
      await api.importDialogs();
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
    try {
      await api.enqueueLinks(values);
      setLinks('');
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
        subtitle={t('chatsSubtitle')}
        actions={
          <button type="button" className="btn" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" /> {t('refresh')}
          </button>
        }
      />

      {error && (
        <p className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">
          {error}
        </p>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel className="p-5">
          <CardHeader
            icon={<ShieldAlert className="h-4 w-4 text-amber-300" />}
            title={t('accounts')}
            help={copy.help.floodGate}
          />
          {accounts.length === 0 ? (
            <EmptyState text={t('empty')} />
          ) : (
            <div className="space-y-2.5">
              {accounts.map((account) => {
                const flooded =
                  account.flood_until && new Date(account.flood_until).getTime() > Date.now();
                return (
                  <div
                    key={account.id}
                    className="rounded-xl border border-line bg-raised/65 p-3.5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink-text">
                        {account.label || account.first_name || account.username || `#${account.id}`}
                      </span>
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
                      {account.phone_masked || '—'} · {copy.dailyJoins(account.daily_joins_count)}
                    </p>
                    {account.last_error && (
                      <p className="mt-1 truncate text-xs text-rose-300">{account.last_error}</p>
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

        <Panel className="p-5">
          <CardHeader
            icon={<Link2 className="h-4 w-4 text-sky" />}
            title={t('chats')}
            help={copy.help.importChats}
            action={
              <button type="button" className="btn-sm" disabled={busy} onClick={() => void importDialogs()}>
                <Upload className="h-3.5 w-3.5 text-accent" /> {t('importChats')}
              </button>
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

          <div className="mt-4 max-h-[45vh] space-y-2 overflow-y-auto pr-1">
            {chats.length === 0 ? (
              <EmptyState text={t('empty')} />
            ) : (
              chats.map((chat) => (
                <div
                  key={chat.id}
                  className="rounded-xl border border-line bg-raised/60 p-3"
                >
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-semibold text-ink-text">
                      {chat.title || chat.username || `#${chat.id}`}
                    </span>
                    <Badge
                      tone={
                        chat.status === 'joined'
                          ? 'mint'
                          : chat.status === 'bad' || chat.status === 'banned'
                            ? 'rose'
                            : 'amber'
                      }
                    >
                      {chatStatusLabel(chat.status)}
                    </Badge>
                    <span className="ml-auto text-xs text-muted">
                      {copy.membersCount(formatCount(chat.member_count))}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {chat.username ? `@${chat.username}` : chat.chat_type} ·{' '}
                    {chat.msg_velocity_per_hour.toFixed(1)} {copy.msgPerHour} ·{' '}
                    {copy.lastMsg(chat.last_message_id)}
                  </p>
                  {chat.error_reason && (
                    <p className="mt-1 truncate text-xs text-rose-300">{chat.error_reason}</p>
                  )}
                </div>
              ))
            )}
          </div>
        </Panel>
      </div>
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
