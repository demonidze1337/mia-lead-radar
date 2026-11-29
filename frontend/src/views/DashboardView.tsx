import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, CheckCircle2, CircleAlert, CircleDashed, Gauge, Radar, Radio, RefreshCw, Sparkles,
} from 'lucide-react';
import { api, type FunnelSummary, type Lead, type PipelineStats } from '../api/client';
import {
  Badge, CardHeader, EmptyState, ErrorState, Panel, SectionTitle, Skeletons, Stat,
} from '../components/ui';
import { useApp } from '../appContext';
import { useI18n } from '../i18n';
import { getUICopy } from '../i18n/copy';

export default function DashboardView() {
  const { t, language } = useI18n();
  const copy = useMemo(() => getUICopy(language), [language]);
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

  const pipelineStatusText = stats?.running
    ? stats.paused
      ? copy.pipePaused
      : copy.pipeRunning
    : copy.pipeStopped;

  return (
    <div className="space-y-5">
      <SectionTitle
        eyebrow={copy.eyebrowOverview}
        title={t('dashboard')}
        subtitle={t('dashboardSubtitle')}
        actions={
          <button type="button" className="btn" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" /> {t('refresh')}
          </button>
        }
      />

      <Panel className="p-5">
        <CardHeader
          title={copy.quickChecklist}
          subtitle={copy.checklistSubtitle}
          action={
            !setup.setup_completed ? (
              <button type="button" className="btn-primary btn-sm" onClick={openSetup}>
                {t('openSetup')}
              </button>
            ) : undefined
          }
        />
        <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          {checklist.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={item.onClick}
              className="flex items-center gap-3 rounded-xl border border-line bg-raised/70 p-3 text-left transition-colors duration-150 hover:border-line-strong hover:bg-raised"
            >
              {item.ok ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-accent" />
              ) : (
                <CircleDashed className="h-5 w-5 shrink-0 text-amber-300" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-ink-text">{item.label}</p>
                <p className={`truncate text-xs ${item.ok ? 'text-accent' : 'text-amber-200'}`}>
                  {item.value}
                </p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted" />
            </button>
          ))}
        </div>
      </Panel>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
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
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.45fr_1fr]">
        <Panel className="p-5">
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

        <Panel className="flex flex-col p-5">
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
            <p className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-200">
              {stats.last_error}
            </p>
          )}
          <button
            type="button"
            className="btn mt-auto w-full pt-0"
            style={{ marginTop: '1rem' }}
            onClick={() => navigate('terminal')}
          >
            <Radio className="h-4 w-4 text-accent" />
            <span>{t('terminal')}</span>
            <ArrowRight className="ml-auto h-4 w-4 text-muted" />
          </button>
        </Panel>
      </div>

      <Panel className="p-5">
        <CardHeader
          title={t('leads')}
          action={
            <button type="button" className="btn-sm" onClick={() => navigate('leads')}>
              {t('all')} <ArrowRight className="h-3.5 w-3.5" />
            </button>
          }
        />
        {leads.length === 0 ? (
          <EmptyState text={t('empty')} hint={copy.noLeadsHint} />
        ) : (
          <div className="space-y-2">
            {leads.map((lead) => (
              <button
                key={lead.id}
                type="button"
                onClick={() => navigate('leads')}
                className="flex w-full items-start gap-3 rounded-xl border border-line bg-raised/60 p-3.5 text-left transition-colors duration-150 hover:border-accent/40 hover:bg-raised"
              >
                <span
                  className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                    lead.category === 'clear'
                      ? 'bg-accent'
                      : lead.category === 'potential'
                        ? 'bg-sky'
                        : 'bg-amber-300'
                  }`}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <b className="text-ink-text">{lead.score}</b>
                    <span>·</span>
                    <span className="truncate">{lead.chat_title || 'Telegram'}</span>
                    <span>·</span>
                    <span>{lead.lang.toUpperCase()}</span>
                    {lead.status === 'new' && <Badge tone="mint">{t('new')}</Badge>}
                  </span>
                  <span className="mt-1 line-clamp-2 block text-sm text-slate-200">{lead.text}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </Panel>

      {funnel?.noise_guard_triggered && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-400/35 bg-amber-400/10 p-4 text-sm text-amber-100">
          <CircleAlert className="h-5 w-5 shrink-0 text-amber-300" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{t('noiseGuard')}</p>
            <p className="mt-0.5 text-xs text-amber-200/85">
              {copy.noiseBannerText(funnel.trash_ratio_pct.toFixed(1), funnel.noisy_tags.length)}
            </p>
          </div>
          <button
            type="button"
            className="btn-sm border-amber-300/40 text-amber-100"
            onClick={() => navigate('analytics')}
          >
            {copy.openAnalytics}
          </button>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <QuickAction icon={Radar} title={t('radar')} subtitle={t('radarSubtitle')} onClick={() => navigate('radar')} />
        <QuickAction icon={Sparkles} title={t('consultant')} subtitle={t('consultantSubtitle')} onClick={() => navigate('consultant')} />
        <QuickAction icon={Gauge} title={t('analytics')} subtitle={t('analyticsSubtitle')} onClick={() => navigate('analytics')} />
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line pb-2 last:border-0 last:pb-0">
      <span className="text-muted">{label}</span>
      <span className="text-right font-medium text-ink-text">{value}</span>
    </div>
  );
}

function FunnelBars({ funnel }: { funnel: FunnelSummary | null }) {
  const { t } = useI18n();
  const items = [
    { label: t('messages'), value: funnel?.messages_seen ?? 0, color: 'bg-sky' },
    { label: t('passed'), value: funnel?.tier0_passed ?? 0, color: 'bg-accent' },
    { label: t('leads'), value: funnel?.total_leads ?? 0, color: 'bg-emerald-400' },
    { label: t('viewed'), value: funnel?.viewed_count ?? 0, color: 'bg-amber-300' },
    { label: t('profileOpened'), value: funnel?.profile_opened_count ?? 0, color: 'bg-violet-400' },
  ];
  const max = Math.max(...items.map((item) => item.value), 1);
  return (
    <div className="space-y-3">
      {items.map((item) => (
        <div key={item.label}>
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="text-muted">{item.label}</span>
            <span className="font-semibold tabular-nums text-ink-text">{item.value}</span>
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
        <span className={`font-semibold ${funnel?.noise_guard_triggered ? 'text-rose-300' : 'text-accent'}`}>
          {(funnel?.trash_ratio_pct ?? 0).toFixed(1)}%
        </span>
      </div>
    </div>
  );
}

function QuickAction({
  icon: Icon,
  title,
  subtitle,
  onClick,
}: {
  icon: typeof Radar;
  title: string;
  subtitle: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="panel group flex items-start gap-3 p-4 text-left transition-colors duration-150 hover:border-accent/40"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-raised text-accent">
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-ink-text">{title}</span>
        <span className="mt-0.5 line-clamp-2 block text-xs text-muted">{subtitle}</span>
      </span>
      <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted transition-colors group-hover:text-accent" />
    </button>
  );
}
