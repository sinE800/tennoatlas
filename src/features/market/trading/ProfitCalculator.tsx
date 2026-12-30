import { useMemo, useState } from 'react';
import { AlertTriangle, BookPlus, Calculator, Coins, Percent, Target, TrendingUp } from 'lucide-react';
import { Badge, Button, Card, Input, type BadgeTone } from '@/components/ui';
import { cn, formatNumber } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { evaluateFlip, type FlipEvaluation, type TradeVerdict } from './traderModel';

export interface ProfitCalculatorProps {
  onNotify: (message: string, tone?: 'success' | 'error') => void;
  className?: string;
}

const VERDICT_META: Record<TradeVerdict, { label: string; tone: BadgeTone; bar: string; text: string }> = {
  excellent: { label: 'Excellent', tone: 'mint', bar: 'from-mint-500 to-mint-300', text: 'text-mint-300' },
  bon: { label: 'Bon', tone: 'ice', bar: 'from-ice-500 to-ice-300', text: 'text-ice-300' },
  moyen: { label: 'Moyen', tone: 'gold', bar: 'from-gold-500 to-gold-300', text: 'text-gold-300' },
  faible: { label: 'Faible', tone: 'neutral', bar: 'from-slate-600 to-slate-400', text: 'text-slate-300' },
  perte: { label: 'Perte', tone: 'coral', bar: 'from-coral-500 to-coral-400', text: 'text-coral-400' },
  incomplet: { label: 'Incomplet', tone: 'neutral', bar: 'from-slate-700 to-slate-600', text: 'text-slate-400' },
};

function parseNumber(value: string): number | null {
  const clean = value.replace(',', '.').trim();
  if (!clean) return null;
  const parsed = Number(clean);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatPercentValue(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return `${value.toFixed(1).replace('.', ',')} %`;
}

function formatSignedPlatinum(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  const sign = rounded > 0 ? '+' : '';
  return `${sign}${formatNumber(rounded)} p`;
}

const FIELD_LABEL = 'mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-slate-400';

/** Calculateur d'achat-revente : profit, marge, taxe en crédits et ajout au journal. */
export function ProfitCalculator({ onNotify, className }: ProfitCalculatorProps) {
  const addJournalEntry = useAppStore((state) => state.addJournalEntry);

  const [itemName, setItemName] = useState('');
  const [buyPrice, setBuyPrice] = useState('');
  const [resalePrice, setResalePrice] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [masteryRank, setMasteryRank] = useState('');
  const [median48h, setMedian48h] = useState('');
  const [bestAsk, setBestAsk] = useState('');
  const [bestBid, setBestBid] = useState('');
  const [volume48h, setVolume48h] = useState('');

  const evaluation: FlipEvaluation = useMemo(() => {
    const buy = parseNumber(buyPrice) ?? 0;
    const resale = parseNumber(resalePrice) ?? 0;
    const qty = parseNumber(quantity) ?? 1;
    const rank = parseNumber(masteryRank);
    const volume = parseNumber(volume48h);
    return evaluateFlip({
      buyPrice: buy,
      resalePrice: resale,
      quantity: qty,
      bestAsk: parseNumber(bestAsk),
      bestBid: parseNumber(bestBid),
      median48h: parseNumber(median48h),
      volume48h: volume !== null ? volume : undefined,
      masteryRank: rank !== null ? Math.max(0, Math.round(rank)) : undefined,
    });
  }, [bestAsk, bestBid, buyPrice, masteryRank, median48h, quantity, resalePrice, volume48h]);

  const meta = VERDICT_META[evaluation.verdict];
  const positive = evaluation.valid && evaluation.profit > 0;

  const handleAddToJournal = () => {
    const name = itemName.trim();
    if (!name) {
      onNotify('Indiquez le nom de l’objet.', 'error');
      return;
    }
    if (!evaluation.valid) {
      onNotify('Renseignez un prix d’achat et un prix de revente valides.', 'error');
      return;
    }
    addJournalEntry({
      name,
      buyPrice: evaluation.buyPrice,
      sellPrice: evaluation.resalePrice,
      quantity: evaluation.quantity,
    });
    onNotify(
      `Trade ajouté au journal : ${name} (${formatSignedPlatinum(evaluation.profit)} projetés).`,
    );
    setItemName('');
  };

  return (
    <Card className={cn('overflow-hidden p-0', className)} aria-label="Calculateur achat-revente">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gold-400/20 bg-gold-400/[0.08] text-gold-300">
            <Calculator className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-sm font-semibold text-slate-100">Calculateur achat-revente</h3>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
              Estimez votre profit en platine, votre marge et la taxe en crédits avant d’acheter.
            </p>
          </div>
        </div>
        <Badge tone={meta.tone}>{meta.label}</Badge>
      </header>

      <div className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        {/* Saisie */}
        <div className="space-y-4">
          <div>
            <label htmlFor="calc-name" className={FIELD_LABEL}>
              Objet
            </label>
            <Input
              id="calc-name"
              value={itemName}
              onChange={(event) => setItemName(event.target.value)}
              placeholder="Ex. Ash Prime Set"
              maxLength={120}
              autoComplete="off"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="calc-buy" className={FIELD_LABEL}>
                Prix d’achat (p)
              </label>
              <Input
                id="calc-buy"
                value={buyPrice}
                onChange={(event) => setBuyPrice(event.target.value)}
                placeholder="45"
                inputMode="decimal"
                autoComplete="off"
              />
            </div>
            <div>
              <label htmlFor="calc-sell" className={FIELD_LABEL}>
                Revente visée (p)
              </label>
              <Input
                id="calc-sell"
                value={resalePrice}
                onChange={(event) => setResalePrice(event.target.value)}
                placeholder="60"
                inputMode="decimal"
                autoComplete="off"
              />
            </div>
            <div>
              <label htmlFor="calc-qty" className={FIELD_LABEL}>
                Quantité
              </label>
              <Input
                id="calc-qty"
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                placeholder="1"
                inputMode="numeric"
                autoComplete="off"
              />
            </div>
            <div>
              <label htmlFor="calc-mr" className={FIELD_LABEL}>
                Rang de maîtrise
              </label>
              <Input
                id="calc-mr"
                value={masteryRank}
                onChange={(event) => setMasteryRank(event.target.value)}
                placeholder="Optionnel"
                inputMode="numeric"
                autoComplete="off"
              />
            </div>
          </div>

          <details className="group rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5">
            <summary className="cursor-pointer select-none text-xs font-medium text-slate-300 transition-colors hover:text-slate-100">
              Données du marché (optionnel)
            </summary>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
              Copiez la médiane 48 h et le volume depuis la fiche de l’objet pour affiner le score.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="calc-median" className={FIELD_LABEL}>
                  Médiane 48 h (p)
                </label>
                <Input
                  id="calc-median"
                  value={median48h}
                  onChange={(event) => setMedian48h(event.target.value)}
                  placeholder="55"
                  inputMode="decimal"
                  autoComplete="off"
                />
              </div>
              <div>
                <label htmlFor="calc-volume" className={FIELD_LABEL}>
                  Volume 48 h
                </label>
                <Input
                  id="calc-volume"
                  value={volume48h}
                  onChange={(event) => setVolume48h(event.target.value)}
                  placeholder="120"
                  inputMode="numeric"
                  autoComplete="off"
                />
              </div>
              <div>
                <label htmlFor="calc-ask" className={FIELD_LABEL}>
                  Vendeur le moins cher
                </label>
                <Input
                  id="calc-ask"
                  value={bestAsk}
                  onChange={(event) => setBestAsk(event.target.value)}
                  placeholder="52"
                  inputMode="decimal"
                  autoComplete="off"
                />
              </div>
              <div>
                <label htmlFor="calc-bid" className={FIELD_LABEL}>
                  Acheteur le plus élevé
                </label>
                <Input
                  id="calc-bid"
                  value={bestBid}
                  onChange={(event) => setBestBid(event.target.value)}
                  placeholder="40"
                  inputMode="decimal"
                  autoComplete="off"
                />
              </div>
            </div>
          </details>
        </div>

        {/* Résultat */}
        <div className="space-y-3">
          <div
            className={cn(
              'rounded-2xl border p-4',
              positive
                ? 'border-mint-400/25 bg-mint-400/[0.06]'
                : evaluation.verdict === 'perte'
                  ? 'border-coral-400/25 bg-coral-400/[0.06]'
                  : 'border-white/[0.08] bg-white/[0.025]',
            )}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="label-caps !tracking-[0.1em] !text-slate-400">Profit projeté</p>
                <p
                  className={cn(
                    'mt-1.5 font-display text-3xl font-semibold leading-none',
                    !evaluation.valid
                      ? 'text-slate-400'
                      : positive
                        ? 'text-mint-300'
                        : 'text-coral-400',
                  )}
                >
                  {evaluation.valid ? formatSignedPlatinum(evaluation.profit) : '—'}
                </p>
                <p className="mt-2 text-[11px] text-slate-400">
                  {evaluation.valid
                    ? `${formatNumber(evaluation.quantity)} × ${formatNumber(evaluation.buyPrice)} p → ${formatNumber(evaluation.resalePrice)} p`
                    : 'Entrez un prix d’achat et une revente visée pour commencer.'}
                </p>
              </div>
              <Badge tone={meta.tone}>{meta.label}</Badge>
            </div>

            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between text-[10px] text-slate-400">
                <span>Score d’opportunité</span>
                <span className="font-mono text-slate-300">{evaluation.valid ? `${evaluation.score} / 100` : '—'}</span>
              </div>
              <div
                className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={evaluation.valid ? evaluation.score : 0}
                aria-label="Score d’opportunité"
              >
                <div
                  className={cn('h-full rounded-full bg-gradient-to-r transition-[width] duration-500', meta.bar)}
                  style={{ width: `${evaluation.valid ? evaluation.score : 0}%` }}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="panel-soft p-3">
              <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.08em] text-slate-400">
                <Percent className="h-3 w-3 text-ice-300" aria-hidden="true" />
                Marge
              </p>
              <p className="mt-1.5 font-mono text-sm font-semibold text-slate-100">
                {evaluation.valid ? formatPercentValue(evaluation.marginPercent) : '—'}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-400">du prix de vente</p>
            </div>
            <div className="panel-soft p-3">
              <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.08em] text-slate-400">
                <TrendingUp className="h-3 w-3 text-mint-300" aria-hidden="true" />
                Retour (ROI)
              </p>
              <p className="mt-1.5 font-mono text-sm font-semibold text-slate-100">
                {evaluation.valid ? formatPercentValue(evaluation.roiPercent) : '—'}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-400">sur l’investissement</p>
            </div>
            <div className="panel-soft p-3">
              <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.08em] text-slate-400">
                <Target className="h-3 w-3 text-gold-300" aria-hidden="true" />
                Par échange
              </p>
              <p className="mt-1.5 font-mono text-sm font-semibold text-slate-100">
                {evaluation.valid ? `${formatNumber(evaluation.profitPerTrade)} p` : '—'}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-400">2 échanges par unité</p>
            </div>
            <div className="panel-soft p-3">
              <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.08em] text-slate-400">
                <Coins className="h-3 w-3 text-slate-400" aria-hidden="true" />
                Taxe en crédits
              </p>
              <p className="mt-1.5 font-mono text-sm font-semibold text-slate-100">
                {evaluation.valid ? `${formatNumber(evaluation.creditTax)} cr` : '—'}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-400">500 cr par platine reçu</p>
            </div>
          </div>

          {evaluation.valid && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5 text-[11px] text-slate-400">
              <span>
                Revente conseillée :{' '}
                <span className="font-mono font-semibold text-gold-300">
                  {evaluation.suggestedSellPrice !== null ? `${formatNumber(evaluation.suggestedSellPrice)} p` : '—'}
                </span>
              </span>
              {evaluation.discountVsMedianPercent !== null && (
                <span>
                  Remise vs médiane 48 h :{' '}
                  <span className="font-mono font-semibold text-ice-300">
                    {formatPercentValue(evaluation.discountVsMedianPercent)}
                  </span>
                </span>
              )}
            </div>
          )}

          {evaluation.warnings.length > 0 && (
            <ul className="space-y-1.5">
              {evaluation.warnings.map((warning) => (
                <li key={warning} className="flex items-start gap-2 text-[11px] leading-snug text-slate-400">
                  <AlertTriangle
                    className={cn(
                      'mt-0.5 h-3.5 w-3.5 shrink-0',
                      evaluation.verdict === 'perte' ? 'text-coral-400' : 'text-gold-400/80',
                    )}
                    aria-hidden="true"
                  />
                  <span>{warning}</span>
                </li>
              ))}
            </ul>
          )}

          <Button
            variant="primary"
            size="sm"
            className="w-full"
            disabled={!evaluation.valid}
            icon={<BookPlus className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={handleAddToJournal}
          >
            Ajouter au journal
          </Button>
          <p className="text-center text-[10px] leading-snug text-slate-400">
            La taxe en crédits est séparée du profit en platine : elle ne réduit pas vos platinums, mais
            votre budget de crédits.
          </p>
        </div>
      </div>
    </Card>
  );
}

export default ProfitCalculator;
