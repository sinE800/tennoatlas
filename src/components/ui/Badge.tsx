import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type BadgeTone = 'neutral' | 'gold' | 'ice' | 'violet' | 'mint' | 'coral' | 'amber';

const TONES: Record<BadgeTone, string> = {
  neutral: 'border-white/10 bg-white/[0.05] text-slate-300',
  gold: 'border-gold-400/25 bg-gold-400/10 text-gold-300',
  ice: 'border-ice-400/25 bg-ice-400/10 text-ice-300',
  violet: 'border-violet-400/25 bg-violet-400/10 text-violet-300',
  mint: 'border-mint-400/25 bg-mint-400/10 text-mint-300',
  coral: 'border-coral-400/25 bg-coral-400/10 text-coral-400',
  amber: 'border-amber-400/25 bg-amber-400/10 text-amber-300',
};

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  size?: 'sm' | 'md';
  icon?: ReactNode;
  dot?: boolean;
}

export function Badge({ className, tone = 'neutral', size = 'sm', icon, dot = false, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border font-medium leading-none',
        size === 'sm' ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1.5 text-xs',
        TONES[tone],
        className,
      )}
      {...props}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />}
      {icon}
      {children}
    </span>
  );
}
