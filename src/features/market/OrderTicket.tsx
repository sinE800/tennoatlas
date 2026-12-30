import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Info, ShoppingCart, Tag } from 'lucide-react';
import { Button, Input } from '@/components/ui';
import { cn, formatNumber, safeErrorMessage } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { createMarketOrder } from './marketAuth';
import { suggestBuyPrice, suggestSellPrice } from './trading/traderModel';

export type OrderTicketType = 'sell' | 'buy';

export interface OrderTicketProps {
  itemId: string;
  itemName: string;
  maxRank?: number;
  bulkTradable?: boolean;
  bestAsk?: number | null;
  bestBid?: number | null;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
  className?: string;
}

function parseInteger(value: string): number | null {
  const clean = value.trim().replace(',', '.');
  if (!clean) return null;
  const parsed = Number(clean);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) return null;
  return parsed;
}

function defaultPrice(type: OrderTicketType, bestAsk: number | null | undefined, bestBid: number | null | undefined): number {
  const suggestion = type === 'sell' ? suggestSellPrice(bestAsk) : suggestBuyPrice(bestBid);
  return suggestion ?? 1;
}

/**
 * Formulaire de publication d'une annonce Warframe Market pour l'objet affiché.
 * Visible uniquement quand une session Warframe Market est ouverte. Le mot de passe et le
 * jeton ne sont jamais journalisés ; la requête passe par `createMarketOrder`.
 */
export function OrderTicket({
  itemId,
  itemName,
  maxRank,
  bulkTradable,
  bestAsk,
  bestBid,
  onNotify,
  className,
}: OrderTicketProps) {
  const session = useAppStore((state) => state.marketSession);
  const queryClient = useQueryClient();

  const formId = useId();
  const priceId = `${formId}-price`;
  const quantityId = `${formId}-quantity`;
  const rankId = `${formId}-rank`;
  const panelId = `${formId}-panel`;

  const [expanded, setExpanded] = useState(false);
  const [type, setType] = useState<OrderTicketType>('sell');
  const [price, setPrice] = useState<string>(() => String(defaultPrice('sell', bestAsk, bestBid)));
  const [priceEdited, setPriceEdited] = useState(false);
  const [quantity, setQuantity] = useState('1');
  const [rank, setRank] = useState<number>(() => maxRank ?? 0);
  const [submitting, setSubmitting] = useState(false);

  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );

  // Le prix par défaut suit le type d'annonce et les meilleurs prix, sans écraser une saisie manuelle.
  useEffect(() => {
    if (priceEdited) return;
    setPrice(String(defaultPrice(type, bestAsk, bestBid)));
  }, [type, bestAsk, bestBid, priceEdited]);

  // Le rang reste borné quand l'objet change.
  useEffect(() => {
    if (maxRank === undefined) return;
    setRank((current) => Math.min(maxRank, Math.max(0, current)));
  }, [maxRank]);

  // Réinitialise le formulaire quand on change d'objet.
  useEffect(() => {
    setType('sell');
    setPriceEdited(false);
    setPrice(String(defaultPrice('sell', bestAsk, bestBid)));
    setQuantity('1');
    setRank(maxRank ?? 0);
    setSubmitting(false);
    // Réinitialisation volontaire uniquement sur changement d'objet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemId]);

  if (!session) return null;

  const priceValue = parseInteger(price);
  const quantityValue = parseInteger(quantity);
  const priceValid = priceValue !== null && priceValue >= 1 && priceValue <= 900_000;
  const quantityValid = quantityValue !== null && quantityValue >= 1 && quantityValue <= 9999;
  const rankValid =
    maxRank === undefined || (Number.isInteger(rank) && rank >= 0 && rank <= maxRank);
  const valid = priceValid && quantityValid && rankValid;
  const total = priceValid && quantityValid ? (priceValue as number) * (quantityValue as number) : 0;

  const handleTypeChange = (next: OrderTicketType) => {
    setType(next);
    setPriceEdited(false);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!valid || submitting) return;
    setSubmitting(true);
    try {
      await createMarketOrder(session.token, {
        itemId,
        type,
        platinum: priceValue as number,
        quantity: quantityValue as number,
        visible: true,
        rank: maxRank !== undefined ? rank : undefined,
        perTrade: bulkTradable ? 1 : undefined,
      });
      onNotify(
        type === 'sell'
          ? `Annonce publiée : Vente de ${itemName} à ${formatNumber(priceValue)} p.`
          : `Annonce publiée : Achat de ${itemName} à ${formatNumber(priceValue)} p.`,
      );
      await queryClient.invalidateQueries({ queryKey: ['market', 'my-orders'] });
      setExpanded(false);
      setQuantity('1');
      setRank(maxRank ?? 0);
      setPriceEdited(false);
    } catch (error) {
      onNotify(safeErrorMessage(error), 'error');
    } finally {
      if (mounted.current) setSubmitting(false);
    }
  };

  return (
    <section className={cn('panel-soft overflow-hidden', className)} aria-label="Publier une annonce Warframe Market">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-gold-400/20 bg-gold-400/[0.08] text-gold-300">
            <Tag className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h4 className="font-display text-xs font-semibold text-slate-100">Vendre sur Warframe Market</h4>
            <p className="mt-0.5 truncate text-[10.5px] text-slate-400">
              Annonce liée à votre compte : {session.user.ingameName}
            </p>
          </div>
        </div>
        <Button
          size="sm"
          variant={expanded ? 'secondary' : 'outline'}
          aria-expanded={expanded}
          aria-controls={panelId}
          icon={
            <ChevronDown
              className={cn('h-3.5 w-3.5 transition-transform', expanded && 'rotate-180')}
              aria-hidden="true"
            />
          }
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? 'Fermer' : 'Publier une annonce'}
        </Button>
      </div>

      {expanded && (
        <form id={panelId} onSubmit={(event) => void handleSubmit(event)} className="space-y-3 border-t border-white/[0.06] px-3.5 py-3.5">
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Type d’annonce">
            <button
              type="button"
              aria-pressed={type === 'sell'}
              onClick={() => handleTypeChange('sell')}
              className={cn(
                'inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-300',
                type === 'sell'
                  ? 'border-gold-300/50 bg-gold-400/[0.12] text-gold-200'
                  : 'border-white/[0.08] bg-white/[0.03] text-slate-400 hover:border-white/20 hover:text-slate-100',
              )}
            >
              <Tag className="h-3.5 w-3.5" aria-hidden="true" />
              Vendre
            </button>
            <button
              type="button"
              aria-pressed={type === 'buy'}
              onClick={() => handleTypeChange('buy')}
              className={cn(
                'inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice-300',
                type === 'buy'
                  ? 'border-ice-400/40 bg-ice-400/[0.12] text-ice-200'
                  : 'border-white/[0.08] bg-white/[0.03] text-slate-400 hover:border-white/20 hover:text-slate-100',
              )}
            >
              <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
              Acheter
            </button>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <div>
              <label htmlFor={priceId} className="label-caps !tracking-[0.1em] !text-slate-400">
                Prix unitaire (platine)
              </label>
              <Input
                id={priceId}
                value={price}
                onChange={(event) => {
                  setPrice(event.target.value);
                  setPriceEdited(true);
                }}
                inputMode="numeric"
                autoComplete="off"
                invalid={!priceValid}
                className="mt-1.5 h-9 font-mono text-xs"
                aria-describedby={`${priceId}-hint`}
              />
            </div>
            <div>
              <label htmlFor={quantityId} className="label-caps !tracking-[0.1em] !text-slate-400">
                Quantité
              </label>
              <Input
                id={quantityId}
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                inputMode="numeric"
                autoComplete="off"
                invalid={!quantityValid}
                className="mt-1.5 h-9 font-mono text-xs"
              />
            </div>
          </div>

          {maxRank !== undefined && (
            <div>
              <label htmlFor={rankId} className="label-caps !tracking-[0.1em] !text-slate-400">
                Rang de l’objet
              </label>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5" role="group" aria-label="Choisir le rang de l’annonce">
                {Array.from({ length: maxRank + 1 }, (_, value) => value).map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={rank === value}
                    onClick={() => setRank(value)}
                    className={cn(
                      'h-7 min-w-7 rounded-lg border px-2 font-mono text-[11px] font-medium transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-300',
                      rank === value
                        ? 'border-gold-300/50 bg-gradient-to-br from-gold-300 to-gold-500 text-abyss-950'
                        : 'border-white/[0.08] bg-white/[0.03] text-slate-400 hover:border-white/20 hover:text-slate-100',
                    )}
                  >
                    {value}
                  </button>
                ))}
              </div>
              <input id={rankId} type="hidden" value={rank} readOnly />
            </div>
          )}

          <div className="rounded-xl border border-white/[0.06] bg-black/20 px-3 py-2.5 text-[11px] leading-relaxed text-slate-400">
            <div className="flex items-center justify-between gap-2">
              <span>Total de l’annonce</span>
              <span className="font-mono text-xs font-semibold text-slate-100">
                {priceValid && quantityValid ? `${formatNumber(total)} p` : '—'}
              </span>
            </div>
            {type === 'sell' ? (
              <div className="mt-1 flex items-center justify-between gap-2">
                <span title="Crédits à payer en recevant le platine : 500 par platine.">
                  Taxe crédits indicative
                </span>
                <span className="font-mono text-[11px] text-slate-300">
                  {priceValid && quantityValid ? `${formatNumber(total * 500)} crédits` : '—'}
                </span>
              </div>
            ) : (
              <p className="mt-1 text-slate-400">
                En achetant, vous recevez l’objet et payez sa taxe d’échange en crédits.
              </p>
            )}
            {bulkTradable && (
              <p className="mt-1 text-slate-400">Objet vendu par lots : 1 unité par échange.</p>
            )}
          </div>

          {!valid && (
            <p className="text-[11px] text-coral-400" role="alert" aria-live="polite">
              Prix : 1 à 900 000 p · Quantité : 1 à 9 999.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex max-w-[230px] items-start gap-1.5 text-[10.5px] leading-snug text-slate-400">
              <Info className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
              Votre annonce apparaît immédiatement sur Warframe Market. 3 annonces visibles maximum par
              objet ; sous-cotez de 1 p pour passer devant.
            </p>
            <Button
              type="submit"
              size="sm"
              variant={type === 'buy' ? 'ice' : 'primary'}
              loading={submitting}
              disabled={!valid || submitting}
              className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-300"
            >
              Publier l’annonce
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}

export default OrderTicket;
