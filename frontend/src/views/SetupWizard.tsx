import { useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Bot, Check, Cpu, MemoryStick, Phone, Radar, RefreshCw, Smartphone, Sparkles, X,
} from 'lucide-react';
import {
  api, type AuthSessionState, type HardwarePreset, type LLMConfig, type SetupStatus,
} from '../api/client';
import { Badge, FieldLabel, HelpTip, Panel, SpinnerButton, ToggleRow } from '../components/ui';
import { useI18n } from '../i18n';
import { getUICopy, localizePreset } from '../i18n/copy';

interface Props {
  initial: SetupStatus;
  onClose: () => void;
  onComplete: () => Promise<void>;
}

export default function SetupWizard({ initial, onClose, onComplete }: Props) {
  const { t, language } = useI18n();
  const copy = useMemo(() => getUICopy(language), [language]);
  const [step, setStep] = useState(0);
  const [preset, setPreset] = useState<HardwarePreset | null>(null);
  const [config, setConfig] = useState<LLMConfig>(initial.settings.llm);
  const [testResult, setTestResult] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [telState, setTelState] = useState<AuthSessionState | null>(null);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [loginMode, setLoginMode] = useState<'qr' | 'phone'>('qr');
  const [botToken, setBotToken] = useState('');
  const [ownerID, setOwnerID] = useState(String(initial.settings.owner_telegram_id || ''));
  const [autoRead, setAutoRead] = useState(initial.settings.auto_read_enabled);

  const presets = useMemo(() => initial.presets, [initial.presets]);
  const recommended = presets.find((item) => item.recommended) ?? presets[0];

  useEffect(() => {
    if (!preset && recommended) {
      setPreset(recommended);
      setConfig({
        provider: recommended.provider,
        base_url: recommended.base_url,
        api_key: initial.settings.llm.api_key ?? '',
        preset_id: recommended.id,
        fast_model: recommended.fast_model,
        smart_model: recommended.smart_model,
        vision_model: recommended.vision_model,
        request_timeout_sec: initial.settings.llm.request_timeout_sec || 45,
        max_retries: initial.settings.llm.max_retries || 2,
      });
    }
  }, [preset, recommended, initial.settings.llm]);

  useEffect(() => {
    if (!telState || !['qr_pending', 'phone_code', 'password_2fa'].includes(telState.step)) return;
    const timer = setInterval(async () => {
      try {
        setTelState(await api.telegramStatus());
      } catch {
        // Keep polling quietly.
      }
    }, 1800);
    return () => clearInterval(timer);
  }, [telState]);

  const tierLabel = (tier: string) => {
    switch (tier) {
      case 'weak':
        return copy.tierWeak;
      case 'balanced':
        return copy.tierBalanced;
      case 'workstation':
        return copy.tierWorkstation;
      default:
        return copy.tierBYOK;
    }
  };

  const authStepLabel = (authStep: string) => {
    switch (authStep) {
      case 'qr_pending':
        return copy.authQRPending;
      case 'phone_code':
        return copy.authPhoneCode;
      case 'password_2fa':
        return copy.auth2FA;
      case 'authorized':
        return copy.authAuthorized;
      case 'failed':
        return copy.authFailed;
      default:
        return copy.authIdle;
    }
  };

  const choosePreset = (item: HardwarePreset) => {
    setPreset(item);
    setConfig({
      provider: item.provider,
      base_url: item.base_url,
      api_key: config.api_key ?? '',
      preset_id: item.id,
      fast_model: item.fast_model,
      smart_model: item.smart_model,
      vision_model: item.vision_model,
      request_timeout_sec: config.request_timeout_sec || 45,
      max_retries: config.max_retries || 2,
    });
  };

  const testLLM = async () => {
    setBusy(true);
    setTestResult('');
    setError('');
    try {
      const result = await api.testLLM(config);
      setTestResult(
        result.ok
          ? `${copy.connectedOK}${result.models?.length ? ` · ${result.models.slice(0, 5).join(', ')}` : ''}`
          : result.error ?? copy.connectionFailed,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const saveLLM = async () => {
    setBusy(true);
    setError('');
    try {
      await api.saveLLM(config);
      setStep(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const startQR = async () => {
    setBusy(true);
    setError('');
    try {
      setTelState(await api.telegramQR());
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const submitPhone = async () => {
    setBusy(true);
    setError('');
    try {
      setTelState(await api.telegramPhone(phone));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const submitCode = async () => {
    setBusy(true);
    setError('');
    try {
      setTelState(await api.telegramCode(code));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const submitPassword = async () => {
    setBusy(true);
    setError('');
    try {
      setTelState(await api.telegramPassword(password));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const importChats = async () => {
    setBusy(true);
    try {
      await api.importDialogs();
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const complete = async () => {
    setBusy(true);
    setError('');
    try {
      const current = await api.getSettings();
      if (current.auto_read_enabled !== autoRead) {
        await api.saveSettings({ ...current, auto_read_enabled: autoRead });
      }
      if (botToken.trim() || ownerID) await api.saveBot(botToken, Number(ownerID) || 0);
      await api.completeSetup();
      await onComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const steps = [copy.stepLLM, copy.stepTelegram, copy.stepBot];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/75 p-3 backdrop-blur-sm sm:p-6">
      <div className="mx-auto max-w-4xl">
        <Panel className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-line p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/35 bg-accent/15">
                <Radar className="h-5 w-5 text-accent" />
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-tight text-ink-text">{t('setup')}</h1>
                <p className="text-xs text-muted">{t('setupSubtitle')}</p>
              </div>
            </div>
            <button type="button" className="btn h-9 w-9 p-0" onClick={onClose} aria-label={t('cancel')}>
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5 border-b border-line bg-bg/50 p-3">
            {steps.map((label, index) => (
              <button
                key={label}
                type="button"
                className={`flex h-9 items-center justify-center gap-2 rounded-lg border px-2 text-xs font-semibold transition-colors ${
                  step === index
                    ? 'border-accent/40 bg-accent/12 text-accent'
                    : 'border-transparent text-muted hover:bg-raised hover:text-ink-text'
                }`}
                onClick={() => setStep(index)}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] ${
                    step >= index ? 'border-accent/60 text-accent' : 'border-line'
                  }`}
                >
                  {step > index ? <Check className="h-3 w-3" /> : index + 1}
                </span>
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>

          <div className="p-5">
            {error && (
              <p className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">
                {error}
              </p>
            )}

            {step === 0 && (
              <div>
                <div className="mb-2 flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                    {t('hardware')}
                  </span>
                  <HelpTip text={copy.help.hwDetection} />
                </div>
                <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <HardwareStat icon={MemoryStick} label={copy.hwRAM} value={`${initial.hardware.ram_gb} GB`} />
                  <HardwareStat icon={Cpu} label={copy.hwCPU} value={copy.hwCores(initial.hardware.cpu_cores)} />
                  <HardwareStat icon={Sparkles} label={copy.hwTier} value={tierLabel(initial.hardware.recommended_tier)} />
                  <HardwareStat icon={Radar} label={copy.hwOS} value={`${initial.hardware.os}/${initial.hardware.arch}`} />
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  {presets.map((item) => {
                    const loc = localizePreset(item.id, item.title, item.description, language);
                    const selected = preset?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => choosePreset(item)}
                        className={`rounded-xl border p-3.5 text-left transition-colors duration-150 ${
                          selected
                            ? 'border-accent/60 bg-accent/10'
                            : 'border-line bg-raised/60 hover:border-line-strong hover:bg-raised'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-semibold text-ink-text">{loc.title}</span>
                          {item.recommended && <Badge tone="mint">{t('recommended')}</Badge>}
                          <Badge tone={item.requires_key ? 'amber' : 'cyan'}>
                            {item.requires_key ? copy.presetBYOK : copy.presetLocalFree}
                          </Badge>
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted">
                          {loc.description}
                        </p>
                        <p className="mt-1.5 font-mono text-[11px] text-slate-400">
                          {item.fast_model}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  <div>
                    <FieldLabel label={copy.baseURL} />
                    <input
                      className="field"
                      value={config.base_url}
                      onChange={(event) => setConfig({ ...config, base_url: event.target.value })}
                    />
                  </div>
                  <div>
                    <FieldLabel label={t('apiKey')} help={copy.help.llmApiKey} />
                    <input
                      className="field"
                      type="password"
                      value={config.api_key ?? ''}
                      onChange={(event) => setConfig({ ...config, api_key: event.target.value })}
                      placeholder={copy.apiKeyOptional}
                    />
                  </div>
                  <div>
                    <FieldLabel label={t('fastModel')} help={copy.help.llmFastSmart} />
                    <input
                      className="field"
                      value={config.fast_model}
                      onChange={(event) =>
                        setConfig({
                          ...config,
                          fast_model: event.target.value,
                          smart_model: event.target.value,
                        })
                      }
                    />
                  </div>
                  <div>
                    <FieldLabel label={t('smartModel')} />
                    <input
                      className="field"
                      value={config.smart_model}
                      onChange={(event) => setConfig({ ...config, smart_model: event.target.value })}
                    />
                  </div>
                </div>

                {testResult && (
                  <p className="mt-3 rounded-lg border border-line bg-raised p-2.5 text-xs text-slate-200">
                    {testResult}
                  </p>
                )}

                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                  <button type="button" className="btn" disabled={busy} onClick={() => void testLLM()}>
                    {t('testConnection')}
                  </button>
                  <SpinnerButton loading={busy} className="btn-primary ml-auto" onClick={() => void saveLLM()}>
                    {t('next')}
                  </SpinnerButton>
                </div>
              </div>
            )}

            {step === 1 && (
              <div>
                <div className="mb-4 flex gap-2">
                  <button
                    type="button"
                    className={`btn ${loginMode === 'qr' ? 'border-accent/60 bg-accent/12 text-accent' : ''}`}
                    onClick={() => setLoginMode('qr')}
                  >
                    <Smartphone className="h-4 w-4" /> {copy.loginByQR}
                  </button>
                  <button
                    type="button"
                    className={`btn ${loginMode === 'phone' ? 'border-accent/60 bg-accent/12 text-accent' : ''}`}
                    onClick={() => setLoginMode('phone')}
                  >
                    <Phone className="h-4 w-4" /> {copy.loginByPhone}
                  </button>
                </div>

                {loginMode === 'qr' ? (
                  <div className="flex flex-col items-center gap-3 py-4">
                    {telState?.qr_url ? (
                      <div className="rounded-2xl bg-white p-4">
                        <QRCodeSVG value={telState.qr_url} size={220} level="M" />
                      </div>
                    ) : (
                      <div className="flex h-52 w-52 items-center justify-center rounded-2xl border border-dashed border-line-strong bg-raised/40 px-4 text-center text-xs text-muted">
                        {copy.qrPlaceholder}
                      </div>
                    )}
                    <button type="button" className="btn" disabled={busy} onClick={() => void startQR()}>
                      <RefreshCw className="h-4 w-4" /> {telState?.qr_url ? copy.qrRefresh : copy.qrShow}
                    </button>
                    {telState && (
                      <Badge tone={telState.step === 'authorized' ? 'mint' : 'cyan'}>
                        {authStepLabel(telState.step)}
                      </Badge>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3 py-2">
                    {(!telState || telState.step === 'idle') && (
                      <div className="flex gap-2">
                        <input
                          className="field"
                          value={phone}
                          onChange={(event) => setPhone(event.target.value)}
                          placeholder={copy.phonePlaceholder}
                        />
                        <button
                          type="button"
                          className="btn-primary"
                          disabled={busy || !phone}
                          onClick={() => void submitPhone()}
                        >
                          {t('next')}
                        </button>
                      </div>
                    )}
                    {telState?.step === 'phone_code' && (
                      <div className="flex gap-2">
                        <input
                          className="field"
                          value={code}
                          onChange={(event) => setCode(event.target.value)}
                          placeholder={t('code')}
                        />
                        <button
                          type="button"
                          className="btn-primary"
                          disabled={busy || !code}
                          onClick={() => void submitCode()}
                        >
                          {t('next')}
                        </button>
                      </div>
                    )}
                    {telState?.step === 'password_2fa' && (
                      <div className="flex gap-2">
                        <input
                          className="field"
                          type="password"
                          value={password}
                          onChange={(event) => setPassword(event.target.value)}
                          placeholder={t('password')}
                        />
                        <button
                          type="button"
                          className="btn-primary"
                          disabled={busy || !password}
                          onClick={() => void submitPassword()}
                        >
                          {t('next')}
                        </button>
                      </div>
                    )}
                    {telState && (
                      <p className="text-xs text-muted">
                        {telState.phone_masked} · {authStepLabel(telState.step)}
                        {telState.error ? ` · ${telState.error}` : ''}
                      </p>
                    )}
                  </div>
                )}

                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                  <button type="button" className="btn" disabled={busy} onClick={() => void importChats()}>
                    {t('addMyChats')}
                  </button>
                  <HelpTip text={copy.help.importChats} />
                  <span className="text-xs text-muted">{copy.importLaterHint}</span>
                  <div className="ml-auto flex gap-2">
                    <button type="button" className="btn" onClick={() => setStep(0)}>
                      {t('back')}
                    </button>
                    <button type="button" className="btn-primary" onClick={() => setStep(2)}>
                      {t('next')}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <div>
                  <div className="mb-1 flex items-center gap-2">
                    <Bot className="h-4 w-4 text-violet-300" />
                    <h3 className="text-sm font-semibold text-ink-text">{t('optionalBot')}</h3>
                    <HelpTip text={copy.help.ownerBot} />
                  </div>
                  <p className="text-xs leading-relaxed text-muted">{copy.botDescription}</p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <FieldLabel label={copy.botTokenLabel} />
                    <input
                      className="field"
                      type="password"
                      value={botToken}
                      onChange={(event) => setBotToken(event.target.value)}
                      placeholder="123456:ABC..."
                    />
                  </div>
                  <div>
                    <FieldLabel label={copy.ownerIdLabel} />
                    <input
                      className="field"
                      value={ownerID}
                      onChange={(event) => setOwnerID(event.target.value)}
                      placeholder="123456789"
                    />
                  </div>
                </div>

                <ToggleRow
                  label={copy.autoReadLabel}
                  help={copy.help.autoRead}
                  checked={autoRead}
                  onChange={setAutoRead}
                />

                <div className="flex items-center gap-2 border-t border-line pt-4">
                  <button type="button" className="btn" onClick={() => setStep(1)}>
                    {t('back')}
                  </button>
                  <SpinnerButton loading={busy} className="btn-primary ml-auto" onClick={() => void complete()}>
                    {t('finish')}
                  </SpinnerButton>
                </div>
              </div>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}

function HardwareStat({ icon: Icon, label, value }: { icon: typeof Cpu; label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-raised/70 p-3">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted">
        <Icon className="h-3.5 w-3.5 text-accent" />
        {label}
      </div>
      <p className="mt-1 truncate text-xs font-semibold text-ink-text">{value}</p>
    </div>
  );
}
