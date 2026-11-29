import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Beaker, BrainCircuit, Download, History, LayoutTemplate, Plus, Save, Sparkles, Swords, Target, Trash2, Upload, Wand2,
} from 'lucide-react';
import {
  api, type EvalResult, type RadarMode, type RadarProfile, type RadarTag, type RadarTemplate, type RadarVersion, type ReplayResult, type SimulateResult,
} from '../api/client';
import {
  Badge, CardHeader, EmptyState, ErrorState, FieldLabel, HelpTip, Loading, Modal, Panel, SectionTitle,
  Select, SpinnerButton, Toggle, ToggleRow,
} from '../components/ui';
import { useI18n, LANGUAGES } from '../i18n';
import { getUICopy } from '../i18n/copy';
import { useApp } from '../appContext';

const EMPTY_RADAR: Partial<RadarProfile> = {
  name: '',
  description: '',
  target_languages: ['ru', 'en'],
  tags: [],
  stop_phrases: [],
  learned_stop_words: [],
  allow_hr_vacancies: false,
  allow_partnerships: false,
  quality_score: 0,
  quality_notes: '',
  is_active: true,
};

export default function RadarView() {
  const { t, language } = useI18n();
  const isRu = language === 'ru';
  const copy = useMemo(() => getUICopy(language), [language]);
  const { settings, refreshSetup } = useApp();
  const [radars, setRadars] = useState<RadarProfile[]>([]);
  const [draft, setDraft] = useState<Partial<RadarProfile>>(EMPTY_RADAR);
  const [versions, setVersions] = useState<RadarVersion[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [simTab, setSimTab] = useState<'single' | 'replay'>('single');
  const [simMessage, setSimMessage] = useState('');
  const [useLLM, setUseLLM] = useState(true);
  const [simResult, setSimResult] = useState<SimulateResult | null>(null);
  const [replayResult, setReplayResult] = useState<ReplayResult | null>(null);
  const [simBusy, setSimBusy] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [templates, setTemplates] = useState<RadarTemplate[]>([]);
  const importInputRef = useRef<HTMLInputElement>(null);
  const [newTag, setNewTag] = useState('');
  const [newTagKind, setNewTagKind] = useState<'root' | 'live'>('root');
  const [stopText, setStopText] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const list = await api.listRadars();
      setRadars(list);
      const chosen = list.find((radar) => radar.is_active) ?? list[0];
      if (chosen) {
        setDraft(chosen);
        setStopText(chosen.stop_phrases.join('\n'));
        void loadVersions(chosen.id);
      } else {
        setDraft({ ...EMPTY_RADAR, name: copy.radarNamePlaceholder.replace(/^[^:]+:\s*/, '') });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const loadVersions = async (id: number) => {
    try {
      setVersions(await api.radarVersions(id));
    } catch {
      setVersions([]);
    }
  };

  useEffect(() => {
    void load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const tags = useMemo(() => draft.tags ?? [], [draft.tags]);
  const selectedLanguages = draft.target_languages ?? [];

  const toggleLanguage = (code: string) => {
    setDraft((current) => {
      const list = current.target_languages ?? [];
      return {
        ...current,
        target_languages: list.includes(code)
          ? list.filter((item) => item !== code)
          : [...list, code],
      };
    });
  };

  const updateTag = (index: number, patch: Partial<RadarTag>) => {
    setDraft((current) => ({
      ...current,
      tags: (current.tags ?? []).map((tag, i) => (i === index ? { ...tag, ...patch } : tag)),
    }));
  };

  const addTag = () => {
    const phrase = newTag.trim();
    if (!phrase) return;
    setDraft((current) => ({
      ...current,
      tags: [...(current.tags ?? []), { phrase, kind: newTagKind, weight: 1, enabled: true }],
    }));
    setNewTag('');
  };

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const payload: Partial<RadarProfile> = {
        ...draft,
        name: (draft.name ?? '').trim() || t('radar'),
        stop_phrases: stopText
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
      };
      const saved = draft.id
        ? await api.updateRadar(payload as RadarProfile)
        : await api.createRadar(payload);
      setDraft(saved);
      setStopText(saved.stop_phrases.join('\n'));
      await load();
      await refreshSetup();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const suggest = async () => {
    if (!draft.description?.trim()) {
      setError(copy.simAddDescFirst);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await api.suggestRadar(
        draft.description,
        selectedLanguages.length ? selectedLanguages : settings.target_languages,
        language,
      );
      const suggested: RadarTag[] = result.tags.map((tag) => ({
        phrase: tag.phrase,
        kind: tag.kind === 'live' ? 'live' : 'root',
        weight: tag.weight || 1,
        enabled: true,
      }));
      setDraft((current) => ({
        ...current,
        tags: [...(current.tags ?? []), ...suggested],
        stop_phrases: [...new Set([...(current.stop_phrases ?? []), ...result.stop_phrases])],
        quality_score: result.quality_score,
        quality_notes: result.quality_notes,
      }));
      setStopText((current) =>
        [...new Set([...current.split('\n').filter(Boolean), ...result.stop_phrases])].join('\n'),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const simulate = async () => {
    if (!simMessage.trim()) return;
    if (!draft.id) {
      setError(copy.simSaveFirst);
      return;
    }
    setSimBusy(true);
    setError('');
    try {
      setSimResult(
        await api.simulate({
          radar_id: draft.id,
          message: simMessage,
          use_llm: useLLM,
          author_id: 1,
          author_name: 'Simulator',
          chat_id: 1,
          msg_id: 1,
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSimBusy(false);
    }
  };

  const openTemplates = async () => {
    setTemplatesOpen(true);
    if (templates.length === 0) {
      try {
        setTemplates(await api.listRadarTemplates());
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    }
  };

  const applyTemplate = (tpl: RadarTemplate) => {
    setDraft((current) => ({
      ...current,
      name: isRu ? tpl.name_ru : tpl.name,
      mode: tpl.mode,
      description: isRu ? tpl.description_ru : tpl.description,
      case_studies: isRu ? tpl.case_studies_ru : tpl.case_studies,
      target_languages: tpl.target_languages,
      tags: tpl.tags,
      stop_phrases: tpl.stop_phrases,
    }));
    setStopText(tpl.stop_phrases.join('\n'));
    setTemplatesOpen(false);
    setNotice(isRu ? `Шаблон «${tpl.name_ru}» загружен — нажмите «Сохранить».` : `Template "${tpl.name}" loaded — click Save.`);
  };

  const runReplay = async () => {
    if (!draft.id) {
      setError(copy.simSaveFirst);
      return;
    }
    setSimBusy(true);
    setError('');
    try {
      setReplayResult(await api.replayRadar(draft.id, 100));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSimBusy(false);
    }
  };

  const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      await api.importRadar(parsed);
      setNotice(isRu ? 'Радар успешно импортирован из JSON!' : 'Radar imported from JSON!');
      await load();
      await refreshSetup();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  const versionSourceLabel = (src: string) => {
    switch (src) {
      case 'ai_audit':
        return copy.versionSourceAudit;
      case 'wizard':
        return copy.versionSourceWizard;
      case 'auto_learn':
        return copy.versionSourceAuto;
      default:
        return copy.versionSourceManual;
    }
  };

  if (loading) return <Loading />;
  if (error && radars.length === 0) return <ErrorState error={error} onRetry={() => void load()} />;

  return (
    <div>
      <SectionTitle
        eyebrow={copy.eyebrowRadar}
        title={t('radar')}
        subtitle={t('radarSubtitle')}
        actions={
          <>
            <button type="button" className="btn" onClick={() => void openTemplates()} disabled={busy}>
              <LayoutTemplate className="h-4 w-4 text-accent" /> {isRu ? 'Шаблоны ниш' : 'Templates'}
            </button>
            {draft.id && (
              <a className="btn" href={api.exportRadarURL(draft.id)} download>
                <Download className="h-4 w-4" /> {isRu ? 'Экспорт' : 'Export'}
              </a>
            )}
            <button type="button" className="btn" onClick={() => importInputRef.current?.click()} disabled={busy}>
              <Upload className="h-4 w-4" /> {isRu ? 'Импорт' : 'Import'}
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => void handleImportFile(e)}
            />
            <button type="button" className="btn" onClick={() => void suggest()} disabled={busy}>
              <Sparkles className="h-4 w-4 text-accent" /> {t('suggest')}
            </button>
            <SpinnerButton loading={busy} onClick={() => void save()}>
              <Save className="h-4 w-4" /> {t('save')}
            </SpinnerButton>
          </>
        }
      />

      {error && (
        <p className="mb-4 rounded-xl border border-live/40 bg-live/10 px-4 py-3 text-sm text-live">
          {error}
        </p>
      )}
      {notice && (
        <p className="mb-4 rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-sm text-success">
          {notice}
        </p>
      )}

      <div className="grid gap-5 xl:grid-cols-[1.35fr_0.85fr]">
        <Panel className="space-y-5 p-5">
          {/* Row 1: Name + Score + Active cleanly aligned */}
          <div className="grid gap-4 md:grid-cols-[1fr_auto_auto] md:items-end">
            <div className="min-w-0">
              <FieldLabel label={copy.radarNameLabel} />
              <input
                className="field"
                value={draft.name ?? ''}
                placeholder={copy.radarNamePlaceholder}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              />
            </div>

            <div>
              <FieldLabel label={t('score')} help={copy.help.radarScore} />
              <div className="flex h-10 items-center rounded-lg border border-line bg-raised px-3">
                <Badge tone={(draft.quality_score ?? 0) >= 70 ? 'mint' : 'amber'}>
                  {draft.quality_score ?? 0} / 100
                </Badge>
              </div>
            </div>

            <div>
              <FieldLabel label={copy.radarActiveLabel} help={copy.help.radarActive} />
              <div className="flex h-10 items-center gap-2.5 rounded-lg border border-line bg-raised px-3">
                <Toggle
                  checked={Boolean(draft.is_active)}
                  onChange={(value) => setDraft({ ...draft, is_active: value })}
                  label={copy.radarActiveLabel}
                />
                <span className="text-xs font-medium text-ink-text">
                  {draft.is_active ? copy.accActive : copy.accDisabled}
                </span>
              </div>
            </div>
          </div>

          {/* Radar Mode: Buyer Intent vs Competitor Watch */}
          <div>
            <FieldLabel
              label={isRu ? 'Режим радара' : 'Radar Mode'}
              help={
                isRu
                  ? '«Прямой спрос» ловит запросы вида «ищу подрядчика». «Боль от конкурентов» перехватывает жалобы на конкурентов и поиски альтернатив.'
                  : 'Buyer Intent catches direct requests. Competitor Watch captures complaints and alternative requests.'
              }
            />
            <div className="grid gap-2 sm:grid-cols-2">
              {([
                {
                  key: 'buyer_intent' as RadarMode,
                  icon: Target,
                  title: isRu ? 'Прямой спрос' : 'Buyer Intent',
                  desc: isRu ? '«Ищу разработчика / дизайнера / подрядчика»' : '"Looking for a developer / agency / tool"',
                },
                {
                  key: 'competitor_watch' as RadarMode,
                  icon: Swords,
                  title: isRu ? 'Боль от конкурентов' : 'Competitor Watch',
                  desc: isRu ? '«Устал от [Сервис], подскажите аналог»' : '"Frustrated with [Competitor], need alternative"',
                },
              ]).map((item) => {
                const Icon = item.icon;
                const active = (draft.mode || 'buyer_intent') === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setDraft({ ...draft, mode: item.key })}
                    className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                      active
                        ? 'border-accent bg-accent/10 text-ink-text'
                        : 'border-line bg-raised text-muted hover:border-line-strong hover:text-ink-text'
                    }`}
                  >
                    <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${active ? 'text-accent' : 'text-muted'}`} />
                    <div className="min-w-0">
                      <p className="text-xs font-bold">{item.title}</p>
                      <p className="mt-0.5 text-[11px] text-muted">{item.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Business offer */}
          <div>
            <FieldLabel label={copy.offerLabel} help={copy.help.radarOffer} />
            <textarea
              className="field min-h-28 resize-y"
              value={draft.description ?? ''}
              onChange={(event) => setDraft({ ...draft, description: event.target.value })}
              placeholder={copy.offerPlaceholder}
            />
          </div>

          {/* Case studies for Icebreaker v2 */}
          <div>
            <FieldLabel
              label={isRu ? 'Мои кейсы и цифры (для Icebreaker v2)' : 'My Case Studies & Proof Points (Icebreaker v2)'}
              help={
                isRu
                  ? '2–3 коротких факта с цифрами. ИИ будет мягко вплетать релевантный кейс в первое сообщение клиенту, чтобы повысить отклик.'
                  : '2–3 concise proof points with numbers. AI weaves a relevant case study into personalized outreach drafts.'
              }
            />
            <textarea
              className="field min-h-20 resize-y"
              value={draft.case_studies ?? ''}
              onChange={(event) => setDraft({ ...draft, case_studies: event.target.value })}
              placeholder={
                isRu
                  ? 'Например: Запустили 12 SaaS MVP за 3 недели; снизили цену лида на 42% через Telegram Ads.'
                  : 'e.g. Launched 12 SaaS MVPs in 3 weeks; cut B2B CPL by 42%.'
              }
            />
          </div>

          {/* Languages */}
          <div>
            <FieldLabel label={copy.targetLanguagesLabel} help={copy.help.radarLangs} />
            <div className="flex flex-wrap gap-1.5">
              {LANGUAGES.map((item) => {
                const selected = selectedLanguages.includes(item.code);
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => toggleLanguage(item.code)}
                    className={`h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors duration-150 ${
                      selected
                        ? 'border-accent/60 bg-accent/15 text-accent'
                        : 'border-line bg-raised text-muted hover:border-line-strong hover:text-ink-text'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tags */}
          <div>
            <FieldLabel
              label={`${t('tags')} (${tags.length})`}
              help={copy.help.radarTags}
              hint={copy.tagsHint7030}
            />
            {tags.length > 0 && (
              <div className="mb-3 space-y-2">
                {tags.map((tag, index) => (
                  <div
                    key={`${tag.phrase}-${index}`}
                    className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-raised/65 p-2 sm:flex-nowrap"
                  >
                    <input
                      className="h-8 min-w-[140px] flex-1 rounded-md border border-transparent bg-transparent px-2 text-sm text-ink-text outline-none focus:border-accent/50 focus:bg-bg/60"
                      value={tag.phrase}
                      onChange={(event) => updateTag(index, { phrase: event.target.value })}
                    />
                    <Select
                      compact
                      className="w-32 shrink-0"
                      value={tag.kind}
                      onChange={(event) =>
                        updateTag(index, { kind: event.target.value as 'root' | 'live' })
                      }
                    >
                      <option value="root">{copy.tagRootLabel}</option>
                      <option value="live">{copy.tagLiveLabel}</option>
                    </Select>
                    <input
                      className="h-8 w-16 shrink-0 rounded-lg border border-line bg-bg/70 px-2 text-center text-xs text-ink-text outline-none focus:border-accent"
                      type="number"
                      min="0.5"
                      max="2"
                      step="0.1"
                      title={t('weight')}
                      value={tag.weight}
                      onChange={(event) => updateTag(index, { weight: Number(event.target.value) })}
                    />
                    <Toggle
                      checked={tag.enabled}
                      onChange={(value) => updateTag(index, { enabled: value })}
                      label={tag.phrase}
                    />
                    <button
                      type="button"
                      className="btn-sm h-8 w-8 p-0 text-muted hover:text-rose-300"
                      aria-label={t('delete')}
                      onClick={() =>
                        setDraft({ ...draft, tags: tags.filter((_, i) => i !== index) })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                className="field flex-1"
                value={newTag}
                onChange={(event) => setNewTag(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    addTag();
                  }
                }}
                placeholder={copy.tagPlaceholder}
              />
              <div className="flex gap-2">
                <Select
                  className="flex-1 sm:w-36"
                  value={newTagKind}
                  onChange={(event) => setNewTagKind(event.target.value as 'root' | 'live')}
                >
                  <option value="root">{copy.tagRootLabel}</option>
                  <option value="live">{copy.tagLiveLabel}</option>
                </Select>
                <button type="button" className="btn px-3" onClick={addTag} aria-label={t('tags')}>
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Stop phrases + Learned stop words */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel label={t('stopPhrases')} help={copy.help.radarStopPhrases} />
              <textarea
                className="field min-h-28 resize-y"
                value={stopText}
                onChange={(event) => setStopText(event.target.value)}
                placeholder={copy.stopPlaceholder}
              />
            </div>
            <div>
              <FieldLabel label={t('learnedStopWords')} help={copy.help.radarLearnedStops} />
              <div className="flex min-h-28 flex-wrap content-start gap-1.5 rounded-lg border border-line bg-raised/60 p-3">
                {(draft.learned_stop_words ?? []).length === 0 ? (
                  <span className="text-xs leading-relaxed text-muted">{copy.learnedEmptyHint}</span>
                ) : (
                  (draft.learned_stop_words ?? []).map((word) => (
                    <Badge key={word} tone="violet">
                      {word}
                    </Badge>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* HR / Partnerships toggles */}
          <div className="grid gap-3 sm:grid-cols-2">
            <ToggleRow
              label={t('allowHr')}
              help={copy.help.radarHR}
              checked={Boolean(draft.allow_hr_vacancies)}
              onChange={(value) => setDraft({ ...draft, allow_hr_vacancies: value })}
            />
            <ToggleRow
              label={t('allowPartnerships')}
              help={copy.help.radarPartnerships}
              checked={Boolean(draft.allow_partnerships)}
              onChange={(value) => setDraft({ ...draft, allow_partnerships: value })}
            />
          </div>
        </Panel>

        <div className="space-y-5">
          {/* Sandbox Dry-Run Simulator + Replay Mode */}
          <Panel className="p-5">
            <CardHeader
              icon={<Beaker className="h-4 w-4 text-sky" />}
              title={copy.simTitle}
              help={copy.help.simulator}
              action={
                <div className="inline-flex rounded-lg border border-line bg-raised p-0.5">
                  <button
                    type="button"
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                      simTab === 'single' ? 'bg-accent text-accent-ink' : 'text-muted hover:text-ink-text'
                    }`}
                    onClick={() => setSimTab('single')}
                  >
                    {isRu ? 'Фраза' : 'Single'}
                  </button>
                  <button
                    type="button"
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                      simTab === 'replay' ? 'bg-accent text-accent-ink' : 'text-muted hover:text-ink-text'
                    }`}
                    onClick={() => setSimTab('replay')}
                  >
                    {isRu ? 'Replay (100)' : 'Replay (100)'}
                  </button>
                </div>
              }
            />
            {simTab === 'single' ? (
              <>
                <textarea
                  className="field min-h-28 resize-y"
                  value={simMessage}
                  onChange={(event) => setSimMessage(event.target.value)}
                  placeholder={copy.simPlaceholder}
                />
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs font-medium text-ink-text/80">
                    <Toggle checked={useLLM} onChange={setUseLLM} label={copy.simUseLLM} />
                    <span>{copy.simUseLLM}</span>
                    <HelpTip text={copy.help.simulatorLLM} />
                  </div>
                  <SpinnerButton loading={simBusy} onClick={() => void simulate()} className="btn-primary">
                    <BrainCircuit className="h-4 w-4" /> {t('runTest')}
                  </SpinnerButton>
                </div>
                {simResult && <SimulationResult result={simResult} />}
              </>
            ) : (
              <div className="space-y-3">
                <p className="text-xs leading-relaxed text-muted">
                  {isRu
                    ? 'Прогоните текущий конфиг Радара по последним 100 реальным сообщениям из ваших чатов: сразу увидите, что бы он поймал и сколько токенов ИИ сэкономил.'
                    : 'Run your current Radar config against the last 100 real messages from your chats to see matches and estimated LLM tokens saved.'}
                </p>
                <SpinnerButton loading={simBusy} onClick={() => void runReplay()} className="btn-primary w-full">
                  <History className="h-4 w-4" /> {isRu ? 'Прогнать по истории чатов' : 'Run Replay on Real Messages'}
                </SpinnerButton>
                {replayResult && (
                  <div className="space-y-2.5 rounded-xl border border-line bg-bg/70 p-3.5 text-xs">
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg border border-line bg-raised p-2">
                        <p className="text-[11px] text-muted">{isRu ? 'Всего' : 'Total'}</p>
                        <p className="mono text-base font-bold text-ink-text">{replayResult.total_messages}</p>
                      </div>
                      <div className="rounded-lg border border-line bg-raised p-2">
                        <p className="text-[11px] text-muted">{isRu ? 'Прошло' : 'Passed'}</p>
                        <p className="mono text-base font-bold text-accent">{replayResult.passed_count}</p>
                      </div>
                      <div className="rounded-lg border border-line bg-raised p-2">
                        <p className="text-[11px] text-muted">{isRu ? 'Сэкономлено' : 'Tokens saved'}</p>
                        <p className="mono text-base font-bold text-success">~{replayResult.est_tokens_saved}</p>
                      </div>
                    </div>
                    {replayResult.matches.length === 0 ? (
                      <p className="text-center text-muted">
                        {replayResult.total_messages === 0
                          ? isRu
                            ? 'История сообщений пока пуста — подключите Telegram-аккаунт и чаты.'
                            : 'No recent messages captured yet — connect a Telegram account and chats.'
                          : isRu
                            ? 'Ни одно сообщение не прошло фильтр Tier-0.'
                            : 'No messages passed Tier-0.'}
                      </p>
                    ) : (
                      <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                        {replayResult.matches.slice(0, 15).map((m, idx) => (
                          <div key={idx} className="rounded-lg border border-line bg-raised p-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate font-semibold text-ink-text">{m.chat_title || 'Chat'}</span>
                              <Badge tone="mint">{m.tier0_score.toFixed(1)}</Badge>
                            </div>
                            <p className="mt-1 line-clamp-2 text-muted">{m.text}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </Panel>

          {/* Version History */}
          <Panel className="p-5">
            <CardHeader
              icon={<Wand2 className="h-4 w-4 text-violet-300" />}
              title={t('versions')}
              help={copy.help.versions}
            />
            {versions.length === 0 ? (
              <EmptyState text={t('noData')} />
            ) : (
              <div className="space-y-2">
                {versions.map((version) => (
                  <div
                    key={version.id}
                    className="rounded-xl border border-line bg-raised/60 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone="cyan">v{version.version}</Badge>
                      <span className="text-muted">{versionSourceLabel(version.change_source)}</span>
                    </div>
                    <p className="mt-1.5 leading-relaxed text-slate-300">
                      {version.audit_summary || version.description || t('noData')}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>

      {/* Radar Templates Modal */}
      <Modal
        open={templatesOpen}
        onClose={() => setTemplatesOpen(false)}
        title={isRu ? 'Готовые шаблоны ниш (запуск за 30 сек)' : 'Ready-Made Niche Templates'}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {templates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => applyTemplate(tpl)}
              className="flex flex-col rounded-xl border border-line bg-raised p-4 text-left transition-colors hover:border-accent"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-ink-text">
                  {isRu ? tpl.name_ru : tpl.name}
                </span>
                <Badge tone={tpl.mode === 'competitor_watch' ? 'amber' : 'mint'}>
                  {tpl.mode === 'competitor_watch'
                    ? isRu
                      ? 'Конкуренты'
                      : 'Competitors'
                    : `${tpl.tags.length} ${isRu ? 'фраз' : 'tags'}`}
                </Badge>
              </div>
              <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted">
                {isRu ? tpl.description_ru : tpl.description}
              </p>
            </button>
          ))}
        </div>
      </Modal>
    </div>
  );
}

function SimulationResult({ result }: { result: SimulateResult }) {
  const { t, language } = useI18n();
  const copy = useMemo(() => getUICopy(language), [language]);
  const evaluation: EvalResult = result.eval;
  return (
    <div className="mt-4 rounded-xl border border-line bg-bg/70 p-3.5 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={evaluation.passed ? 'mint' : 'rose'}>
          {evaluation.passed ? t('passed') : t('rejected')}
        </Badge>
        {!evaluation.passed && <span className="text-rose-300">{evaluation.reject_reason}</span>}
        <span className="text-muted">
          {evaluation.detected_lang.toUpperCase()} · {(evaluation.latency_micros / 1000).toFixed(2)} ms
        </span>
        <span className="ml-auto font-semibold text-ink-text">
          {copy.simScoreLabel}: {evaluation.score.toFixed(1)}
        </span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
        <div className="rounded-lg border border-line bg-raised/60 px-2.5 py-1.5">
          <span className="text-muted">{copy.simBM25}:</span>{' '}
          <b className="text-ink-text">{evaluation.breakdown.bm25_score.toFixed(1)}</b>
        </div>
        <div className="rounded-lg border border-line bg-raised/60 px-2.5 py-1.5">
          <span className="text-muted">{copy.simIntent}:</span>{' '}
          <b className="text-accent">{evaluation.breakdown.intent_score.toFixed(1)}</b>
        </div>
        <div className="rounded-lg border border-line bg-raised/60 px-2.5 py-1.5">
          <span className="text-muted">{copy.simDIY}:</span>{' '}
          <b className="text-sky">{evaluation.breakdown.diy_fatigue_score.toFixed(1)}</b>
        </div>
        <div className="rounded-lg border border-line bg-raised/60 px-2.5 py-1.5">
          <span className="text-muted">{copy.simSeller}:</span>{' '}
          <b className="text-rose-300">{evaluation.breakdown.seller_penalty.toFixed(1)}</b>
        </div>
      </div>
      {evaluation.matched_tags?.length ? (
        <p className="mt-2.5 text-[11px] text-muted">
          {copy.simMatchedLabel}: <span className="text-slate-200">{evaluation.matched_tags.join(', ')}</span>
        </p>
      ) : null}
      {result.qualify && (
        <div className="mt-2.5 border-t border-line pt-2.5 text-slate-200">
          <span className="font-semibold text-accent">{copy.simLLMVerdict}:</span>{' '}
          {result.qualify.score}/100 · {result.qualify.category} — {result.qualify.reason}
        </div>
      )}
      {result.llm_error && <p className="mt-2 text-amber-200">{result.llm_error}</p>}
    </div>
  );
}
