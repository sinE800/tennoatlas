import { useId, type ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { Card } from '@/components/ui';
import { cn } from '@/lib/utils';

export interface SettingsCardProps {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
}

export function SettingsCard({ icon, title, description, action, children, className, contentClassName }: SettingsCardProps) {
  return (
    <Card className={cn('p-5 sm:p-6', className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gold-400/20 bg-gold-400/[0.08] text-gold-300">
            {icon}
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold tracking-tight text-slate-50 sm:text-[17px]">{title}</h2>
            {description && <p className="mt-1 text-xs leading-relaxed text-slate-400">{description}</p>}
          </div>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className={cn('mt-5 space-y-4', contentClassName)}>{children}</div>
    </Card>
  );
}

export interface SettingRowProps {
  label: string;
  description?: ReactNode;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}

export function SettingRow({ label, description, htmlFor, children, className }: SettingRowProps) {
  return (
    <div className={cn('flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-6', className)}>
      <div className="min-w-0">
        {htmlFor ? (
          <label htmlFor={htmlFor} className="text-sm font-medium text-slate-100">
            {label}
          </label>
        ) : (
          <p className="text-sm font-medium text-slate-100">{label}</p>
        )}
        {description && <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{description}</p>}
      </div>
      <div className="shrink-0 sm:w-[180px]">{children}</div>
    </div>
  );
}

export interface ToggleProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}

export function Toggle({ checked, onChange, label, description, disabled = false }: ToggleProps) {
  const id = useId();
  const descriptionId = `${id}-description`;
  return (
    <div className={cn('flex items-start justify-between gap-4', disabled && 'opacity-60')}>
      <div className="min-w-0">
        <p id={id} className="text-sm font-medium text-slate-100">
          {label}
        </p>
        {description && (
          <p id={descriptionId} className="mt-0.5 text-xs leading-relaxed text-slate-400">
            {description}
          </p>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={id}
        aria-describedby={description ? descriptionId : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200 disabled:cursor-not-allowed',
          checked
            ? 'border-gold-300/50 bg-gradient-to-r from-gold-300 to-gold-500'
            : 'border-white/10 bg-white/[0.07] hover:bg-white/[0.1]',
        )}
      >
        <span
          className={cn(
            'pointer-events-none inline-block h-4 w-4 rounded-full shadow-[0_2px_6px_rgba(0,0,0,0.45)] transition-transform duration-200',
            checked ? 'translate-x-[23px] bg-abyss-950' : 'translate-x-[3px] bg-slate-300',
          )}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}

export interface InlineFeedbackProps {
  tone?: 'ok' | 'error' | 'info';
  children: ReactNode;
  className?: string;
}

export function InlineFeedback({ tone = 'ok', children, className }: InlineFeedbackProps) {
  const Icon = tone === 'ok' ? CheckCircle2 : tone === 'error' ? AlertCircle : Info;
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-relaxed',
        tone === 'ok' && 'border-mint-400/20 bg-mint-400/[0.06] text-mint-300',
        tone === 'error' && 'border-coral-400/25 bg-coral-400/[0.06] text-coral-400',
        tone === 'info' && 'border-ice-400/20 bg-ice-400/[0.06] text-ice-300',
        className,
      )}
    >
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}
