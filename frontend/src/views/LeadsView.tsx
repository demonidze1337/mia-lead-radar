import { useEffect, useMemo, useState } from 'react';
import { Columns3, Download, FileJson, List, Search, SlidersHorizontal } from 'lucide-react';
import { api, type CRMStage, type Lead } from '../api/client';
import { Badge, EmptyState, ErrorState, HelpTip, Panel, SectionTitle, Select, Skeletons } from '../components/ui';
import { useI18n } from '../i18n';
import { getUICopy } from '../i18n/copy';
import LeadCard from './LeadCard';

export default function LeadsView() {
  const { t, language } = useI18n();
  const isRu = language === 'ru';
  const copy = useMemo(() => getUICopy(language), [language]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [status, setStatus] = useState('all');
  const [crmFilter, setCrmFilter] = useState('all');
  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('list');
  const [reload, setReload] = useState(0);
  const [offset, setOffset] = useState(0);
  const limit = 40;

  const crmStages: { value: CRMStage; label: string }[] = useMemo(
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

  const categories = useMemo(
    () => [
      { value: 'all', label: `${copy.categoryFilter}: ${t('all')}` },
      { value: 'clear', label: copy.catClear },
      { value: 'potential', label: copy.catPotential },
      { value: 'doubtful', label: copy.catDoubtful },
    ],
    [copy, t],
  );

  const statuses = useMemo(
    () => [
      { value: 'all', label: `${copy.statusFilter}: ${t('all')}` },
      { value: 'new', label: copy.stNew },
      { value: 'in_progress', label: copy.stInProgress },
      { value: 'replied', label: copy.stReplied },
      { value: 'closed', label: copy.stClosed },
      { value: 'false_positive', label: copy.stFalsePositive },
      { value: 'hidden', label: copy.stHidden },
    ],
    [copy, t],
  );

  useEffect(() => {
    const handle = setTimeout(() => setDebouncedQuery(query.trim()), 280);
    return () => clearTimeout(handle);
  }, [query]);

  useEffect(() => {
    setOffset(0);
  }, [debouncedQuery, category, status, crmFilter]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    api
      .listLeads({
        query: debouncedQuery || undefined,
        category: category === 'all' ? undefined : category,
        status: status === 'all' ? undefined : status,
        crm_stage: crmFilter === 'all' ? undefined : crmFilter,
        limit,
        offset,
      })
      .then((result) => {
        if (cancelled) return;
        setLeads((current) => {
          if (offset === 0) return result.leads;
          const seen = new Set(current.map((lead) => lead.id));
          return [...current, ...result.leads.filter((lead) => !seen.has(lead.id))];
        });
        setTotal(result.total);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, category, status, crmFilter, offset, reload]);

  return (
    <div>
      <SectionTitle
        eyebrow={copy.eyebrowLeads}
        title={t('leads')}
        subtitle={t('leadsSubtitle')}
        help={copy.help.leadScore}
        actions={
          <>
            <div className="inline-flex rounded-lg border border-line bg-raised p-0.5">
              <button
                type="button"
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  viewMode === 'list' ? 'bg-accent text-accent-ink' : 'text-muted hover:text-ink-text'
                }`}
                onClick={() => setViewMode('list')}
              >
                <List className="h-3.5 w-3.5" /> {isRu ? 'Список' : 'List'}
              </button>
              <button
                type="button"
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  viewMode === 'kanban' ? 'bg-accent text-accent-ink' : 'text-muted hover:text-ink-text'
                }`}
                onClick={() => setViewMode('kanban')}
              >
                <Columns3 className="h-3.5 w-3.5" /> {isRu ? 'Воронка CRM' : 'CRM Board'}
              </button>
            </div>
            <a className="btn" href={api.exportLeadsURL('csv')} download>
              <Download className="h-4 w-4" /> CSV
            </a>
            <a className="btn" href={api.exportLeadsURL('json')} download>
              <FileJson className="h-4 w-4" /> JSON
            </a>
            <HelpTip text={copy.help.leadExport} />
          </>
        }
      />

      <Panel className="mb-4 p-3.5">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" />
            <input
              className="field pl-9"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('search')}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SlidersHorizontal className="hidden h-4 w-4 text-muted sm:block" />
            <Select
              className="w-44"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              {categories.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
            <Select
              className="w-44"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              {statuses.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
            <Select
              className="w-40"
              value={crmFilter}
              onChange={(event) => setCrmFilter(event.target.value)}
            >
              <option value="all">{isRu ? 'CRM: Все стадии' : 'CRM: All stages'}</option>
              {crmStages.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
            <span className="pill">
              {total} {t('leads').toLowerCase()}
            </span>
          </div>
        </div>
      </Panel>

      {loading && leads.length === 0 ? (
        <Skeletons rows={4} />
      ) : error ? (
        <ErrorState error={error} onRetry={() => setReload((value) => value + 1)} />
      ) : leads.length === 0 ? (
        <Panel>
          <EmptyState text={t('empty')} hint={copy.noLeadsHint} />
        </Panel>
      ) : viewMode === 'kanban' ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          {crmStages.slice(0, 5).map((stage) => {
            const items = leads.filter((l) => (l.crm_stage || 'new') === stage.value);
            return (
              <Panel key={stage.value} className="flex flex-col p-3.5">
                <div className="mb-3 flex items-center justify-between gap-2 border-b border-line pb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-ink-text">
                    {stage.label}
                  </span>
                  <Badge tone={stage.value === 'won' ? 'mint' : 'slate'}>{items.length}</Badge>
                </div>
                <div className="space-y-2.5">
                  {items.length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted">—</p>
                  ) : (
                    items.map((lead) => (
                      <div
                        key={lead.id}
                        className="rounded-lg border border-line bg-raised p-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="truncate font-semibold text-ink-text">
                            {lead.author_name || lead.author_username || 'Lead'}
                          </span>
                          <Badge tone={lead.score >= 85 ? 'mint' : 'cyan'}>{lead.score}</Badge>
                        </div>
                        <p className="mt-1 line-clamp-2 text-muted">{lead.text}</p>
                        {lead.notes && (
                          <p className="mt-1.5 truncate rounded bg-surface px-1.5 py-0.5 text-[11px] text-accent">
                            {lead.notes}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </Panel>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3">
          {leads.map((lead) => (
            <LeadCard
              key={lead.id}
              lead={lead}
              onChanged={() => {
                setOffset(0);
                setReload((value) => value + 1);
              }}
            />
          ))}
          {leads.length < total && (
            <button
              type="button"
              className="btn w-full"
              disabled={loading}
              onClick={() => setOffset((value) => value + limit)}
            >
              {loading ? t('loading') : copy.loadMore(total - leads.length)}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
