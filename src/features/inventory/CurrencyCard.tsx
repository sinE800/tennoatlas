import type { ReactNode } from 'react';
import { CircleDot, Coins, Crown, Droplets, Flame, Gem, Hexagon, Lock, Sparkles } from 'lucide-react';
import { Card } from '@/components/ui';
import { MAX_INVENTORY_COUNT } from '@/features/foundry/foundryModel';
import { formatNumber } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { CURRENCY_KEYS, CURRENCY_LABELS, CURRENCY_ORDER } from './inventoryModel';

const MAX_CURRENCY = MAX_INVENTORY_COUNT;
const MIN_CURRENCY = 0;

function countOf(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function clampCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(MAX_CURRENCY, Math.max(MIN_CURRENCY, Math.floor(value)));
}

function currencyMeta(id: string): { icon: ReactNode; tone: string } {
  switch (id) {
    case 'platinum':
      return {
        icon: <Coins className="h-4 w-4" aria-hidden="true" />,
        tone: 'border-gold-400/20 bg-gold-400/[0.08] text-gold-300',
      };
    case 'credits':
      return {
        icon: <CircleDot className="h-4 w-4" aria-hidden="true" />,
        tone: 'border-ice-400/20 bg-ice-400/[0.08] text-ice-300',
      };
    case 'ducats':
      return {
        icon: <Gem className="h-4 w-4" aria-hidden="true" />,
        tone: 'border-amber-400/20 bg-amber-400/[0.08] text-amber-300',
      };
    case 'aya':
      return {
        icon: <Sparkles className="h-4 w-4" aria-hidden="true" />,
        tone: 'border-violet-400/20 bg-violet-400/[0.08] text-violet-300',
      };
    case 'regal-aya':
      return {
        icon: <Crown className="h-4 w-4" aria-hidden="true" />,
        tone: 'border-gold-400/20 bg-gold-400/[0.08] text-gold-300',
      };
    case 'void-traces':
      return {
        icon: <Droplets className="h-4 w-4" aria-hidden="true" />,
        tone: 'border-ice-400/20 bg-ice-400/[0.08] text-ice-300',
      };
    case 'endo':
      return {
        icon: <Hexagon className="h-4 w-4" aria-hidden="true" />,
        tone: 'border-mint-400/20 bg-mint-400/[0.08] text-mint-300',
      };
    case 'kuva':
      return {
        icon: <Flame className="h-4 w-4" aria-hidden="true" />,
        tone: 'border-coral-400/20 bg-coral-400/[0.08] text-coral-400',
      };
    default:
      return {
        icon: <Coins className="h-4 w-4" aria-hidden="true" />,
        tone: 'border-white/10 bg-white/[0.04] text-slate-300',
      };
  }
}

export function CurrencyCard() {
  const inventory = useAppStore((state) => state.inventory);
  const setInventoryCount = useAppStore((state) => state.setInventoryCount);

  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gold-400/20 bg-gold-400/[0.08] text-gold-300">
          <Coins className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h3 className="font-display text-base font-semibold tracking-tight text-slate-50">
            Devises &amp; divers
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            Compteurs locaux : platine, crédits, ducats, Aya, Aya Royal, Traces du Néant, Endo et Kuva. La Forge ne
            déduit pas ces compteurs automatiquement.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
        {CURRENCY_ORDER.map((id) => {
          const label = CURRENCY_LABELS[id];
          const key = CURRENCY_KEYS[id];
          const quantity = countOf(inventory[key]);
          const meta = currencyMeta(id);
          const inputId = `inventory-currency-${id}`;
          return (
            <div
              key={id}
              className="min-w-0 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3"
            >
              <div className="flex items-center gap-2">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${meta.tone}`}
                >
                  {meta.icon}
                </span>
                <label
                  htmlFor={inputId}
                  className="min-w-0 text-xs font-medium leading-tight text-slate-200"
                  title={label}
                >
                  {label}
                </label>
              </div>
              <input
                id={inputId}
                type="number"
                min={MIN_CURRENCY}
                max={MAX_CURRENCY}
                step={1}
                inputMode="numeric"
                value={quantity}
                onChange={(event) => {
                  const raw = event.target.value;
                  setInventoryCount(key, raw === '' ? 0 : clampCurrency(Number(raw)));
                }}
                aria-label={`Quantité de ${label}`}
                className="mt-2.5 h-8 w-full rounded-lg border border-white/10 bg-white/[0.04] px-2 text-right font-mono text-xs text-slate-100 transition focus:border-ice-400/60 focus:ring-2 focus:ring-ice-400/25"
              />
              <p className="mt-1.5 text-[10px] leading-snug text-slate-400">
                {quantity > 0 ? `${formatNumber(quantity)} en stock` : 'Aucun stock déclaré'}
              </p>
            </div>
          );
        })}
      </div>

      <p className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-400">
        <Lock className="mt-px h-3.5 w-3.5 shrink-0 text-mint-400/80" aria-hidden="true" />
        Valeurs déclarées et conservées sur cet appareil, jamais lues dans le jeu.
      </p>
    </Card>
  );
}

export default CurrencyCard;
