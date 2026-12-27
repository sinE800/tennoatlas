import { Minus, Plus } from 'lucide-react';
import { Badge, type BadgeTone } from '@/components/ui';
import { cn, formatNumber } from '@/lib/utils';
import { COMPONENT_KIND_LABELS, type ComponentKind } from './foundryModel';

export const COMPONENT_TONES: Record<ComponentKind, BadgeTone> = {
  resource: 'ice',
  part: 'violet',
  blueprint: 'gold',
};

export function ComponentKindBadge({ kind }: { kind: ComponentKind }) {
  return <Badge tone={COMPONENT_TONES[kind]}>{COMPONENT_KIND_LABELS[kind]}</Badge>;
}

export interface QuantityStepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  label: string;
  className?: string;
}

/** Sélecteur de quantité compact (− / valeur / +). */
export function QuantityStepper({ value, onChange, min = 1, max = 99, label, className }: QuantityStepperProps) {
  const safe = Math.min(max, Math.max(min, Math.floor(Number.isFinite(value) ? value : min)));
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1', className)}
    >
      <button
        type="button"
        onClick={() => onChange(Math.max(min, safe - 1))}
        disabled={safe <= min}
        aria-label={`${label} : diminuer`}
        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/[0.08] hover:text-white disabled:pointer-events-none disabled:opacity-35"
      >
        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      <span className="min-w-[2rem] text-center font-mono text-xs font-semibold text-slate-100">{formatNumber(safe)}</span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, safe + 1))}
        disabled={safe >= max}
        aria-label={`${label} : augmenter`}
        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/[0.08] hover:text-white disabled:pointer-events-none disabled:opacity-35"
      >
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
