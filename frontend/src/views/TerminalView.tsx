import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, Radio, RefreshCw } from 'lucide-react';
import { api, connectTerminal, type PipelineStats, type TerminalEvent } from '../api/client';
import { Badge, EmptyState, Panel, SectionTitle, Select, Toggle } from '../components/ui';
import { useI18n } from '../i18n';
import { getUICopy } from '../i18n/copy';

const LEVELS = ['all', 'info', 'warn', 'error', 'success'] as const;

export default function TerminalView() {
  const { t, language } = useI18n();
  const copy = useMemo(() => getUICopy(language), [language]);
  const [events, setEvents] = useState<TerminalEvent[]>([]);
  const [level, setLevel] = useState<(typeof LEVELS)[number]>('all');
  const [autoScroll, setAutoScroll] = useState(true);
  const [status, setStatus] = useState<'open' | 'closed' | 'error'>('closed');
  const [stats, setStats] = useState<PipelineStats | null>(null);
  const [paused, setPaused] = useState(false);
  const [busy, setBusy] = useState(false);
  const bottom = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const disconnect = connectTerminal({
      onEvent: (event) => setEvents((current) => [...current.slice(-599), event]),
      onStatus: setStatus,
    });
    return disconnect;
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      api
        .pipelineStats()
        .then((value) => {
          if (!cancelled) {
            setStats(value);
            setPaused(value.paused);
          }
        })
        .catch(() => undefined);
    void load();
    const timer = setInterval(load, 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  const filtered = useMemo(
    () => (level === 'all' ? events : events.filter((event) => event.level === level)),
    [events, level],
  );

  useEffect(() => {
    if (autoScroll) bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [filtered.length, autoScroll]);

  const togglePipeline = async () => {
    setBusy(true);
    try {
      if (paused) await api.resumePipeline();
      else await api.pausePipeline();
      setPaused(!paused);
      setStats(await api.pipelineStats());
    } finally {
      setBusy(false);
    }
  };

  const levelLabel = (lvl: (typeof LEVELS)[number]) => {
    switch (lvl) {
      case 'info':
        return copy.lvlInfo;
      case 'warn':
        return copy.lvlWarn;
      case 'error':
        return copy.lvlError;
      case 'success':
        return copy.lvlSuccess;
      default:
        return copy.lvlAll;
    }
  };

  const wsStatusLabel =
    status === 'open' ? copy.wsOpen : status === 'error' ? copy.wsError : copy.wsClosed;

  return (
    <div>
      <SectionTitle
        eyebrow={copy.eyebrowTerminal}
        title={t('terminal')}
        subtitle={t('terminalSubtitle')}
        help={copy.help.terminalPipeline}
        actions={
          <>
            <button type="button" className="btn" onClick={() => void togglePipeline()} disabled={busy}>
              {paused ? <Play className="h-4 w-4 text-accent" /> : <Pause className="h-4 w-4" />}
              {paused ? t('resume') : t('pause')}
            </button>
            <button
              type="button"
              className="btn h-10 w-10 p-0"
              onClick={() => setEvents([])}
              title={copy.clearLog}
              aria-label={copy.clearLog}
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </>
        }
      />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Badge tone={status === 'open' ? 'mint' : status === 'error' ? 'rose' : 'amber'}>
          {wsStatusLabel}
        </Badge>
        {stats && (
          <>
            <span className="pill">
              {stats.processed_msgs} {t('messages').toLowerCase()}
            </span>
            <span className="pill">
              {stats.qualified_leads} {t('leads').toLowerCase()}
            </span>
            <span className="pill">
              {copy.accountsSummary(stats.active_accounts, stats.flooded_accounts)}
            </span>
          </>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <Select
            compact
            className="w-36"
            value={level}
            onChange={(event) => setLevel(event.target.value as (typeof LEVELS)[number])}
          >
            {LEVELS.map((item) => (
              <option key={item} value={item}>
                {levelLabel(item)}
              </option>
            ))}
          </Select>
          <div className="flex h-8 items-center gap-2.5 rounded-lg border border-line bg-raised px-2.5 text-xs font-medium text-slate-300">
            <Toggle checked={autoScroll} onChange={setAutoScroll} label={t('autoscroll')} />
            <span>{t('autoscroll')}</span>
          </div>
        </div>
      </div>

      <Panel className="overflow-hidden">
        <div className="flex items-center gap-2 border-b border-line bg-bg/50 px-4 py-2.5 text-xs font-medium text-muted">
          <Radio
            className={`h-3.5 w-3.5 ${status === 'open' ? 'animate-pulse text-accent' : 'text-muted'}`}
          />
          <span>{copy.liveStreamTitle}</span>
          <span className="ml-auto tabular-nums">{copy.eventsCount(filtered.length)}</span>
        </div>
        <div className="h-[60vh] overflow-y-auto p-3 font-mono text-xs leading-relaxed">
          {filtered.length === 0 ? (
            <EmptyState text={t('empty')} />
          ) : (
            filtered.map((event) => (
              <div
                key={`${event.id}-${event.timestamp}`}
                className="mb-1 flex gap-2 rounded-md px-2 py-1 hover:bg-raised/60"
              >
                <span className="shrink-0 text-muted">
                  {new Date(event.timestamp).toLocaleTimeString()}
                </span>
                <span
                  className={`shrink-0 font-semibold ${
                    event.level === 'error'
                      ? 'text-rose-300'
                      : event.level === 'warn'
                        ? 'text-amber-300'
                        : event.level === 'success'
                          ? 'text-accent'
                          : 'text-sky'
                  }`}
                >
                  [{event.type}]
                </span>
                <span className="min-w-0 break-words text-ink-text">{event.message}</span>
                {event.data && (
                  <span className="hidden shrink-0 text-muted sm:inline">
                    {JSON.stringify(event.data)}
                  </span>
                )}
              </div>
            ))
          )}
          <div ref={bottom} />
        </div>
      </Panel>
    </div>
  );
}
