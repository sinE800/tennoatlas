import { Copy, ShoppingCart, Tag, UserRound } from 'lucide-react';
import { Badge, Button, type BadgeTone } from '@/components/ui';
import type { MarketOrder } from '@/lib/types';
import { cn, formatNumber } from '@/lib/utils';
import { buildBuyWhisper, buildSellWhisper } from './marketApi';

export interface OrderListProps {
  side: 'sell' | 'buy';
  orders: MarketOrder[];
  itemName: string;
  onCopy: (message: string, toast: string) => void;
}

interface StatusInfo {
  label: string;
  tone: BadgeTone;
  dotClass: string;
}

function statusInfo(status?: string): StatusInfo {
  switch (status) {
    case 'ingame':
      return { label: 'En jeu', tone: 'mint', dotClass: 'bg-mint-400' };
    case 'online':
      return { label: 'En ligne', tone: 'ice', dotClass: 'bg-ice-400' };
    default:
      return { label: 'Hors ligne', tone: 'neutral', dotClass: 'bg-slate-500' };
  }
}

/** Liste des meilleurs ordres (vendeurs ou acheteurs) avec message /w prêt à copier. */
export function OrderList({ side, orders, itemName, onCopy }: OrderListProps) {
  const isSell = side === 'sell';
  const sorted = [...orders].sort((a, b) =>
    isSell ? a.platinum - b.platinum : b.platinum - a.platinum,
  );

  return (
    <section className="panel-soft flex flex-col overflow-hidden" aria-label={isSell ? 'Offres de vente' : 'Offres d’achat'}>
      <header className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-3.5 py-3">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'flex h-7 w-7 items-center justify-center rounded-lg border',
              isSell
                ? 'border-gold-400/20 bg-gold-400/10 text-gold-300'
                : 'border-ice-400/20 bg-ice-400/10 text-ice-300',
            )}
          >
            {isSell ? <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" /> : <Tag className="h-3.5 w-3.5" aria-hidden="true" />}
          </span>
          <div>
            <h4 className="font-display text-xs font-semibold text-slate-100">
              {isSell ? 'Vendeurs' : 'Acheteurs'}
            </h4>
            <p className="text-[10px] text-slate-500">
              {isSell ? 'Prix les plus bas' : 'Prix les plus élevés'}
            </p>
          </div>
        </div>
        <Badge tone={isSell ? 'gold' : 'ice'}>{orders.length} en ligne</Badge>
      </header>

      {sorted.length === 0 ? (
        <div className="flex flex-col items-center gap-1.5 px-4 py-6 text-center">
          <UserRound className="h-5 w-5 text-slate-600" aria-hidden="true" />
          <p className="text-xs text-slate-400">
            {isSell ? 'Aucun vendeur en ligne pour ce rang.' : 'Aucun acheteur en ligne pour ce rang.'}
          </p>
        </div>
      ) : (
        <ul className="scroll-thin max-h-[290px] space-y-1.5 overflow-y-auto p-2">
          {sorted.map((order) => {
            const seller = order.user?.ingameName?.trim() || 'Joueur inconnu';
            const status = statusInfo(order.user?.status);
            const whisper = isSell
              ? buildBuyWhisper(seller, itemName, order.platinum)
              : buildSellWhisper(seller, itemName, order.platinum);
            return (
              <li
                key={order.id}
                className="flex items-center gap-2.5 rounded-xl border border-transparent bg-white/[0.025] px-2.5 py-2 transition-colors hover:border-white/[0.08] hover:bg-white/[0.045]"
              >
                <div className="w-[58px] shrink-0">
                  <p
                    className={cn(
                      'font-mono text-sm font-semibold leading-tight',
                      isSell ? 'text-gold-300' : 'text-ice-300',
                    )}
                  >
                    {formatNumber(order.platinum)}
                    <span className="ml-0.5 text-[10px] font-normal text-slate-500">p</span>
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] text-slate-500">×{formatNumber(order.quantity)}</p>
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-slate-100" title={seller}>
                    {seller}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] leading-none text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <span className={cn('h-1.5 w-1.5 rounded-full', status.dotClass)} aria-hidden="true" />
                      {status.label}
                    </span>
                    {typeof order.user?.reputation === 'number' && (
                      <span title="Réputation Warframe Market">Rép. {formatNumber(order.user.reputation)}</span>
                    )}
                    {typeof order.rank === 'number' && <span>Rang {order.rank}</span>}
                  </div>
                </div>

                <Button
                  size="iconSm"
                  variant="ghost"
                  className="text-slate-400 hover:text-gold-200"
                  aria-label={`Copier le message /w pour ${seller} (${order.platinum} platinium)`}
                  title={whisper}
                  onClick={() => onCopy(whisper, `Message copié pour ${seller}.`)}
                  icon={<Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
