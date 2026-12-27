import type { HTMLAttributes, ReactNode } from 'react';
import { AlertTriangle, Inbox, Loader2, RefreshCw } from 'lucide-react';
import { Button } from './Button';
import { cn } from '@/lib/utils';

export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('shimmer rounded-lg bg-white/[0.05]', className)} aria-hidden="true" {...props} />;
}

export interface LoadingStateProps {
  label?: string;
  className?: string;
  compact?: boolean;
}

export function LoadingState({ label = 'Chargement des données…', className, compact = false }: LoadingStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 text-center text-slate-400',
        compact ? 'py-6' : 'py-14',
        className,
      )}
      role="status"
      aria-live="polite"
    >
      <span className="relative flex h-10 w-10 items-center justify-center rounded-2xl border border-ice-400/20 bg-ice-400/[0.07]">
        <Loader2 className="h-5 w-5 animate-spin text-ice-400" aria-hidden="true" />
      </span>
      <p className="text-sm">{label}</p>
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  className?: string;
  compact?: boolean;
}

export function ErrorState({ title = 'Données indisponibles', message, onRetry, className, compact = false }: ErrorStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-coral-400/20 bg-coral-400/[0.05] px-5 text-center',
        compact ? 'gap-2 py-5' : 'gap-3 py-10',
        className,
      )}
      role="alert"
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-2xl border border-coral-400/20 bg-coral-400/10 text-coral-400">
        <AlertTriangle className="h-5 w-5" aria-hidden="true" />
      </span>
      <div>
        <p className="font-display text-sm font-semibold text-slate-100">{title}</p>
        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-400">{message}</p>
      </div>
      {onRetry && (
        <Button size="sm" variant="secondary" icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={onRetry}>
          Réessayer
        </Button>
      )}
    </div>
  );
}

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
}

export function EmptyState({ icon, title, description, action, className, compact = false }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-5 text-center',
        compact ? 'gap-2 py-6' : 'gap-3 py-12',
        className,
      )}
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-slate-400">
        {icon ?? <Inbox className="h-5 w-5" aria-hidden="true" />}
      </span>
      <div>
        <p className="font-display text-sm font-semibold text-slate-100">{title}</p>
        {description && <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-400">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export interface ProgressBarProps {
  value: number;
  className?: string;
  barClassName?: string;
  label?: string;
}

export function ProgressBar({ value, className, barClassName, label }: ProgressBarProps) {
  const safe = Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));
  return (
    <div
      className={cn('h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]', className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(safe)}
      aria-label={label}
    >
      <div
        className={cn('h-full rounded-full bg-gradient-to-r from-ice-500 to-ice-300 transition-[width] duration-500', barClassName)}
        style={{ width: `${safe}%` }}
      />
    </div>
  );
}
