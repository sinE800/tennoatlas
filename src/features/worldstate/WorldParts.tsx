import type { ReactNode } from 'react';
import { ImageWithFallback } from '@/components/ui';
import type { Reward } from '@/lib/types';
import { cn, rewardAssetUrl } from '@/lib/utils';
import { formatLongDuration, formatRewardLine, getRewardLines } from './worldHelpers';

export interface PanelHeadingProps {
  icon?: ReactNode;
  iconClassName?: string;
  title: string;
  subtitle?: ReactNode;
  action?: ReactNode;
  className?: string;
}

/** En-tête homogène pour les cartes de la page Monde. */
export function PanelHeading({
  icon,
  iconClassName = 'border-gold-400/20 bg-gold-400/[0.08] text-gold-300',
  title,
  subtitle,
  action,
  className,
}: PanelHeadingProps) {
  return (
    <div className={cn('flex items-start justify-between gap-3', className)}>
      <div className="flex min-w-0 items-start gap-3">
        {icon && (
          <span
            className={cn(
              'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border [&>svg]:h-4 [&>svg]:w-4',
              iconClassName,
            )}
            aria-hidden="true"
          >
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <h3 className="font-display text-base font-semibold leading-tight tracking-tight text-slate-50">{title}</h3>
          {subtitle && <div className="mt-1 text-xs leading-relaxed text-slate-400">{subtitle}</div>}
        </div>
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">{action}</div>}
    </div>
  );
}

export function EmptyHint({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        'rounded-xl border border-dashed border-white/[0.08] bg-white/[0.015] px-3.5 py-4 text-center text-xs leading-relaxed text-slate-500',
        className,
      )}
    >
      {children}
    </p>
  );
}

export interface RewardChipsProps {
  reward?: Reward | null;
  max?: number;
  className?: string;
}

/** Récompenses d'alerte ou d'invasion, sous forme de pastilles lisibles. */
export function RewardChips({ reward, max, className }: RewardChipsProps) {
  const lines = getRewardLines(reward);
  if (lines.length === 0) return null;
  const shown = typeof max === 'number' ? lines.slice(0, max) : lines;
  const hidden = lines.length - shown.length;
  const thumbnail = rewardAssetUrl(reward?.thumbnail);
  const showThumbnail = lines.length === 1 && Boolean(thumbnail);
  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', className)}>
      {shown.map((line, index) => (
        <span
          key={`${line.kind}-${line.name}-${index}`}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] leading-none',
            line.kind === 'credits'
              ? 'border-gold-400/20 bg-gold-400/[0.07] text-gold-200'
              : 'border-white/[0.08] bg-white/[0.04] text-slate-200',
          )}
          title={formatRewardLine(line)}
        >
          {showThumbnail && index === 0 && (
            <ImageWithFallback
              src={thumbnail}
              alt=""
              className="h-4 w-4 shrink-0 object-contain"
              fallbackClassName="hidden"
            />
          )}
          <span className="max-w-[220px] truncate">{formatRewardLine(line)}</span>
        </span>
      ))}
      {hidden > 0 && (
        <span className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-2 py-1 text-[11px] leading-none text-slate-400">
          +{hidden}
        </span>
      )}
    </div>
  );
}

export interface LiveTimerProps {
  endsAt: number | null;
  now: number;
  className?: string;
  emptyLabel?: string;
  pendingLabel?: string;
}

/** Compte à rebours textuel cohérent (« 1j 03h 25m ») ou libellé d'attente. */
export function LiveTimer({
  endsAt,
  now,
  className,
  emptyLabel = '—',
  pendingLabel = 'Mise à jour…',
}: LiveTimerProps) {
  if (endsAt === null) return <span className={className}>{emptyLabel}</span>;
  const remaining = endsAt - now;
  if (remaining <= 0) return <span className={className}>{pendingLabel}</span>;
  return <span className={cn('tabular-nums', className)}>{formatLongDuration(remaining)}</span>;
}

export function ProgressThin({
  value,
  className,
  barClassName,
  label,
}: {
  value: number;
  className?: string;
  barClassName?: string;
  label?: string;
}) {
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
