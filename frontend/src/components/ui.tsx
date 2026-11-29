import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, ChevronDown, HelpCircle, Inbox, Loader2, X } from 'lucide-react';
import { useI18n } from '../i18n';

export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`panel ${className}`}>{children}</div>;
}

export function CardHeader({
  title,
  subtitle,
  icon,
  help,
  helpTitle,
  action,
  className = '',
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  help?: string;
  helpTitle?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`mb-4 flex flex-wrap items-start justify-between gap-3 ${className}`}>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          {icon && <span className="shrink-0">{icon}</span>}
          <h3 className="text-[15px] font-semibold tracking-tight text-ink-text">{title}</h3>
          {help && <HelpTip title={helpTitle} text={help} />}
        </div>
        {subtitle && <p className="mt-1 text-xs leading-relaxed text-muted">{subtitle}</p>}
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

export function SectionTitle({
  eyebrow,
  title,
  subtitle,
  help,
  actions,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  help?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && (
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
            {eyebrow}
          </p>
        )}
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-ink-text">{title}</h1>
          {help && <HelpTip text={help} />}
        </div>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Badge({
  children,
  tone = 'slate',
  className = '',
}: {
  children: ReactNode;
  tone?: 'mint' | 'cyan' | 'amber' | 'rose' | 'slate' | 'violet';
  className?: string;
}) {
  const tones = {
    mint: 'border-emerald-400/35 bg-emerald-400/12 text-emerald-300',
    cyan: 'border-sky-400/35 bg-sky-400/12 text-sky-300',
    amber: 'border-amber-400/35 bg-amber-400/12 text-amber-200',
    rose: 'border-rose-400/35 bg-rose-400/12 text-rose-200',
    violet: 'border-violet-400/35 bg-violet-400/12 text-violet-200',
    slate: 'border-line bg-raised text-muted',
  };
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-semibold leading-5 ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

/**
 * Interactive "?" tooltip that works cleanly on both Desktop hover/click and
 * Mobile/Telegram Mini App tap, auto-aligning horizontally to avoid clipping.
 */
export function HelpTip({
  text,
  title,
  align,
}: {
  text: string;
  title?: string;
  align?: 'left' | 'right' | 'center';
}) {
  const [open, setOpen] = useState(false);
  const [resolvedAlign, setResolvedAlign] = useState<'left' | 'right' | 'center'>(align ?? 'center');
  const rootRef = useRef<HTMLSpanElement | null>(null);
  const tipId = useId();

  useEffect(() => {
    if (!open) return;
    if (!align && rootRef.current && typeof window !== 'undefined') {
      const rect = rootRef.current.getBoundingClientRect();
      if (rect.left < 150) setResolvedAlign('left');
      else if (window.innerWidth - rect.right < 150) setResolvedAlign('right');
      else setResolvedAlign('center');
    }
    const onOutside = (event: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('touchstart', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('touchstart', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, align]);

  const posClass =
    resolvedAlign === 'left'
      ? 'left-0'
      : resolvedAlign === 'right'
        ? 'right-0'
        : 'left-1/2 -translate-x-1/2';

  return (
    <span
      ref={rootRef}
      className="relative inline-flex shrink-0 items-center align-middle"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={title || 'Help'}
        aria-expanded={open}
        aria-describedby={open ? tipId : undefined}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-line bg-raised text-muted transition-colors duration-150 hover:border-accent/60 hover:text-accent focus-visible:border-accent focus-visible:text-accent"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>

      {open && (
        <span
          id={tipId}
          role="tooltip"
          onClick={(event) => event.stopPropagation()}
          className={`absolute bottom-full z-50 mb-2 w-64 max-w-[82vw] rounded-xl border border-line-strong bg-[#131d2c] p-3 text-left text-xs font-normal leading-relaxed text-ink-text shadow-popover ${posClass}`}
        >
          {title && <span className="mb-1 block font-semibold text-accent">{title}</span>}
          <span className="block text-slate-200">{text}</span>
        </span>
      )}
    </span>
  );
}

export function FieldLabel({
  label,
  help,
  helpTitle,
  hint,
  className = '',
}: {
  label: ReactNode;
  help?: string;
  helpTitle?: string;
  hint?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`mb-1.5 flex items-center justify-between gap-2 ${className}`}>
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
        <span>{label}</span>
        {help && <HelpTip title={helpTitle} text={help} />}
      </span>
      {hint && <span className="text-[11px] text-muted">{hint}</span>}
    </div>
  );
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  compact?: boolean;
}

export function Select({ compact = false, className = '', children, ...rest }: SelectProps) {
  return (
    <div className={`relative inline-flex min-w-0 items-center ${className}`}>
      <select
        {...rest}
        className={`custom-select w-full min-w-0 appearance-none rounded-lg border border-line bg-raised text-ink-text outline-none transition-colors duration-150 hover:border-line-strong focus:border-accent disabled:cursor-not-allowed disabled:opacity-50 ${
          compact ? 'h-8 pl-2.5 pr-8 text-xs' : 'h-10 pl-3 pr-9 text-sm'
        }`}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className={`pointer-events-none absolute text-muted ${
          compact ? 'right-2 h-3.5 w-3.5' : 'right-2.5 h-4 w-4'
        }`}
      />
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45 ${
        checked ? 'border-accent/70 bg-accent/25' : 'border-line-strong bg-raised'
      }`}
    >
      <span
        className={`pointer-events-none absolute left-0 top-[2px] h-[18px] w-[18px] rounded-full shadow-sm transition-transform duration-150 ${
          checked ? 'bg-accent' : 'bg-slate-300'
        }`}
        style={{ transform: checked ? 'translateX(22px)' : 'translateX(2px)' }}
      />
    </button>
  );
}

export function ToggleRow({
  label,
  description,
  help,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  help?: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-raised/55 px-3.5 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-sm font-medium text-ink-text">
          <span>{label}</span>
          {help && <HelpTip text={help} />}
        </div>
        {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
      </div>
      <Toggle checked={checked} onChange={onChange} label={label} />
    </div>
  );
}

export function Loading({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-sm text-muted">
      <Loader2 className="h-5 w-5 animate-spin text-accent" />
      <span>{label ?? t('loading')}</span>
    </div>
  );
}

export function Skeleton({ className = 'h-24' }: { className?: string }) {
  return <div className={`skeleton ${className}`} />;
}

export function Skeletons({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="panel p-4">
          <div className="skeleton mb-3 h-4 w-44" />
          <div className="skeleton mb-2 h-3 w-full" />
          <div className="skeleton h-3 w-2/3" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  text,
  hint,
  action,
}: {
  text: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2.5 px-4 py-12 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-raised text-muted">
        <Inbox className="h-5 w-5" />
      </div>
      <p className="text-sm font-medium text-slate-300">{text}</p>
      {hint && <p className="max-w-sm text-xs leading-relaxed text-muted">{hint}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: string; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <div className="panel flex flex-col items-center justify-center gap-3 px-4 py-10 text-center text-sm text-rose-200">
      <AlertCircle className="h-7 w-7 text-rose-400" />
      <span className="max-w-md break-words">{error}</span>
      {onRetry && (
        <button className="btn" onClick={onRetry}>
          {t('retry')}
        </button>
      )}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const { t } = useI18n();
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.16 }}
        className="panel max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-b-none p-5 sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-ink-text">{title}</h2>
          <button className="btn h-8 w-8 p-0" onClick={onClose} aria-label={t('cancel')}>
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </motion.div>
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
  help,
  tone = 'mint',
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  help?: string;
  tone?: 'mint' | 'cyan' | 'amber' | 'rose';
}) {
  const colors = {
    mint: 'text-accent',
    cyan: 'text-sky',
    amber: 'text-amber-300',
    rose: 'text-rose-300',
  };
  return (
    <div className="panel p-4">
      <div className="flex items-center justify-between gap-1.5">
        <p className="truncate text-xs font-semibold text-muted">{label}</p>
        {help && <HelpTip text={help} />}
      </div>
      <p className={`mt-2 text-2xl font-bold tabular-nums tracking-tight ${colors[tone]}`}>
        {value}
      </p>
      {hint && <p className="mt-1 truncate text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function SpinnerButton({
  loading,
  children,
  className = 'btn-primary',
  onClick,
  type = 'button',
  disabled = false,
}: {
  loading: boolean;
  children: ReactNode;
  className?: string;
  onClick?: () => void;
  type?: 'button' | 'submit';
  disabled?: boolean;
}) {
  return (
    <button
      type={type}
      className={className}
      disabled={loading || disabled}
      onClick={onClick}
    >
      {loading && <Loader2 className="h-4 w-4 shrink-0 animate-spin" />}
      {children}
    </button>
  );
}
