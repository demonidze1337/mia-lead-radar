import { useEffect, useMemo, useState } from 'react';
import { Bell, Bot, BrainCircuit, KeyRound, Save, Shield, SlidersHorizontal } from 'lucide-react';
import { api, type LLMConfig, type RuntimeSettings } from '../api/client';
import {
  Badge, CardHeader, FieldLabel, Panel, SectionTitle, Select, SpinnerButton, ToggleRow,
} from '../components/ui';
import { useI18n, LANGUAGES, type Language } from '../i18n';
import { getUICopy } from '../i18n/copy';
import { useApp } from '../appContext';

export default function SettingsView() {
  const { t, language, setLanguage } = useI18n();
  const copy = useMemo(() => getUICopy(language), [language]);
  const { settings, refreshSettings, openSetup } = useApp();
  const [draft, setDraft] = useState<RuntimeSettings>({ ...settings, ui_language: language });
  useEffect(() => {
    setDraft((current) => (current.ui_language === language ? current : { ...current, ui_language: language }));
  }, [language]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [models, setModels] = useState<string[]>([]);

  const updateLLM = (patch: Partial<LLMConfig>) =>
    setDraft({ ...draft, llm: { ...draft.llm, ...patch } });

  const save = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const saved = await api.saveSettings(draft);
      setDraft(saved);
      setLanguage(saved.ui_language as Language);
      await refreshSettings();
      setMessage(t('saved'));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const testLLM = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await api.testLLM(draft.llm);
      setModels(result.models ?? []);
      setMessage(
        result.ok
          ? `${copy.connectedOK} · ${copy.modelsFound((result.models ?? []).length)}`
          : result.error ?? copy.connectionFailed,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const saveBot = async () => {
    setBusy(true);
    setError('');
    try {
      await api.saveBot(draft.owner_bot_token ?? '', draft.owner_telegram_id);
      setMessage(t('saved'));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <SectionTitle
        eyebrow={copy.eyebrowSettings}
        title={t('settings')}
        subtitle={t('settingsSubtitle')}
        actions={
          <>
            <button type="button" className="btn" onClick={openSetup}>
              {t('openSetup')}
            </button>
            <SpinnerButton loading={busy} onClick={() => void save()}>
              <Save className="h-4 w-4" /> {t('save')}
            </SpinnerButton>
          </>
        }
      />

      {(message || error) && (
        <p
          className={`mb-4 rounded-xl border p-3 text-sm ${
            error
              ? 'border-rose-500/30 bg-rose-500/10 text-rose-200'
              : 'border-accent/35 bg-accent/10 text-accent'
          }`}
        >
          {error || message}
        </p>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel className="space-y-4 p-5">
          <CardHeader icon={<SlidersHorizontal className="h-4 w-4 text-sky" />} title={copy.secGeneral} />
          <div>
            <FieldLabel label={t('uiLanguage')} />
            <Select
              className="w-full"
              value={draft.ui_language}
              onChange={(event) => {
                setDraft({ ...draft, ui_language: event.target.value });
                setLanguage(event.target.value as Language);
              }}
            >
              {LANGUAGES.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <NumberField
              label={copy.minLeadScore}
              help={copy.help.minScore}
              value={draft.min_lead_score}
              onChange={(value) => setDraft({ ...draft, min_lead_score: value })}
            />
            <NumberField
              label={t('noiseThreshold')}
              help={copy.help.noiseThreshold}
              value={draft.noise_trash_threshold_pct}
              step={1}
              onChange={(value) => setDraft({ ...draft, noise_trash_threshold_pct: value })}
            />
          </div>

          <div className="space-y-2.5">
            <ToggleRow
              label={t('sound')}
              checked={draft.sound_enabled}
              onChange={(value) => setDraft({ ...draft, sound_enabled: value })}
            />
            <ToggleRow
              label={t('haptics')}
              checked={draft.haptic_enabled}
              onChange={(value) => setDraft({ ...draft, haptic_enabled: value })}
            />
            <ToggleRow
              label={t('noiseGuard')}
              help={copy.help.noiseGuard}
              checked={draft.noise_guard_enabled}
              onChange={(value) => setDraft({ ...draft, noise_guard_enabled: value })}
            />
            <ToggleRow
              label={copy.autoReadLabel}
              help={copy.help.autoRead}
              checked={draft.auto_read_enabled}
              onChange={(value) => setDraft({ ...draft, auto_read_enabled: value })}
            />
            <ToggleRow
              label={copy.autoJoinLabel}
              help={copy.help.autoJoin}
              checked={draft.auto_join_enabled}
              onChange={(value) => setDraft({ ...draft, auto_join_enabled: value })}
            />
          </div>

          <div>
            <FieldLabel label={t('webhookUrl')} help={copy.help.webhook} />
            <input
              className="field"
              value={draft.webhook_url ?? ''}
              onChange={(event) => setDraft({ ...draft, webhook_url: event.target.value })}
              placeholder="https://example.com/webhook"
            />
          </div>
        </Panel>

        <Panel className="space-y-4 p-5">
          <CardHeader icon={<BrainCircuit className="h-4 w-4 text-accent" />} title={copy.secLLM} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel label={copy.providerLabel} />
              <Select
                className="w-full"
                value={draft.llm.provider}
                onChange={(event) => updateLLM({ provider: event.target.value })}
              >
                {['ollama', 'openrouter', 'openai', 'gemini', 'custom'].map((provider) => (
                  <option key={provider} value={provider}>
                    {provider}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel label={copy.presetIdLabel} />
              <input
                className="field"
                value={draft.llm.preset_id}
                onChange={(event) => updateLLM({ preset_id: event.target.value })}
              />
            </div>
          </div>

          <div>
            <FieldLabel label={copy.baseURL} />
            <input
              className="field"
              value={draft.llm.base_url}
              onChange={(event) => updateLLM({ base_url: event.target.value })}
            />
          </div>

          <div>
            <FieldLabel label={t('apiKey')} help={copy.help.llmApiKey} />
            <input
              className="field"
              type="password"
              value={draft.llm.api_key ?? ''}
              onChange={(event) => updateLLM({ api_key: event.target.value })}
              placeholder={copy.apiKeyOptional}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel label={t('fastModel')} help={copy.help.llmFastSmart} />
              <input
                className="field"
                value={draft.llm.fast_model}
                onChange={(event) => updateLLM({ fast_model: event.target.value })}
              />
            </div>
            <div>
              <FieldLabel label={t('smartModel')} />
              <input
                className="field"
                value={draft.llm.smart_model}
                onChange={(event) => updateLLM({ smart_model: event.target.value })}
              />
            </div>
            <div>
              <FieldLabel label={t('visionModel')} />
              <input
                className="field"
                value={draft.llm.vision_model ?? ''}
                onChange={(event) => updateLLM({ vision_model: event.target.value })}
              />
            </div>
            <NumberField
              label={copy.timeoutSecLabel}
              value={draft.llm.request_timeout_sec}
              onChange={(value) => updateLLM({ request_timeout_sec: value })}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button type="button" className="btn" onClick={() => void testLLM()} disabled={busy}>
              <KeyRound className="h-4 w-4 text-accent" /> {t('testConnection')}
            </button>
            {models.length > 0 && (
              <span className="text-xs text-muted">
                {models.slice(0, 4).join(', ')}
                {models.length > 4 ? '…' : ''}
              </span>
            )}
          </div>
        </Panel>

        <Panel className="space-y-4 p-5">
          <CardHeader
            icon={<Bot className="h-4 w-4 text-violet-300" />}
            title={t('ownerBot')}
            help={copy.help.ownerBot}
          />
          <div>
            <FieldLabel label={copy.botTokenLabel} />
            <input
              className="field"
              type="password"
              value={draft.owner_bot_token ?? ''}
              onChange={(event) => setDraft({ ...draft, owner_bot_token: event.target.value })}
              placeholder="***"
            />
          </div>
          <NumberField
            label={copy.ownerIdLabel}
            value={draft.owner_telegram_id}
            onChange={(value) => setDraft({ ...draft, owner_telegram_id: value })}
          />
          <button type="button" className="btn" onClick={() => void saveBot()} disabled={busy}>
            <Bell className="h-4 w-4 text-accent" /> {t('save')}
          </button>
        </Panel>

        <Panel className="space-y-3 p-5">
          <CardHeader icon={<Shield className="h-4 w-4 text-amber-300" />} title={copy.secGuardrails} />
          <ToggleRow
            label={t('allowHr')}
            help={copy.help.radarHR}
            checked={draft.allow_hr_vacancies}
            onChange={(value) => setDraft({ ...draft, allow_hr_vacancies: value })}
          />
          <ToggleRow
            label={t('allowPartnerships')}
            help={copy.help.radarPartnerships}
            checked={draft.allow_partnerships}
            onChange={(value) => setDraft({ ...draft, allow_partnerships: value })}
          />
          <div className="flex flex-wrap gap-1.5 pt-1">
            {(draft.target_languages ?? []).map((code) => (
              <Badge key={code} tone="cyan">
                {code.toUpperCase()}
              </Badge>
            ))}
          </div>
          <p className="text-xs text-muted">
            {t('language')}: {language.toUpperCase()} ·{' '}
            {draft.setup_completed ? copy.setupDone : copy.setupPending}
          </p>
        </Panel>
      </div>
    </div>
  );
}

function NumberField({
  label,
  help,
  value,
  onChange,
  step = 1,
}: {
  label: string;
  help?: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
}) {
  return (
    <div>
      <FieldLabel label={label} help={help} />
      <input
        className="field"
        type="number"
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}
