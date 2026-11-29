import { useEffect, useMemo, useState } from 'react';
import { Download, FileJson, Search, SlidersHorizontal } from 'lucide-react';
import { api, type Lead } from '../api/client';
import { EmptyState, ErrorState, HelpTip, Panel, SectionTitle, Select, Skeletons } from '../components/ui';
import { useI18n } from '../i18n';
import { getUICopy } from '../i18n/copy';
import LeadCard from './LeadCard';

export default function LeadsView() {
  const { t, language } = useI18n();
  const copy = useMemo(() => getUICopy(language), [language]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [status, setStatus] = useState('all');
  const [reload, setReload] = useState(0);
  const [offset, setOffset] = useState(0);
  const limit = 25;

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
  }, [debouncedQuery, category, status]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    api
      .listLeads({
        query: debouncedQuery || undefined,
        category: category === 'all' ? undefined : category,
        status: status === 'all' ? undefined : status,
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
  }, [debouncedQuery, category, status, offset, reload]);

  return (
    <div>
      <SectionTitle
        eyebrow={copy.eyebrowLeads}
        title={t('leads')}
        subtitle={t('leadsSubtitle')}
        help={copy.help.leadScore}
        actions={
          <>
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
