import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
  count?: number;
}

export interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  size?: 'sm' | 'md';
  ariaLabel?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className,
  size = 'md',
  ariaLabel = 'Filtre',
}: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        'scroll-thin inline-flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-xl border border-white/[0.07] bg-black/25 p-1',
        className,
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg font-medium transition-all duration-150',
              size === 'sm' ? 'h-7 px-2.5 text-[11px]' : 'h-8 px-3 text-xs',
              active
                ? 'bg-gradient-to-br from-gold-300/95 to-gold-500/90 text-abyss-950 shadow-[0_8px_20px_-10px_rgba(229,183,108,0.7)]'
                : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-100',
            )}
          >
            {option.icon}
            {option.label}
            {typeof option.count === 'number' && (
              <span
                className={cn(
                  'rounded-md px-1.5 py-0.5 font-mono text-[10px] leading-none',
                  active ? 'bg-black/15 text-abyss-900' : 'bg-white/[0.06] text-slate-400',
                )}
              >
                {option.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
