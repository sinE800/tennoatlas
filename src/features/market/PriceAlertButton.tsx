import { useId, useState, type FormEvent } from 'react';
import { BellPlus, Info, ShoppingCart, Tag } from 'lucide-react';
import { Button, Input } from '@/components/ui';
import { cn, formatNumber } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { suggestBuyPrice, suggestSellPrice } from './trading/traderModel';

export type PriceAlertDirection = 'buy' | 'sell';

export interface PriceAlertButtonProps {
  slug: string;
  name: string;
  icon?: string;
  /** Rang surveillé (mods et arcanes) ; ignoré si absent. */
  rank?: number | null;
  bestAsk?: number | null;
  bestBid?: number | null;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
  className?: string;
}

function isPositivePrice(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/** Prix cible proposé : 1 p sous le vendeur le moins cher (achat) ou 1 p au-dessus du meilleur acheteur (vente). */
function defaultTarget(
  direction: PriceAlertDirection,
  bestAsk: number | null | undefined,
  bestBid: number | null | undefined,
): string {
  const suggestion =
    direction === 'buy' ? suggestSellPrice(bestAsk, 1) : suggestBuyPrice(bestBid);
  return suggestion !== null ? String(suggestion) : '';
}

/**
 * Bouton repliable « Créer une alerte » pour l'objet affiché dans sa fiche marché.
 * L'alerte est enregistrée dans le store local (aucune donnée envoyée à Warframe Market).
 */
export function PriceAlertButton({
  slug,
  name,
  icon,
  rank,
  bestAsk,
  bestBid,
  onNotify,
  className,
}: PriceAlertButtonProps) {
  const addPriceAlert = useAppStore((state) => state.addPriceAlert);

  const formId = useId();
  const panelId = `${formId}-panel`;
  const targetId = `${formId}-target`;

  const [open, setOpen] = useState(false);
  const [direction, setDirection] = useState<PriceAlertDirection>('buy');
  const [target, setTarget] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleToggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    setTarget(defaultTarget(direction, bestAsk, bestBid));
    setError(null);
    setOpen(true);
  };

  const handleDirectionChange = (next: PriceAlertDirection) => {
    if (next === direction) return;
    setDirection(next);
    setTarget(defaultTarget(next, bestAsk, bestBid));
    setError(null);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const clean = target.trim().replace(',', '.');
    const parsed = clean ? Number(clean) : Number.NaN;
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 999_999) {
      setError('Entrez un prix cible valide en platine (1 à 999 999 p).');
      onNotify('Entrez un prix cible valide en platine.', 'error');
      return;
    }
    const targetValue = parsed as number;
    const added = addPriceAlert({
      slug,
      name,
      icon: icon ? icon : undefined,
      direction,
      target: targetValue,
      rank: typeof rank === 'number' && Number.isFinite(rank) ? Math.round(rank) : undefined,
    });
    if (!added) {
      const message = 'Limite de 24 alertes atteinte. Supprimez une alerte avant d’en créer une nouvelle.';
      setError(message);
      onNotify(message, 'error');
      return;
    }
    onNotify(
      direction === 'buy'
        ? `Alerte enregistrée : ${name} à ${formatNumber(targetValue)} p ou moins.`
        : `Alerte enregistrée : ${name} à ${formatNumber(targetValue)} p ou plus.`,
    );
    setError(null);
    setOpen(false);
  };

  const askAvailable = isPositivePrice(bestAsk);
  const bidAvailable = isPositivePrice(bestBid);
  const currentLabel =
    direction === 'buy'
      ? askAvailable
        ? `Vendeur le moins cher : ${formatNumber(bestAsk)} p`
        : 'Ordres en ligne indisponibles'
      : bidAvailable
        ? `Meilleur acheteur : ${formatNumber(bestBid)} p`
        : 'Ordres en ligne indisponibles';

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <Button
        size="sm"
        variant="secondary"
        aria-expanded={open}
        aria-controls={panelId}
        icon={<BellPlus className="h-3.5 w-3.5" aria-hidden="true" />}
        onClick={handleToggle}
      >
        Créer une alerte
      </Button>

      {open && (
        <form
          id={panelId}
          onSubmit={handleSubmit}
          className="w-72 max-w-[calc(100vw-2rem)] space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5 sm:w-80"
        >
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Sens de l’alerte">
            <button
              type="button"
              aria-pressed={direction === 'buy'}
              onClick={() => handleDirectionChange('buy')}
              className={cn(
                'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border text-[11px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice-300',
                direction === 'buy'
                  ? 'border-ice-400/40 bg-ice-400/[0.12] text-ice-200'
                  : 'border-white/[0.08] bg-white/[0.03] text-slate-400 hover:border-white/20 hover:text-slate-100',
              )}
            >
              <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
              Acheter sous
            </button>
            <button
              type="button"
              aria-pressed={direction === 'sell'}
              onClick={() => handleDirectionChange('sell')}
              className={cn(
                'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border text-[11px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-300',
                direction === 'sell'
                  ? 'border-gold-300/50 bg-gold-400/[0.12] text-gold-200'
                  : 'border-white/[0.08] bg-white/[0.03] text-slate-400 hover:border-white/20 hover:text-slate-100',
              )}
            >
              <Tag className="h-3.5 w-3.5" aria-hidden="true" />
              Vendre au-dessus
            </button>
          </div>

          <div>
            <label htmlFor={targetId} className="label-caps !tracking-[0.1em] !text-slate-400">
              Prix cible (platine)
            </label>
            <div className="relative mt-1.5">
              <Input
                id={targetId}
                value={target}
                onChange={(event) => {
                  setTarget(event.target.value);
                  if (error) setError(null);
                }}
                inputMode="numeric"
                autoComplete="off"
                invalid={error !== null}
                placeholder={direction === 'buy' ? 'Ex. 45' : 'Ex. 55'}
                className="h-9 pr-8 font-mono text-xs"
                aria-describedby={error ? `${targetId}-error` : `${targetId}-hint`}
              />
              <span
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[11px] text-slate-400"
                aria-hidden="true"
              >
                p
              </span>
            </div>
            <p id={`${targetId}-hint`} className="mt-1.5 text-[10.5px] leading-snug text-slate-400">
              {direction === 'buy'
                ? 'Vous êtes prévenu quand le vendeur le moins cher passe à ce prix ou moins.'
                : 'Vous êtes prévenu quand le meilleur acheteur atteint ce prix ou plus.'}
            </p>
          </div>

          <p className="flex items-center gap-1.5 text-[10.5px] text-slate-400">
            <Info className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
            {currentLabel}
          </p>

          {error && (
            <p id={`${targetId}-error`} className="text-[11px] text-coral-400" role="alert">
              {error}
            </p>
          )}

          <Button
            type="submit"
            size="sm"
            variant="primary"
            icon={<BellPlus className="h-3.5 w-3.5" aria-hidden="true" />}
            className="w-full"
          >
            Créer l’alerte
          </Button>
        </form>
      )}
    </div>
  );
}

export default PriceAlertButton;
