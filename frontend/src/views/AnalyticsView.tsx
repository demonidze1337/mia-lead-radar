import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, BellOff, BellRing, Gauge, ShieldCheck } from 'lucide-react';
import {
  api, type DailyMetric, type FunnelSummary, type RadarProfile, type TagStat, type TrashSample,
} from '../api/client';
import {
  Badge, CardHeader, EmptyState, ErrorState, Panel, SectionTitle, Select, Skeleton, Stat,
} from '../components/ui';
import { useI18n } from '../i18n';
import { getUICopy } from '../i18n/copy';

export default function AnalyticsView() {
  const { t, language } = useI18n();
  const copy = useMemo(() => getUICopy(language), [language]);
  const [radars, setRadars] = useState<RadarProfile[]>([]);
  const [radarID, setRadarID] = useState(0);
  const [days, setDays] = useState(7);
  const [funnel, setFunnel] = useState<FunnelSummary | null>(null);
  const [daily, setDaily] = useState<DailyMetric[]>([]);
  const [trash, setTrash] = useState<TrashSample[]>([]);
  const [tags, setTags] = useState<TagStat[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [noiseMessage, setNoiseMessage] = useState('');

  const load = async (selected = radarID, period = days) => {
    setLoading(true);
    setError('');
    try {
      const radarList = await api.listRadars();
      setRadars(radarList);
      const chosen = selected || (radarList.find((item) => item.is_active) ?? radarList[0])?.id || 0;
      setRadarID(chosen);
      const [summary, metrics, samples, tagStats] = await Promise.all([
        api.funnel(chosen || undefined, period),
        api.daily(chosen || undefined, period),
        api.trashSamples(chosen || undefined),
        api.tagStats(chosen || undefined),
      ]);
      setFunnel(summary);
      setDaily(metrics);
      setTrash(samples);
      setTags(tagStats);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const maximumDaily = useMemo(
    () => Math.max(...daily.map((item) => item.messages_seen), 1),
    [daily],
  );

  const checkNoise = async () => {
    if (!radarID) return;
    setBusy(true);
    setNoiseMessage('');
    try {
      const result = await api.checkNoiseGuard(radarID);
      setNoiseMessage(
        result.alert
          ? `${result.alert.recommended_action}${result.alert.throttled_tags.length ? ` (${result.alert.throttled_tags.join(', ')})` : ''}`
          : copy.noNoisyTagsMsg,
      );
      await load(radarID, days);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const toggleThrottle = async (tag: TagStat) => {
    setBusy(true);
    try {
      const active = tag.throttled_until && new Date(tag.throttled_until).getTime() > Date.now();
      await api.throttleTag(radarID, tag.tag, undefined, Boolean(active));
      await load(radarID, days);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  if (loading && !funnel) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} />
        ))}
      </div>
    );
  }
  if (error && !funnel) return <ErrorState error={error} onRetry={() => void load()} />;

  return (
    <div className="space-y-5">
      <SectionTitle
        eyebrow={copy.eyebrowAnalytics}
        title={t('analytics')}
        subtitle={t('analyticsSubtitle')}
        help={copy.help.noiseGuard}
        actions={
          <>
            <Select
              className="w-44"
              value={radarID}
              onChange={(event) => {
                const value = Number(event.target.value);
                setRadarID(value);
                void load(value, days);
              }}
            >
              <option value={0}>{t('all')}</option>
              {radars.map((radar) => (
                <option key={radar.id} value={radar.id}>
                  {radar.name}
                </option>
              ))}
            </Select>
            <Select
              className="w-28"
              value={days}
              onChange={(event) => {
                const value = Number(event.target.value);
                setDays(value);
                void load(radarID, value);
              }}
            >
              {[1, 7, 14, 30, 90].map((value) => (
                <option key={value} value={value}>
                  {copy.daysOption(value)}
                </option>
              ))}
            </Select>
            <button
              type="button"
              className="btn"
              disabled={busy || !radarID}
              onClick={() => void checkNoise()}
            >
              <ShieldCheck className="h-4 w-4 text-accent" /> {t('noiseGuard')}
            </button>
          </>
        }
      />

      {error && (
        <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">
          {error}
        </p>
      )}
      {noiseMessage && (
        <p className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-sm text-amber-100">
          {noiseMessage}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t('messages')} value={funnel?.messages_seen ?? 0} />
        <Stat label={t('passed')} value={funnel?.tier0_passed ?? 0} tone="cyan" />
        <Stat
          label={t('leads')}
          value={funnel?.total_leads ?? 0}
          tone="mint"
          hint={copy.clearCountLabel(funnel?.clear_count ?? 0)}
        />
        <Stat
          label={t('trashRatio')}
          value={`${(funnel?.trash_ratio_pct ?? 0).toFixed(1)}%`}
          tone={funnel?.noise_guard_triggered ? 'rose' : 'amber'}
          help={copy.help.noiseGuard}
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
        <Panel className="p-5">
          <CardHeader
            icon={<Gauge className="h-4 w-4 text-sky" />}
            title={t('funnel')}
            help={copy.help.funnel}
            action={
              <Badge tone={funnel?.noise_guard_triggered ? 'rose' : 'mint'}>
                {funnel?.noise_guard_triggered ? t('noiseGuard') : copy.statusClean}
              </Badge>
            }
          />
          <div className="space-y-3">
            {[
              { label: t('messages'), value: funnel?.messages_seen ?? 0, color: 'bg-sky' },
              { label: t('passed'), value: funnel?.tier0_passed ?? 0, color: 'bg-accent' },
              { label: t('leads'), value: funnel?.total_leads ?? 0, color: 'bg-emerald-400' },
              { label: t('viewed'), value: funnel?.viewed_count ?? 0, color: 'bg-amber-300' },
              { label: t('profileOpened'), value: funnel?.profile_opened_count ?? 0, color: 'bg-violet-400' },
            ].map((item) => (
              <div key={item.label}>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-muted">{item.label}</span>
                  <span className="font-semibold tabular-nums text-ink-text">{item.value}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-raised">
                  <div
                    className={`h-full rounded-full ${item.color}`}
                    style={{
                      width: `${Math.max(2, (item.value / Math.max(funnel?.messages_seen ?? 1, 1)) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel className="p-5">
          <CardHeader title={t('daily')} />
          <div className="flex h-40 items-end gap-1.5">
            {daily.length === 0 ? (
              <div className="w-full">
                <EmptyState text={t('noData')} />
              </div>
            ) : (
              daily.map((metric) => (
                <div key={metric.date} className="group flex flex-1 flex-col items-center justify-end gap-1">
                  <span className="hidden text-[10px] text-muted group-hover:block">
                    {metric.messages_seen}
                  </span>
                  <div
                    className="w-full rounded-t bg-sky/55 transition-colors duration-150 group-hover:bg-sky"
                    style={{
                      height: `${Math.max(4, (metric.messages_seen / maximumDaily) * 100)}%`,
                    }}
                    title={`${metric.date}: ${metric.messages_seen}`}
                  />
                </div>
              ))
            )}
          </div>
          {daily.length > 0 && (
            <div className="mt-2 flex justify-between text-[11px] text-muted">
              <span>{daily[0]?.date ?? ''}</span>
              <span>{daily[daily.length - 1]?.date ?? ''}</span>
            </div>
          )}
        </Panel>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel className="p-5">
          <CardHeader
            title={t('noisyTags')}
            help={copy.help.noisyTags}
            action={<Badge tone="rose">{copy.throttledBadge(tags.filter(isThrottled).length)}</Badge>}
          />
          {tags.length === 0 ? (
            <EmptyState text={t('noData')} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-line text-muted">
                  <tr>
                    <th className="py-2 font-semibold">{copy.colTag}</th>
                    <th className="py-2 font-semibold">{copy.colHits}</th>
                    <th className="py-2 font-semibold">{copy.colTrash}</th>
                    <th className="py-2 font-semibold">{copy.colFP}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {tags.slice(0, 20).map((stat) => {
                    const active = isThrottled(stat);
                    return (
                      <tr key={`${stat.radar_id}-${stat.tag}`} className="border-t border-line/60">
                        <td className="max-w-[12rem] truncate py-2 font-medium text-ink-text">
                          {stat.tag}
                        </td>
                        <td className="tabular-nums text-muted">{stat.total_hits}</td>
                        <td className={`tabular-nums ${stat.trash_hits > 0 ? 'text-rose-300' : 'text-muted'}`}>
                          {stat.trash_hits}
                        </td>
                        <td className="tabular-nums text-amber-200">{stat.false_positive_hits}</td>
                        <td className="py-1.5 text-right">
                          <button
                            type="button"
                            className={`btn-sm h-7 px-2 text-[11px] ${active ? 'border-amber-300/40 text-amber-200' : ''}`}
                            disabled={busy}
                            onClick={() => void toggleThrottle(stat)}
                          >
                            {active ? (
                              <>
                                <BellOff className="h-3 w-3" /> {t('unthrottle')}
                              </>
                            ) : (
                              <>
                                <BellRing className="h-3 w-3" /> {t('throttle')}
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel className="p-5">
          <CardHeader title={t('trashSamples')} help={copy.help.trashSamples} />
          {trash.length === 0 ? (
            <EmptyState text={t('noData')} />
          ) : (
            <div className="max-h-[42vh] space-y-2 overflow-y-auto pr-1">
              {trash.map((sample) => (
                <div
                  key={sample.id}
                  className="rounded-xl border border-line bg-raised/60 p-3"
                >
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <Badge tone="rose">{sample.source}</Badge>
                    <span className="text-muted">
                      {sample.reason} · {sample.lang.toUpperCase()} · {sample.score}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-300">
                    {sample.text_excerpt}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {funnel?.noise_guard_triggered && (
        <div className="flex items-center gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-sm text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{copy.noiseWarningLine(funnel.trash_ratio_pct.toFixed(1))}</span>
        </div>
      )}
    </div>
  );
}

function isThrottled(stat: TagStat): boolean {
  return Boolean(stat.throttled_until && new Date(stat.throttled_until).getTime() > Date.now());
}
