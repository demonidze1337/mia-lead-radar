import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, CheckCircle2, CircleAlert, CircleDashed, Radar, Radio, RefreshCw, Sparkles, Wand2,
} from 'lucide-react';
import { api, type FunnelSummary, type Lead, type PipelineStats } from '../api/client';
import {
  Badge, CardHeader, EmptyState, ErrorState, Panel, Skeletons, Stat,
} from '../components/ui';
import { useApp } from '../appContext';
import { useI18n } from '../i18n';
import { getUICopy } from '../i18n/copy';

export default function DashboardView() {
  const { t, language } = useI18n();
  const copy = useMemo(() => getUICopy(language), [language]);
  const isRu = language === 'ru' || language === 'uk';
  const { navigate, openSetup, setup, settings } = useApp();
  const [funnel, setFunnel] = useState<FunnelSummary | null>(null);
  const [stats, setStats] = useState<PipelineStats | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [summary, pipeline, feed] = await Promise.all([
        api.funnel(undefined, 7),
        api.pipelineStats(),
        api.listLeads({ limit: 5 }),
      ]);
      setFunnel(summary);
      setStats(pipeline);
      setLeads(feed.leads);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  if (loading) return <Skeletons rows={4} />;
  if (error) return <ErrorState error={error} onRetry={() => void load()} />;

  const checklist = [
    {
      label: copy.checkLLM,
      ok: Boolean(settings.llm.fast_model),
      value: settings.llm.fast_model || copy.needsSetup,
      onClick: openSetup,
    },
    {
      label: copy.checkTelegram,
      ok: (setup.accounts?.length ?? 0) > 0,
      value: (setup.accounts?.length ?? 0) > 0 ? copy.configured : copy.needsSetup,
      onClick: () => navigate('chats'),
    },
    {
      label: copy.checkRadar,
      ok: Boolean(setup.has_active_radar),
      value: setup.has_active_radar ? copy.configured : copy.needsSetup,
      onClick: () => navigate('radar'),
    },
    {
      label: copy.checkPipeline,
      ok: Boolean(stats?.running && !stats?.paused),
      value: stats?.running ? (stats.paused ? copy.pipePaused : copy.pipeRunning) : copy.pipeStopped,
      onClick: () => navigate('terminal'),
    },
  ];

  const howItWorks = isRu
    ? [
        { num: '01', title: 'Опишите оффер', text: 'Укажите ваши услуги, языки и фразы в Радаре — ИИ поможет собрать точный список 70/30.' },
        { num: '02', title: 'Мгновенный отсев шума', text: 'Локальный фильтр (<1 мс) отбрасывает ботов, спам и саморекламу конкурентов без затрат ИИ.' },
        { num: '03', title: 'Оценка нейросетью', text: 'Локальная модель или ваш API-ключ оценивает реальный спрос от 0 до 100 и готовит 3 черновика.' },
        { num: '04', title: 'Выход на клиента', text: 'Открывайте пост или профиль в 1 клик, а AI-аудит будет сам чистить шумные фразы.' },
      ]
    : [
        { num: '01', title: 'Describe your offer', text: 'Set your niche, languages, and phrases in Radar — AI generates a 70/30 keyword pack.' },
        { num: '02', title: 'Instant noise filtering', text: 'Zero-network <1 ms prefilter drops bots, spam, and competitor self-promo automatically.' },
        { num: '03', title: 'AI qualification', text: 'Your local model or BYOK key scores buyer intent 0–100 and drafts 3 natural openers.' },
        { num: '04', title: 'Close faster', text: 'Jump straight to the chat message or profile in 1 click while AI Audit tightens your radar.' },
      ];

  const pipelineStatusText = stats?.running
    ? stats.paused
      ? copy.pipePaused
      : copy.pipeRunning
    : copy.pipeStopped;

  return (
    <div className="flex flex-col gap-8">
      {/* Vibe-Battle inspired bold Hero section */}
      <section className="rounded-2xl border border-line bg-surface px-6 py-8 sm:px-10 sm:py-10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-[0.16em] text-accent">
            {copy.selfHostedBadge}
          </span>
          <button type="button" className="btn-ghost btn-sm" onClick={() => void load()}>
            <RefreshCw className="h-3.5 w-3.5" /> {t('refresh')}
          </button>
        </div>
        <h1 className="mt-3 max-w-3xl text-3xl font-extrabold tracking-tight text-ink-text sm:text-5xl">
          {isRu ? 'Ловите клиентов в Telegram, а не шум.' : 'Catch Telegram buyers, not noise.'}
        </h1>
        <p className="mt-3 max-w-2xl text-base text-muted sm:text-lg">
          {isRu
            ? 'Локальный фильтр за <1 мс + ваша нейросеть находят живые запросы в чатах и готовят первое сообщение на языке клиента.'
            : 'Sub-millisecond local prefilter + your local or BYOK LLM find real buyer-intent posts and draft first messages in the lead’s language.'}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" className="btn-primary btn-lg" onClick={() => navigate('radar')}>
            <Radar className="h-4 w-4" /> {t('radar')}
          </button>
          <button type="button" className="btn btn-lg" onClick={() => navigate('leads')}>
            {t('leads')}
          </button>
          <button type="button" className="btn btn-lg" onClick={openSetup}>
            <Wand2 className="h-4 w-4" /> {t('setup')}
          </button>
        </div>
      </section>

      {/* Crisp Stats Strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label={t('messages')}
          value={funnel?.messages_seen ?? 0}
          hint={`${funnel?.tier0_rejected ?? 0} ${t('rejected').toLowerCase()}`}
        />
        <Stat
          label={t('leads')}
          value={funnel?.total_leads ?? 0}
          tone="cyan"
          hint={copy.clearCountLabel(funnel?.clear_count ?? 0)}
        />
        <Stat
          label={t('viewed')}
          value={funnel?.viewed_count ?? 0}
          tone="amber"
          hint={`${funnel?.profile_opened_count ?? 0} ${t('profileOpened').toLowerCase()}`}
        />
        <Stat
          label={t('savedTime')}
          value={`${Math.round((funnel?.saved_time_seconds ?? 0) / 60)} ${copy.minutesShort}`}
          tone="mint"
          hint={copy.minScoreHint(settings.min_lead_score)}
          help={copy.help.savedTime}
        />
      </section>

      {/* Readiness Checklist + How it works (2 columns) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel className="p-5 sm:p-6">
          <CardHeader title={copy.quickChecklist} subtitle={copy.checklistSubtitle} />
          <div className="space-y-2.5">
            {checklist.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className="flex w-full items-center gap-3 rounded-lg border border-line bg-raised px-3.5 py-3 text-left transition-colors duration-150 hover:border-muted"
              >
                {item.ok ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-success" />
                ) : (
                  <CircleDashed className="h-5 w-5 shrink-0 text-warn" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink-text">{item.label}</p>
                  <p className={`truncate text-xs ${item.ok ? 'text-success' : 'text-warn'}`}>
                    {item.value}
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted" />
              </button>
            ))}
          </div>
        </Panel>

        <Panel className="p-5 sm:p-6">
          <CardHeader
            title={isRu ? 'Как это работает' : 'How it works'}
            subtitle={isRu ? 'Полный цикл от сообщения в чате до сделки' : 'End-to-end flow from chat message to client'}
          />
          <ol className="space-y-3">
            {howItWorks.map((step) => (
              <li key={step.num} className="flex gap-3 rounded-lg border border-line bg-raised/60 p-3">
                <span className="font-mono text-xs font-bold text-accent">{step.num}</span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink-text">{step.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </Panel>
      </div>

      {/* Funnel + Pipeline */}
      <div className="grid gap-6 xl:grid-cols-[1.45fr_1fr]">
        <Panel className="p-5 sm:p-6">
          <CardHeader
            title={t('funnel')}
            subtitle={copy.lastNDays(funnel?.days ?? 7)}
            help={copy.help.funnel}
            action={
              <Badge tone={funnel?.noise_guard_triggered ? 'rose' : 'mint'}>
                {funnel?.noise_guard_triggered ? t('noiseGuard') : copy.statusHealthy}
              </Badge>
            }
          />
          <FunnelBars funnel={funnel} />
        </Panel>

        <Panel className="flex flex-col p-5 sm:p-6">
          <CardHeader
            title={t('terminal')}
            help={copy.help.terminalPipeline}
            action={
              <Badge tone={stats?.running && !stats?.paused ? 'mint' : 'amber'}>
                {pipelineStatusText}
              </Badge>
            }
          />
          <div className="space-y-2.5 text-sm">
            <Row label={t('status')} value={pipelineStatusText} />
            <Row
              label={t('accounts')}
              value={copy.accountsSummary(stats?.active_accounts ?? 0, stats?.flooded_accounts ?? 0)}
            />
            <Row label={t('messages')} value={String(stats?.processed_msgs ?? 0)} />
            <Row label={t('leads')} value={String(stats?.qualified_leads ?? 0)} />
          </div>
          {stats?.last_error && (
            <p className="mt-3 rounded-lg border border-live/40 bg-live/10 p-2.5 text-xs text-live">
              {stats.last_error}
            </p>
          )}
          <button
            type="button"
            className="btn mt-4 w-full"
            onClick={() => navigate('terminal')}
          >
            <Radio className="h-4 w-4 text-accent" />
            <span>{t('terminal')}</span>
            <ArrowRight className="ml-auto h-4 w-4 text-muted" />
          </button>
        </Panel>
      </div>

      {/* Recent Leads */}
      <Panel className="p-5 sm:p-6">
        <CardHeader
          title={t('leads')}
          action={
            <button type="button" className="btn-sm" onClick={() => navigate('leads')}>
              {t('all')} <ArrowRight className="h-3.5 w-3.5" />
            </button>
          }
        />
        {leads.length === 0 ? (
          <EmptyState
            text={t('empty')}
            hint={copy.noLeadsHint}
            action={
              <button type="button" className="btn-sm" onClick={() => navigate('radar')}>
                <Sparkles className="h-3.5 w-3.5 text-accent" /> {t('radar')}
              </button>
            }
          />
        ) : (
          <div className="space-y-2">
            {leads.map((lead) => (
              <button
                key={lead.id}
                type="button"
                onClick={() => navigate('leads')}
                className="flex w-full items-start gap-3 rounded-lg border border-line bg-raised p-3.5 text-left transition-colors duration-150 hover:border-muted"
              >
                <span
                  className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                    lead.category === 'clear'
                      ? 'bg-success'
                      : lead.category === 'potential'
                        ? 'bg-accent'
                        : 'bg-warn'
                  }`}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <b className="font-mono text-ink-text">{lead.score}</b>
                    <span>·</span>
                    <span className="truncate">{lead.chat_title || 'Telegram'}</span>
                    <span>·</span>
                    <span>{lead.lang.toUpperCase()}</span>
                    {lead.status === 'new' && <Badge tone="mint">{t('new')}</Badge>}
                  </span>
                  <span className="mt-1 line-clamp-2 block text-sm text-ink-text/90">{lead.text}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </Panel>

      {funnel?.noise_guard_triggered && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-warn/40 bg-warn/10 p-4 text-sm text-warn">
          <CircleAlert className="h-5 w-5 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="font-bold">{t('noiseGuard')}</p>
            <p className="mt-0.5 text-xs text-ink-text/80">
              {copy.noiseBannerText(funnel.trash_ratio_pct.toFixed(1), funnel.noisy_tags.length)}
            </p>
          </div>
          <button type="button" className="btn-sm" onClick={() => navigate('analytics')}>
            {copy.openAnalytics}
          </button>
        </div>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line pb-2 last:border-0 last:pb-0">
      <span className="text-muted">{label}</span>
      <span className="font-mono text-right font-semibold text-ink-text">{value}</span>
    </div>
  );
}

function FunnelBars({ funnel }: { funnel: FunnelSummary | null }) {
  const { t } = useI18n();
  const items = [
    { label: t('messages'), value: funnel?.messages_seen ?? 0, color: 'bg-sky' },
    { label: t('passed'), value: funnel?.tier0_passed ?? 0, color: 'bg-accent' },
    { label: t('leads'), value: funnel?.total_leads ?? 0, color: 'bg-success' },
    { label: t('viewed'), value: funnel?.viewed_count ?? 0, color: 'bg-warn' },
    { label: t('profileOpened'), value: funnel?.profile_opened_count ?? 0, color: 'bg-violet-400' },
  ];
  const max = Math.max(...items.map((item) => item.value), 1);
  return (
    <div className="space-y-3">
      {items.map((item) => (
        <div key={item.label}>
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="text-muted">{item.label}</span>
            <span className="font-mono font-semibold tabular-nums text-ink-text">{item.value}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-raised">
            <div
              className={`h-full rounded-full ${item.color}`}
              style={{ width: `${Math.max(2, (item.value / max) * 100)}%` }}
            />
          </div>
        </div>
      ))}
      <div className="flex items-center justify-between border-t border-line pt-3 text-xs">
        <span className="text-muted">{t('trashRatio')}</span>
        <span className={`font-mono font-bold ${funnel?.noise_guard_triggered ? 'text-live' : 'text-success'}`}>
          {(funnel?.trash_ratio_pct ?? 0).toFixed(1)}%
        </span>
      </div>
    </div>
  );
}
