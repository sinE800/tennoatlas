import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface StatTileProps {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: 'neutral' | 'gold' | 'ice' | 'violet' | 'mint' | 'coral';
  className?: string;
}

const TONES: Record<NonNullable<StatTileProps['tone']>, string> = {
  neutral: 'border-white/10 bg-white/[0.04] text-slate-300',
  gold: 'border-gold-400/20 bg-gold-400/[0.08] text-gold-300',
  ice: 'border-ice-400/20 bg-ice-400/[0.08] text-ice-300',
  violet: 'border-violet-400/20 bg-violet-400/[0.08] text-violet-300',
  mint: 'border-mint-400/20 bg-mint-400/[0.08] text-mint-300',
  coral: 'border-coral-400/20 bg-coral-400/[0.08] text-coral-400',
};

export function StatTile({ label, value, hint, icon, tone = 'neutral', className }: StatTileProps) {
  return (
    <div className={cn('panel-soft flex items-center gap-3 p-3.5', className)}>
      {icon && (
        <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border', TONES[tone])}>
          {icon}
        </span>
      )}
      <div className="min-w-0">
        <p className="label-caps !tracking-[0.12em] !text-slate-500">{label}</p>
        <div className="mt-0.5 truncate font-display text-xl font-semibold leading-tight text-slate-50">{value}</div>
        {hint && <p className="mt-0.5 truncate text-[11px] text-slate-500">{hint}</p>}
      </div>
    </div>
  );
}
