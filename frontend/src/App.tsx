import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import WebApp from '@twa-dev/sdk';
import { motion } from 'framer-motion';
import { KeyRound, LogOut, Menu, Radar, Wand2, X } from 'lucide-react';
import { api, ApiError, type SetupStatus } from './api/client';
import { AppContext, type AppContextValue, type ViewKey } from './appContext';
import { isTelegramMiniApp } from './utils/telegramLinks';
import { LANGUAGES, useI18n, type Language } from './i18n';
import { Loading, Select } from './components/ui';
import DashboardView from './views/DashboardView';
import LeadsView from './views/LeadsView';
import RadarView from './views/RadarView';
import TerminalView from './views/TerminalView';
import ConsultantView from './views/ConsultantView';
import ChatsView from './views/ChatsView';
import AnalyticsView from './views/AnalyticsView';
import SettingsView from './views/SettingsView';
import SetupWizard from './views/SetupWizard';

const NAV: {
  key: ViewKey;
  labelKey: 'dashboard' | 'leads' | 'radar' | 'terminal' | 'consultant' | 'chats' | 'analytics' | 'settings';
}[] = [
  { key: 'dashboard', labelKey: 'dashboard' },
  { key: 'leads', labelKey: 'leads' },
  { key: 'radar', labelKey: 'radar' },
  { key: 'terminal', labelKey: 'terminal' },
  { key: 'consultant', labelKey: 'consultant' },
  { key: 'chats', labelKey: 'chats' },
  { key: 'analytics', labelKey: 'analytics' },
  { key: 'settings', labelKey: 'settings' },
];

export default function App() {
  const { t } = useI18n();
  const [phase, setPhase] = useState<'loading' | 'login' | 'app'>('loading');
  const [setup, setSetup] = useState<SetupStatus | null>(null);
  const [view, setView] = useState<ViewKey>('dashboard');
  const [setupOpen, setSetupOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);

  const loadSetup = useCallback(async () => {
    const status = await api.setupStatus();
    setSetup(status);
    if (!status.setup_completed) setSetupOpen(true);
    return status;
  }, []);

  const bootstrap = useCallback(async () => {
    try {
      const auth = await api.authStatus();
      if (!auth.authenticated) {
        if (isTelegramMiniApp()) {
          await api.authTelegram(WebApp.initData);
        } else {
          await api.authLocal('');
        }
      }
      const status = await loadSetup();
      setPhase('app');
      if (!status.setup_completed) setSetupOpen(true);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) setPhase('login');
      else {
        setLoginError(error instanceof Error ? error.message : String(error));
        setPhase('login');
      }
    }
  }, [loadSetup]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    try {
      if (isTelegramMiniApp()) {
        WebApp.ready();
        WebApp.expand();
        WebApp.setHeaderColor('#0B0D10');
      }
    } catch {
      // Browser mode.
    }
  }, []);

  useEffect(() => {
    setMenuOpen(false);
    window.scrollTo(0, 0);
  }, [view]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const submitLocal = async () => {
    setLoginBusy(true);
    setLoginError('');
    try {
      await api.authLocal(accessCode);
      const status = await loadSetup();
      setPhase('app');
      if (!status.setup_completed) setSetupOpen(true);
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : String(error));
    } finally {
      setLoginBusy(false);
    }
  };

  const refreshSetup = useCallback(async () => {
    await loadSetup();
  }, [loadSetup]);

  const refreshSettings = useCallback(async () => {
    const settings = await api.getSettings();
    setSetup((current) => (current ? { ...current, settings } : current));
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Ignore network errors on logout.
    }
    setPhase('login');
    setSetup(null);
  }, []);

  const context = useMemo<AppContextValue | null>(() => {
    if (!setup) return null;
    return {
      setup,
      settings: setup.settings,
      refreshSetup,
      refreshSettings,
      navigate: setView,
      openSetup: () => setSetupOpen(true),
      logout,
    };
  }, [setup, refreshSetup, refreshSettings, logout]);

  if (phase === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loading label={t('loading')} />
      </div>
    );
  }

  if (phase === 'login') {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="panel w-full max-w-md p-6"
        >
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-ink">
              <Radar className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-extrabold tracking-tight text-ink-text">{t('appName')}</h1>
              <p className="text-xs text-muted">{t('tagline')}</p>
            </div>
          </div>
          <h2 className="mb-1 text-base font-bold text-ink-text">{t('localAccess')}</h2>
          <p className="mb-4 text-sm text-muted">{t('accessCode')}</p>
          <div className="space-y-3">
            <input
              className="field"
              type="password"
              value={accessCode}
              onChange={(event) => setAccessCode(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void submitLocal();
              }}
              placeholder={t('accessCode')}
              autoFocus
            />
            <button className="btn-primary w-full" onClick={() => void submitLocal()} disabled={loginBusy}>
              <KeyRound className="h-4 w-4" /> {t('signIn')}
            </button>
            {loginError && (
              <p className="rounded-lg border border-live/40 bg-live/10 px-3 py-2 text-xs text-live">
                {loginError}
              </p>
            )}
          </div>
          <div className="mt-6 border-t border-line pt-4">
            <LanguagePicker />
          </div>
        </motion.div>
      </div>
    );
  }

  if (!context) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loading />
      </div>
    );
  }

  const View = viewComponent(view);

  return (
    <AppContext.Provider value={context}>
      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-bg">
          <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4 sm:gap-3 sm:px-6">
            <button
              type="button"
              className="btn-ghost -ml-2 h-9 w-9 p-0 lg:hidden"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label={t('menu')}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>

            <button
              type="button"
              onClick={() => setView('dashboard')}
              className="flex shrink-0 items-center gap-2 rounded-lg text-left"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-accent-ink">
                <Radar className="h-4 w-4" />
              </span>
              <span className="hidden text-sm font-extrabold tracking-tight text-ink-text sm:inline lg:hidden xl:inline">
                {t('appName')}
              </span>
            </button>

            <nav aria-label="Main" className="ml-1 hidden items-center gap-0.5 lg:flex xl:ml-2 xl:gap-1">
              {NAV.map((item) => {
                const isActive = view === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setView(item.key)}
                    className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[13px] font-semibold transition-colors duration-150 ${
                      isActive ? 'bg-raised text-ink-text' : 'text-muted hover:text-ink-text'
                    }`}
                  >
                    {t(item.labelKey)}
                  </button>
                );
              })}
            </nav>

            <div className="ml-auto flex shrink-0 items-center gap-2">
              <button
                type="button"
                className={setup?.setup_completed ? 'btn-sm hidden sm:inline-flex' : 'btn-primary btn-sm hidden sm:inline-flex'}
                onClick={() => setSetupOpen(true)}
                title={t('setup')}
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">{t('setup')}</span>
              </button>
              <LanguagePicker compact />
              <button
                type="button"
                className="btn-ghost h-8 w-8 p-0"
                onClick={() => void logout()}
                aria-label={t('logout')}
                title={t('logout')}
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>

          {menuOpen && (
            <nav aria-label="Mobile" className="border-t border-line bg-surface px-4 pb-4 pt-2 lg:hidden">
              <ul className="flex flex-col gap-1">
                {NAV.map((item) => {
                  const isActive = view === item.key;
                  return (
                    <li key={item.key}>
                      <button
                        type="button"
                        onClick={() => setView(item.key)}
                        className={`block w-full rounded-lg px-3 py-2 text-left text-sm font-semibold transition-colors ${
                          isActive ? 'bg-raised text-ink-text' : 'text-muted hover:bg-raised/60 hover:text-ink-text'
                        }`}
                      >
                        {t(item.labelKey)}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-3 flex gap-2 border-t border-line pt-3">
                <button
                  type="button"
                  className="btn-primary flex-1"
                  onClick={() => {
                    setMenuOpen(false);
                    setSetupOpen(true);
                  }}
                >
                  <Wand2 className="h-4 w-4" /> {t('openSetup')}
                </button>
              </div>
            </nav>
          )}
        </header>

        <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          <View />
        </main>
      </div>

      {setupOpen && setup && (
        <SetupWizard
          initial={setup}
          onClose={() => setSetupOpen(false)}
          onComplete={async () => {
            await loadSetup();
            setSetupOpen(false);
            setPhase('app');
          }}
        />
      )}
    </AppContext.Provider>
  );
}

function LanguagePicker({ compact = false, className = '' }: { compact?: boolean; className?: string }) {
  const { t, language, setLanguage } = useI18n();
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      {!compact && <span className="text-xs font-medium text-muted">{t('language')}</span>}
      <Select
        compact={compact}
        aria-label={t('language')}
        className={compact ? 'w-28' : 'w-full'}
        value={language}
        onChange={(event) => setLanguage(event.target.value as Language)}
      >
        {LANGUAGES.map((item) => (
          <option key={item.code} value={item.code}>
            {item.label}
          </option>
        ))}
      </Select>
    </div>
  );
}

function viewComponent(view: ViewKey): () => ReactElement {
  switch (view) {
    case 'leads':
      return LeadsView;
    case 'radar':
      return RadarView;
    case 'terminal':
      return TerminalView;
    case 'consultant':
      return ConsultantView;
    case 'chats':
      return ChatsView;
    case 'analytics':
      return AnalyticsView;
    case 'settings':
      return SettingsView;
    default:
      return DashboardView;
  }
}
