import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import WebApp from '@twa-dev/sdk';
import { motion } from 'framer-motion';
import {
  BarChart3, KeyRound, LayoutDashboard, LogOut, Menu, MessageSquare, Radar, Radio,
  Settings, Sparkles, UserRound, Wand2, X,
} from 'lucide-react';
import { api, ApiError, type SetupStatus } from './api/client';
import { AppContext, type AppContextValue, type ViewKey } from './appContext';
import { isTelegramMiniApp } from './utils/telegramLinks';
import { LANGUAGES, useI18n, type Language } from './i18n';
import { getUICopy } from './i18n/copy';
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
  icon: typeof LayoutDashboard;
  labelKey: 'dashboard' | 'leads' | 'radar' | 'terminal' | 'consultant' | 'chats' | 'analytics' | 'settings';
}[] = [
  { key: 'dashboard', icon: LayoutDashboard, labelKey: 'dashboard' },
  { key: 'leads', icon: MessageSquare, labelKey: 'leads' },
  { key: 'radar', icon: Radar, labelKey: 'radar' },
  { key: 'terminal', icon: Radio, labelKey: 'terminal' },
  { key: 'consultant', icon: Sparkles, labelKey: 'consultant' },
  { key: 'chats', icon: UserRound, labelKey: 'chats' },
  { key: 'analytics', icon: BarChart3, labelKey: 'analytics' },
  { key: 'settings', icon: Settings, labelKey: 'settings' },
];

export default function App() {
  const { t, language } = useI18n();
  const copy = useMemo(() => getUICopy(language), [language]);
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
        WebApp.setHeaderColor('#080c12');
      }
    } catch {
      // Browser mode.
    }
  }, []);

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
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-accent/35 bg-accent/15">
              <Radar className="h-6 w-6 text-accent" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-bold tracking-tight text-ink-text">{t('appName')}</h1>
              <p className="text-xs text-muted">{t('tagline')}</p>
            </div>
          </div>
          <h2 className="mb-1 text-base font-semibold text-ink-text">{t('localAccess')}</h2>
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
              <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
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

  const active = NAV.find((item) => item.key === view) ?? NAV[0];
  const View = viewComponent(view);

  return (
    <AppContext.Provider value={context}>
      <div className="flex min-h-screen">
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-surface p-4 lg:flex">
          <Brand badge={copy.selfHostedBadge} />
          <nav className="mt-6 space-y-1">
            {NAV.map((item) => {
              const isActive = view === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setView(item.key)}
                  className={`flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium transition-colors duration-150 ${
                    isActive
                      ? 'border border-accent/30 bg-accent/12 text-accent'
                      : 'border border-transparent text-muted hover:bg-raised hover:text-ink-text'
                  }`}
                >
                  <item.icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{t(item.labelKey)}</span>
                </button>
              );
            })}
          </nav>
          <div className="mt-auto space-y-2 border-t border-line pt-4">
            <button type="button" className="btn w-full justify-start" onClick={() => setSetupOpen(true)}>
              <Wand2 className="h-4 w-4 shrink-0 text-accent" />
              <span className="truncate">{t('openSetup')}</span>
            </button>
            <button type="button" className="btn-ghost w-full justify-start" onClick={() => void logout()}>
              <LogOut className="h-4 w-4 shrink-0" />
              <span className="truncate">{t('logout')}</span>
            </button>
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-line bg-bg/92 px-4 backdrop-blur-md lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                className="btn h-9 w-9 p-0 lg:hidden"
                onClick={() => setMenuOpen(true)}
                aria-label={t('menu')}
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="lg:hidden">
                <Brand compact badge={copy.selfHostedBadge} />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-semibold text-ink-text">{t(active.labelKey)}</h2>
                <p className="hidden truncate text-xs text-muted sm:block">{t('tagline')}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <LanguagePicker compact />
              <button
                type="button"
                className="btn h-9 w-9 p-0 lg:hidden"
                onClick={() => setSetupOpen(true)}
                aria-label={t('openSetup')}
                title={t('openSetup')}
              >
                <Wand2 className="h-4 w-4 text-accent" />
              </button>
            </div>
          </header>

          <div className="mx-auto w-full max-w-[1440px] px-4 py-6 pb-28 lg:px-8 lg:pb-12">
            <View />
          </div>

          <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 px-2 pt-1.5 backdrop-blur-md lg:hidden">
            <div className="grid grid-cols-5 gap-1">
              {NAV.slice(0, 5).map((item) => {
                const isActive = view === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setView(item.key)}
                    className={`flex flex-col items-center gap-1 rounded-lg py-1.5 text-[11px] font-medium transition-colors duration-150 ${
                      isActive ? 'bg-accent/10 text-accent' : 'text-muted'
                    }`}
                  >
                    <item.icon className="h-4 w-4" />
                    <span className="max-w-full truncate px-1">{t(item.labelKey)}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        </main>
      </div>

      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setMenuOpen(false)}>
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
          <motion.aside
            initial={{ x: -300 }}
            animate={{ x: 0 }}
            transition={{ duration: 0.16 }}
            className="relative flex h-full w-72 max-w-[85vw] flex-col border-r border-line bg-surface p-4 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <Brand badge={copy.selfHostedBadge} />
              <button
                type="button"
                className="btn h-8 w-8 p-0"
                onClick={() => setMenuOpen(false)}
                aria-label={t('cancel')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="mt-5 space-y-1">
              {NAV.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setView(item.key);
                    setMenuOpen(false);
                  }}
                  className={`flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium transition-colors duration-150 ${
                    view === item.key
                      ? 'border border-accent/30 bg-accent/12 text-accent'
                      : 'border border-transparent text-muted hover:bg-raised hover:text-ink-text'
                  }`}
                >
                  <item.icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{t(item.labelKey)}</span>
                </button>
              ))}
            </nav>
            <div className="mt-auto space-y-2 border-t border-line pt-4">
              <button
                type="button"
                className="btn w-full justify-start"
                onClick={() => {
                  setMenuOpen(false);
                  setSetupOpen(true);
                }}
              >
                <Wand2 className="h-4 w-4 text-accent" /> {t('openSetup')}
              </button>
              <button
                type="button"
                className="btn-ghost w-full justify-start"
                onClick={() => {
                  setMenuOpen(false);
                  void logout();
                }}
              >
                <LogOut className="h-4 w-4" /> {t('logout')}
              </button>
            </div>
          </motion.aside>
        </div>
      )}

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

function Brand({ compact = false, badge }: { compact?: boolean; badge: string }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/35 bg-accent/12">
        <Radar className="h-5 w-5 text-accent" />
      </div>
      {!compact && (
        <div className="min-w-0">
          <p className="truncate text-sm font-bold tracking-tight text-ink-text">{t('appName')}</p>
          <p className="truncate text-[11px] font-medium text-muted">{badge}</p>
        </div>
      )}
    </div>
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
        className={compact ? 'w-32' : 'w-full'}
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
