import { useState } from 'react';
import { BookOpen, CheckCircle2, Coins, Trash2, TrendingUp, Wallet } from 'lucide-react';
import { Badge, Button, Card, EmptyState } from '@/components/ui';
import { cn, formatNumber, formatRelative } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { summarizeJournal } from './traderModel';

export interface TradeJournalProps {
  className?: string;
}

function formatPercentValue(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return `${value.toFixed(1).replace('.', ',')} %`;
}

/** Journal local des achats et reventes, avec synthèse des profits. */
export function TradeJournal({ className }: TradeJournalProps) {
  const entries = useAppStore((state) => state.tradeJournal);
  const markJournalEntrySold = useAppStore((state) => state.markJournalEntrySold);
  const removeJournalEntry = useAppStore((state) => state.removeJournalEntry);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const summary = summarizeJournal(entries);
  const visible = entries.slice(0, 50);

  const tiles: Array<{
    label: string;
    value: string;
    hint: string;
    icon: React.ReactNode;
    tone: string;
  }> = [
    {
      label: 'Investi',
      value: `${formatNumber(summary.invested)} p`,
      hint: `${formatNumber(summary.count)} trade${summary.count > 1 ? 's' : ''}`,
      icon: <Wallet className="h-3.5 w-3.5 text-gold-300" aria-hidden="true" />,
      tone: 'text-slate-100',
    },
    {
      label: 'Profit réalisé',
      value: `${summary.realizedProfit > 0 ? '+' : ''}${formatNumber(summary.realizedProfit)} p`,
      hint: `${formatNumber(summary.soldCount)} vente${summary.soldCount > 1 ? 's' : ''} clôturée${summary.soldCount > 1 ? 's' : ''}`,
      icon: <Coins className="h-3.5 w-3.5 text-mint-300" aria-hidden="true" />,
      tone:
        summary.soldCount === 0
          ? 'text-slate-400'
          : summary.realizedProfit >= 0
            ? 'text-mint-300'
            : 'text-coral-400',
    },
    {
      label: 'Profit total prévu',
      value: `${summary.projectedProfit > 0 ? '+' : ''}${formatNumber(summary.projectedProfit)} p`,
      hint: `${formatNumber(summary.openCount)} en attente · ${formatNumber(summary.soldCount)} clôturée${summary.soldCount > 1 ? 's' : ''}`,
      icon: <TrendingUp className="h-3.5 w-3.5 text-ice-300" aria-hidden="true" />,
      tone: summary.projectedProfit >= 0 ? 'text-slate-100' : 'text-coral-400',
    },
    {
      label: 'Marge réalisée',
      value: formatPercentValue(summary.marginPercent),
      hint: summary.bestTrade
        ? `Meilleure vente : ${summary.bestTrade.name} (${summary.bestTrade.profit >= 0 ? '+' : ''}${formatNumber(summary.bestTrade.profit)} p)`
        : 'Aucune vente clôturée',
      icon: <BookOpen className="h-3.5 w-3.5 text-violet-300" aria-hidden="true" />,
      tone: 'text-slate-100',
    },
  ];

  return (
    <Card className={cn('overflow-hidden p-0', className)} aria-label="Journal de trades">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-ice-400/20 bg-ice-400/[0.08] text-ice-300">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-sm font-semibold text-slate-100">Journal de trades</h3>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {summary.count > 0
                ? `${formatNumber(summary.count)} trade${summary.count > 1 ? 's' : ''} enregistré${summary.count > 1 ? 's' : ''} localement`
                : 'Suivi local de vos achats et reventes'}
            </p>
          </div>
        </div>
        <Badge tone={summary.count > 0 ? 'ice' : 'neutral'}>
          {formatNumber(summary.count)} entrée{summary.count > 1 ? 's' : ''}
        </Badge>
      </header>

      {entries.length === 0 ? (
        <div className="p-5">
          <EmptyState
            compact
            icon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
            title="Aucun trade enregistré"
            description="Utilisez le calculateur pour suivre vos achats et reventes."
          />
        </div>
      ) : (
        <div className="space-y-4 p-5">
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            {tiles.map((tile) => (
              <div key={tile.label} className="panel-soft p-3">
                <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.08em] text-slate-400">
                  {tile.icon}
                  {tile.label}
                </p>
                <p className={cn('mt-1.5 font-mono text-sm font-semibold leading-tight', tile.tone)}>
                  {tile.value}
                </p>
                <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-slate-400">{tile.hint}</p>
              </div>
            ))}
          </div>

          <ul className="scroll-thin max-h-[460px] space-y-1.5 overflow-y-auto pr-0.5" aria-label="Entrées du journal">
            {visible.map((entry) => {
              const profit = (entry.sellPrice - entry.buyPrice) * entry.quantity;
              const sold = entry.status === 'sold';
              const confirming = confirmId === entry.id;
              return (
                <li
                  key={entry.id}
                  className="flex flex-col gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.025] px-3.5 py-3 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-xs font-medium text-slate-100" title={entry.name}>
                        {entry.name}
                      </p>
                      <Badge tone={sold ? 'mint' : 'gold'}>{sold ? 'Vendue' : 'Ouvert'}</Badge>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Acheté {formatNumber(entry.buyPrice)} p × {formatNumber(entry.quantity)} → visé{' '}
                      {formatNumber(entry.sellPrice)} p × {formatNumber(entry.quantity)}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-400">
                      {formatRelative(new Date(entry.createdAt).toISOString())}
                      {sold && entry.soldAt
                        ? ` · vendue ${formatRelative(new Date(entry.soldAt).toISOString())}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 sm:justify-end">
                    <p
                      className={cn(
                        'w-[86px] shrink-0 text-right font-mono text-sm font-semibold',
                        profit > 0 ? 'text-mint-300' : profit < 0 ? 'text-coral-400' : 'text-slate-400',
                      )}
                      title="Profit projeté ou réalisé sur ce trade"
                    >
                      {profit > 0 ? '+' : ''}
                      {formatNumber(profit)} p
                      <span className="block text-[10px] font-normal text-slate-400">
                        {sold ? 'réalisé' : 'projeté'}
                      </span>
                    </p>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {!sold && (
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                          onClick={() => markJournalEntrySold(entry.id)}
                          title="Marquer ce trade comme vendu au prix visé"
                        >
                          <span className="hidden sm:inline">Marquer vendue</span>
                          <span className="sm:hidden">Vendue</span>
                        </Button>
                      )}
                      {confirming ? (
                        <>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => {
                              removeJournalEntry(entry.id);
                              setConfirmId(null);
                            }}
                          >
                            Confirmer
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setConfirmId(null)}>
                            Annuler
                          </Button>
                        </>
                      ) : (
                        <Button
                          size="iconSm"
                          variant="ghost"
                          className="text-slate-400 hover:text-coral-400"
                          aria-label={`Supprimer ${entry.name} du journal`}
                          title="Supprimer"
                          icon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                          onClick={() => setConfirmId(entry.id)}
                        />
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {entries.length > visible.length && (
            <p className="text-center text-[11px] text-slate-400">
              + {formatNumber(entries.length - visible.length)} autre
              {entries.length - visible.length > 1 ? 's' : ''} entrée
              {entries.length - visible.length > 1 ? 's' : ''} non affichée
              {entries.length - visible.length > 1 ? 's' : ''}.
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

export default TradeJournal;
