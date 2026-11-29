import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BellRing, Check, ChevronDown, Copy, ExternalLink, Flag, MessageCircle, Send, Sparkles, UserRound, UserX,
} from 'lucide-react';
import { api, type CRMStage, type Lead, type LeadStatus } from '../api/client';
import { Badge, HelpTip, Select } from '../components/ui';
import { useI18n } from '../i18n';
import { getUICopy } from '../i18n/copy';
import { useApp } from '../appContext';
import {
  buildMessageLink, buildProfileLink, copyAuthorIdentifier, openTelegramTarget,
} from '../utils/telegramLinks';
import { playLeadChime, triggerHaptic } from '../utils/feedback';

const CATEGORY_TONE = {
  clear: 'mint',
  potential: 'cyan',
  doubtful: 'amber',
  trash: 'rose',
} as const;

export default function LeadCard({ lead, onChanged }: { lead: Lead; onChanged: () => void }) {
  const { t, language } = useI18n();
  const isRu = language === 'ru';
  const copy = useMemo(() => getUICopy(language), [language]);
  const { settings, navigate } = useApp();
  const [expanded, setExpanded] = useState(false);
  const [icebreakers, setIcebreakers] = useState<string[]>(lead.icebreakers);
  const [icebreakerStyle, setIcebreakerStyle] = useState('consultative');
  const [crmStage, setCrmStage] = useState<CRMStage>(lead.crm_stage || 'new');
  const [notes, setNotes] = useState(lead.notes || '');
  const [followUpAt, setFollowUpAt] = useState(lead.followup_at || '');
  const [draftSavedIdx, setDraftSavedIdx] = useState<number | null>(null);
  const [authorMuted, setAuthorMuted] = useState(Boolean(lead.author_muted));
  const [busy, setBusy] = useState(false);
  const [learnStops, setLearnStops] = useState(true);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [viewed, setViewed] = useState(Boolean(lead.viewed_at));

  const crmOptions: { value: CRMStage; label: string }[] = useMemo(
    () => [
      { value: 'new', label: isRu ? 'Новый' : 'New' },
      { value: 'contacted', label: isRu ? 'Написал' : 'Contacted' },
      { value: 'in_dialog', label: isRu ? 'Диалог' : 'In dialog' },
      { value: 'call_booked', label: isRu ? 'Созвон / КП' : 'Call / Proposal' },
      { value: 'won', label: isRu ? 'Сделка' : 'Won' },
      { value: 'lost', label: isRu ? 'Отказ' : 'Lost' },
    ],
    [isRu],
  );

  const profileLink = buildProfileLink(lead);
  const messageLink = buildMessageLink(lead);

  const statusOptions: { value: LeadStatus; label: string }[] = useMemo(
    () => [
      { value: 'new', label: copy.stNew },
      { value: 'in_progress', label: copy.stInProgress },
      { value: 'replied', label: copy.stReplied },
      { value: 'closed', label: copy.stClosed },
      { value: 'false_positive', label: copy.stFalsePositive },
      { value: 'hidden', label: copy.stHidden },
    ],
    [copy],
  );

  const categoryLabel = (cat: Lead['category']) => {
    switch (cat) {
      case 'clear':
        return copy.catClear;
      case 'potential':
        return copy.catPotential;
      case 'doubtful':
        return copy.catDoubtful;
      default:
        return copy.catTrash;
    }
  };

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);

  const expand = async () => {
    const next = !expanded;
    setExpanded(next);
    if (next && !viewed) {
      setViewed(true);
      try {
        await api.leadViewed(lead.id);
        onChanged();
      } catch {
        setViewed(false);
      }
    }
  };

  const openProfile = async () => {
    if (!profileLink) return;
    try {
      await api.leadProfileOpened(lead.id);
    } catch {
      // telemetry is best-effort
    }
    openTelegramTarget(profileLink);
  };

  const copyIdentifier = async () => {
    const value = await copyAuthorIdentifier(lead);
    if (value) {
      setCopied(true);
      triggerHaptic(settings.haptic_enabled);
    }
  };

  const generateIcebreaker = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await api.leadIcebreaker(lead.id, icebreakerStyle);
      setIcebreakers(result.drafts);
      playLeadChime(settings.sound_enabled);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (status: LeadStatus) => {
    setBusy(true);
    try {
      await api.leadStatus(lead.id, status);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const markFalsePositive = async () => {
    setBusy(true);
    setError('');
    try {
      await api.leadFalsePositive(lead.id, learnStops);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const saveCRM = async (patch: { crm_stage?: CRMStage; notes?: string; followup_hours?: number; clear_followup?: boolean }) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await api.leadCRM(lead.id, {
        crm_stage: patch.crm_stage ?? crmStage,
        notes: patch.notes ?? notes,
        followup_hours: patch.followup_hours,
        clear_followup: patch.clear_followup,
      });
      setCrmStage(updated.crm_stage || 'new');
      setNotes(updated.notes || '');
      setFollowUpAt(updated.followup_at || '');
      if (patch.followup_hours) {
        setNotice(isRu ? `Напоминание поставлено на +${patch.followup_hours}ч` : `Follow-up set for +${patch.followup_hours}h`);
      } else {
        setNotice(isRu ? 'CRM сохранена' : 'CRM updated');
      }
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const saveDraftToTelegram = async (text: string, idx: number) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api.leadDraft(lead.id, text);
      setDraftSavedIdx(idx);
      setNotice(
        isRu
          ? 'Черновик сохранён прямо в диалог с клиентом в Telegram! Откройте чат и нажмите Enter.'
          : 'Draft saved straight to the client DM in Telegram! Open the chat and press Enter.',
      );
      setTimeout(() => setDraftSavedIdx(null), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const toggleMuteAuthor = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await api.leadMuteAuthor(lead.id, !authorMuted);
      setAuthorMuted(res.muted);
      setNotice(
        res.muted
          ? isRu
            ? 'Автор добавлен в тихий мут — его сообщения больше не будут тратить токены.'
            : 'Author muted — future messages will be skipped before LLM.'
          : isRu
            ? 'Автор разблокирован.'
            : 'Author unmuted.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const practice = () => {
    try {
      sessionStorage.setItem('mia_roleplay_lead', String(lead.id));
    } catch {
      // ignore
    }
    navigate('consultant');
  };

  return (
    <motion.article layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="panel overflow-hidden">
      <button type="button" className="w-full p-4 text-left" onClick={() => void expand()}>
        <div className="flex items-start gap-3.5">
          <div
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-xs font-bold tabular-nums ${
              lead.score >= 85
                ? 'border-accent/40 bg-accent/15 text-accent'
                : lead.score >= 61
                  ? 'border-sky/40 bg-sky/15 text-sky'
                  : 'border-amber-400/35 bg-amber-400/12 text-amber-200'
            }`}
          >
            {lead.score}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
              {!viewed && <Badge tone="mint">{t('new')}</Badge>}
              <Badge tone={CATEGORY_TONE[lead.category] ?? 'slate'}>{categoryLabel(lead.category)}</Badge>
              {crmStage !== 'new' && (
                <Badge tone={crmStage === 'won' ? 'mint' : crmStage === 'lost' ? 'rose' : 'cyan'}>
                  {crmOptions.find((o) => o.value === crmStage)?.label ?? crmStage}
                </Badge>
              )}
              {(lead.author_chats_count ?? 0) > 1 && (
                <Badge tone="amber">
                  {isRu ? `Повторный запрос · ${lead.author_chats_count} чата` : `Cross-chat · ${lead.author_chats_count} chats`}
                </Badge>
              )}
              {followUpAt && (
                <Badge tone="cyan">
                  <BellRing className="h-3 w-3" /> Follow-up
                </Badge>
              )}
              <span className="truncate font-medium text-ink-text/80">{lead.chat_title || 'Telegram'}</span>
              <span>·</span>
              <span>{lead.lang.toUpperCase()}</span>
              {lead.matched_tags?.slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  className="rounded-md border border-line bg-raised px-1.5 py-0.5 text-[11px] text-slate-300"
                >
                  {tag}
                </span>
              ))}
            </div>
            <p className={`mt-2 text-sm leading-relaxed text-ink-text ${expanded ? '' : 'line-clamp-2'}`}>
              {lead.text}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
              <span className="font-medium text-slate-300">{lead.author_name || copy.unknownAuthor}</span>
              {lead.author_username && <span>@{lead.author_username}</span>}
              {lead.reason && <span className="truncate">· {lead.reason}</span>}
            </div>
          </div>
          <ChevronDown
            className={`mt-1 h-4 w-4 shrink-0 text-muted transition-transform duration-150 ${
              expanded ? 'rotate-180' : ''
            }`}
          />
        </div>
      </button>

      {expanded && (
        <div className="space-y-3 border-t border-line bg-bg/40 px-4 pb-4 pt-3.5">
          {error && (
            <p className="rounded-lg border border-live/40 bg-live/10 px-3 py-2 text-xs text-live">
              {error}
            </p>
          )}
          {notice && (
            <p className="rounded-lg border border-success/40 bg-success/10 px-3 py-2 text-xs text-success">
              {notice}
            </p>
          )}

          {lead.reply_context && (
            <div className="rounded-lg border-l-2 border-accent bg-raised/70 px-3 py-2 text-xs text-muted">
              <span className="font-semibold text-accent">
                {isRu ? 'Контекст реплая:' : 'Reply context:'}
              </span>{' '}
              <span className="text-ink-text/85">{lead.reply_context}</span>
            </div>
          )}

          {/* Navigation buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn-primary btn-sm" disabled={!profileLink} onClick={() => void openProfile()}>
              <UserRound className="h-3.5 w-3.5" /> {t('openProfile')}
            </button>
            <button
              type="button"
              className="btn-sm"
              disabled={!messageLink}
              onClick={() => openTelegramTarget(messageLink)}
            >
              <ExternalLink className="h-3.5 w-3.5" /> {t('openMessage')}
            </button>
            <button type="button" className="btn-sm" onClick={() => void copyIdentifier()}>
              <Copy className="h-3.5 w-3.5" /> {copied ? t('copied') : t('copyId')}
            </button>
            {lead.msg_link && (
              <a className="btn-sm" href={lead.msg_link} target="_blank" rel="noreferrer">
                <MessageCircle className="h-3.5 w-3.5" /> {copy.openInTelegram}
              </a>
            )}
            <HelpTip text={copy.help.leadLinks} />
          </div>

          {/* Workflow controls */}
          <div className="flex flex-wrap items-center gap-2">
            <Select
              compact
              className="w-40"
              value={lead.status}
              onChange={(event) => void changeStatus(event.target.value as LeadStatus)}
              disabled={busy}
            >
              {statusOptions.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
            <label className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-lg border border-line bg-raised px-2.5 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={learnStops}
                onChange={(event) => setLearnStops(event.target.checked)}
              />
              <span>{copy.learnStopCheckbox}</span>
            </label>
            <button
              type="button"
              className="btn-danger btn-sm"
              disabled={busy}
              onClick={() => void markFalsePositive()}
            >
              <Flag className="h-3.5 w-3.5" /> {t('falsePositive')}
            </button>
            <HelpTip text={copy.help.leadFalsePositive} />
            {lead.author_id > 0 && (
              <button
                type="button"
                className="btn-sm"
                disabled={busy}
                onClick={() => void toggleMuteAuthor()}
                title={isRu ? 'Игнорировать все будущие сообщения этого автора до вызова ИИ' : 'Mute this author before LLM'}
              >
                <UserX className="h-3.5 w-3.5 text-warn" />{' '}
                {authorMuted ? (isRu ? 'Размутить' : 'Unmute') : isRu ? 'Мут автора' : 'Mute author'}
              </button>
            )}
            <button type="button" className="btn-sm ml-auto" onClick={practice}>
              <Sparkles className="h-3.5 w-3.5 text-accent" /> {t('practice')}
            </button>
            <HelpTip text={copy.help.leadRoleplay} />
          </div>

          {/* Mini-CRM & Follow-up */}
          <div className="rounded-xl border border-line bg-surface p-3.5">
            <div className="mb-2.5 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-ink-text">
                {isRu ? 'Мини-CRM и напоминания' : 'Mini-CRM & Follow-up'}
              </span>
              <HelpTip
                text={
                  isRu
                    ? 'Ведите сделку по стадиям и ставьте Follow-up напоминания — бот сам напомнит в Telegram, чтобы горячий клиент не остыл.'
                    : 'Track deal stages and schedule Follow-up reminders sent directly to your Telegram bot.'
                }
              />
              <Select
                compact
                className="w-36"
                value={crmStage}
                onChange={(event) => void saveCRM({ crm_stage: event.target.value as CRMStage })}
                disabled={busy}
              >
                {crmOptions.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </Select>
              <button
                type="button"
                className="btn-sm"
                disabled={busy}
                onClick={() => void saveCRM({ followup_hours: 24 })}
              >
                <BellRing className="h-3.5 w-3.5 text-accent" /> +24ч
              </button>
              <button
                type="button"
                className="btn-sm"
                disabled={busy}
                onClick={() => void saveCRM({ followup_hours: 72 })}
              >
                <BellRing className="h-3.5 w-3.5 text-sky" /> +3д
              </button>
            </div>
            <div className="flex gap-2">
              <input
                className="field h-9 text-xs"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={isRu ? 'Заметка по клиенту (бюджет, договорённости)...' : 'Client note (budget, next steps)...'}
              />
              <button
                type="button"
                className="btn-sm h-9"
                disabled={busy}
                onClick={() => void saveCRM({ notes })}
              >
                {t('save')}
              </button>
            </div>
          </div>

          {/* Icebreaker */}
          <div className="rounded-xl border border-line bg-surface p-3.5">
            <div className="mb-2.5 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-ink-text">{t('icebreaker')}</span>
              <HelpTip text={copy.help.leadIcebreaker} />
              <Select
                compact
                className="w-36"
                value={icebreakerStyle}
                onChange={(event) => setIcebreakerStyle(event.target.value)}
              >
                <option value="consultative">{copy.iceStyleConsultative}</option>
                <option value="direct">{copy.iceStyleDirect}</option>
                <option value="question">{copy.iceStyleQuestion}</option>
              </Select>
              <button
                type="button"
                className="btn-sm ml-auto"
                disabled={busy}
                onClick={() => void generateIcebreaker()}
              >
                <Sparkles className="h-3.5 w-3.5 text-accent" /> {t('regenerate')}
              </button>
            </div>
            {icebreakers.length === 0 ? (
              <p className="text-xs text-muted">{t('noData')}</p>
            ) : (
              <div className="space-y-2">
                {icebreakers.map((draft, index) => (
                  <div
                    key={`${index}-${draft.slice(0, 12)}`}
                    className="flex items-start gap-2 rounded-lg border border-line bg-raised/70 p-2.5"
                  >
                    <p className="flex-1 text-xs leading-relaxed text-ink-text/90">{draft}</p>
                    <button
                      type="button"
                      className="btn-primary btn-sm h-7 px-2 text-[11px]"
                      disabled={busy || !lead.author_username}
                      onClick={() => void saveDraftToTelegram(draft, index)}
                      title={
                        lead.author_username
                          ? isRu
                            ? 'Сохранить этот текст как черновик (Draft) прямо в диалог с клиентом в Telegram'
                            : 'Save as a native Telegram DM draft (zero spam risk)'
                          : isRu
                            ? 'У автора нет @username'
                            : 'Lead has no @username'
                      }
                    >
                      <Send className="h-3 w-3" />{' '}
                      {draftSavedIdx === index ? (isRu ? 'В черновике!' : 'Saved!') : isRu ? 'В черновик TG' : 'TG Draft'}
                    </button>
                    <button
                      type="button"
                      className="btn-sm h-7 w-7 p-0"
                      onClick={() => void navigator.clipboard?.writeText(draft)}
                      title={copy.copyDraft}
                      aria-label={copy.copyDraft}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {viewed && (
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-accent/80">
              <Check className="h-3.5 w-3.5" /> {t('viewed')}
            </p>
          )}
        </div>
      )}
    </motion.article>
  );
}
