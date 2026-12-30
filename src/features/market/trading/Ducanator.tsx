import { useMemo, useState } from 'react';
import { ArrowLeftRight, Gem, Info, Scale, Target } from 'lucide-react';
import { Badge, Card, Input, type BadgeTone } from '@/components/ui';
import { cn, formatNumber } from '@/lib/utils';
import {
  DEFAULT_DUCATS_PER_PLATINUM,
  convertDucats,
  evaluateDucatRatio,
  planDucatGoal,
} from './ducatModel';

export interface DucanatorProps {
  className?: string;
}

type VerdictKey = 'excellent' | 'bon' | 'correct' | 'faible' | 'incomplet';

const VERDICT_META: Record<VerdictKey, { tone: BadgeTone; panel: string }> = {
  excellent: { tone: 'gold', panel: 'border-gold-400/25 bg-gold-400/[0.06]' },
  bon: { tone: 'mint', panel: 'border-mint-400/25 bg-mint-400/[0.06]' },
  correct: { tone: 'ice', panel: 'border-ice-400/25 bg-ice-400/[0.05]' },
  faible: { tone: 'neutral', panel: 'border-white/[0.08] bg-white/[0.025]' },
  incomplet: { tone: 'neutral', panel: 'border-white/[0.08] bg-white/[0.025]' },
};

const MIN_RATE = 5;
const MAX_RATE = 20;

const GOAL_PRESETS = [280, 350, 500, 1000] as const;
const DUCAT_BENCHMARKS = [15, 25, 45, 65, 100] as const;

const FIELD_LABEL = 'mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-slate-400';

function parseAmount(value: string): number | null {
  const clean = value.replace(/\s/g, '').replace(',', '.').trim();
  if (!clean) return null;
  const parsed = Number(clean);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/** Arrondi à 2 décimales, sans zéros inutiles, virgule française. */
function formatAmount(value: number | null | undefined, maxDigits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '';
  const factor = 10 ** maxDigits;
  const rounded = Math.round(value * factor) / factor;
  return String(rounded).replace('.', ',');
}

function clampRate(value: number): number {
  return Math.min(MAX_RATE, Math.max(MIN_RATE, value));
}

function GoalTile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-white/[0.06] bg-black/20 px-3 py-2.5">
      <p className="text-[10px] uppercase leading-tight tracking-[0.08em] text-slate-400">{label}</p>
      <p className="mt-1 font-mono text-sm font-semibold text-slate-100">{value}</p>
      {hint && <p className="mt-0.5 text-[10px] leading-snug text-slate-400">{hint}</p>}
    </div>
  );
}

/**
 * Ducanator : convertisseur ducats ↔ platine, planificateur d'objectif ducats
 * et repères de valeur des pièces Prime. Aucun appel réseau : calculs locaux.
 */
export function Ducanator({ className }: DucanatorProps) {
  const [rateText, setRateText] = useState<string>(String(DEFAULT_DUCATS_PER_PLATINUM));
  const [ducatsText, setDucatsText] = useState('100');
  const [platinumText, setPlatinumText] = useState(() =>
    formatAmount(convertDucats({ mode: 'ducats-to-platinum', amount: 100, rate: DEFAULT_DUCATS_PER_PLATINUM })),
  );
  const [driver, setDriver] = useState<'ducats' | 'platinum'>('ducats');

  const [targetText, setTargetText] = useState('350');
  const [pricePerPartText, setPricePerPartText] = useState('5');
  const [ducatsPerPartText, setDucatsPerPartText] = useState('45');

  const parsedRate = parseAmount(rateText);
  const rate =
    parsedRate !== null && parsedRate > 0 ? clampRate(parsedRate) : DEFAULT_DUCATS_PER_PLATINUM;

  const ducatsValue = parseAmount(ducatsText);
  const platinumValue = parseAmount(platinumText);

  const ratio = useMemo(
    () => evaluateDucatRatio({ ducats: ducatsValue, price: platinumValue, threshold: rate }),
    [ducatsValue, platinumValue, rate],
  );

  const targetValue = parseAmount(targetText);
  const pricePerPart = parseAmount(pricePerPartText);
  const ducatsPerPart = parseAmount(ducatsPerPartText);

  const plan = useMemo(
    () =>
      planDucatGoal({
        targetDucats: targetValue ?? 0,
        pricePerPart: pricePerPart ?? 0,
        ducatsPerPart: ducatsPerPart ?? 0,
      }),
    [ducatsPerPart, pricePerPart, targetValue],
  );

  const partRatio = useMemo(
    () => evaluateDucatRatio({ ducats: ducatsPerPart, price: pricePerPart, threshold: rate }),
    [ducatsPerPart, pricePerPart, rate],
  );

  const syncFromDriver = (nextRate: number) => {
    if (driver === 'ducats') {
      if (ducatsValue === null) return;
      setPlatinumText(
        formatAmount(convertDucats({ mode: 'ducats-to-platinum', amount: ducatsValue, rate: nextRate })),
      );
    } else {
      if (platinumValue === null) return;
      setDucatsText(
        formatAmount(convertDucats({ mode: 'platinum-to-ducats', amount: platinumValue, rate: nextRate })),
      );
    }
  };

  const handleRateChange = (raw: string) => {
    setRateText(raw);
    const parsed = parseAmount(raw);
    const nextRate =
      parsed !== null && parsed > 0 ? clampRate(parsed) : DEFAULT_DUCATS_PER_PLATINUM;
    syncFromDriver(nextRate);
  };

  const handleDucatsChange = (raw: string) => {
    setDucatsText(raw);
    setDriver('ducats');
    const amount = parseAmount(raw);
    setPlatinumText(
      amount === null
        ? ''
        : formatAmount(convertDucats({ mode: 'ducats-to-platinum', amount, rate })),
    );
  };

  const handlePlatinumChange = (raw: string) => {
    setPlatinumText(raw);
    setDriver('platinum');
    const amount = parseAmount(raw);
    setDucatsText(
      amount === null
        ? ''
        : formatAmount(convertDucats({ mode: 'platinum-to-ducats', amount, rate })),
    );
  };

  const verdictMeta = VERDICT_META[ratio.verdict as VerdictKey] ?? VERDICT_META.incomplet;
  const partVerdictMeta = VERDICT_META[partRatio.verdict as VerdictKey] ?? VERDICT_META.incomplet;

  return (
    <Card className={cn('overflow-hidden p-0', className)} aria-label="Ducanator">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gold-400/20 bg-gold-400/[0.08] text-gold-300">
            <Scale className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-base font-semibold text-slate-100">Ducanator</h3>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
              Convertissez ducats et platine, fixez un objectif et comparez les repères de Baro
              Ki’Teer.
            </p>
          </div>
        </div>
        <Badge tone="gold">{formatAmount(rate)} ducats / p</Badge>
      </header>

      <div className="grid gap-4 p-5 lg:grid-cols-2">
        {/* Colonne gauche : seuil de référence + convertisseur */}
        <div className="space-y-4">
          <section className="panel-soft p-4" aria-label="Conversion ducats et platine">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-[160px] flex-1">
                <label htmlFor="duc-rate" className={FIELD_LABEL}>
                  Seuil de référence (ducats / platine)
                </label>
                <Input
                  id="duc-rate"
                  value={rateText}
                  onChange={(event) => handleRateChange(event.target.value)}
                  onBlur={() => setRateText(formatAmount(rate))}
                  inputMode="decimal"
                  placeholder="10"
                  autoComplete="off"
                  aria-describedby="duc-rate-hint"
                />
              </div>
              <p id="duc-rate-hint" className="text-[11px] leading-relaxed text-slate-400">
                1 p = <span className="font-mono font-semibold text-gold-300">{formatAmount(rate)}</span>{' '}
                ducats
                <br />
                1 ducat ≈{' '}
                <span className="font-mono font-semibold text-slate-300">
                  {formatAmount(1 / rate, 3)}
                </span>{' '}
                p · seuil 5 à 20
              </p>
            </div>

            <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
              <div>
                <label htmlFor="duc-ducats" className={FIELD_LABEL}>
                  Ducats
                </label>
                <Input
                  id="duc-ducats"
                  value={ducatsText}
                  onChange={(event) => handleDucatsChange(event.target.value)}
                  inputMode="decimal"
                  placeholder="0"
                  autoComplete="off"
                />
              </div>
              <span
                className="mb-1 flex h-10 w-8 items-center justify-center text-slate-400"
                aria-hidden="true"
                title="Conversion bidirectionnelle"
              >
                <ArrowLeftRight className="h-4 w-4" />
              </span>
              <div>
                <label htmlFor="duc-platinum" className={FIELD_LABEL}>
                  Platine
                </label>
                <Input
                  id="duc-platinum"
                  value={platinumText}
                  onChange={(event) => handlePlatinumChange(event.target.value)}
                  inputMode="decimal"
                  placeholder="0"
                  autoComplete="off"
                />
              </div>
            </div>

            {ratio.valid ? (
              <div
                className={cn(
                  'mt-4 rounded-xl border p-3.5 transition-colors',
                  verdictMeta.panel,
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-display text-sm font-semibold text-slate-100">
                    {formatAmount(ratio.ducatsPerPlatinum)} ducats par platine
                  </p>
                  <Badge tone={verdictMeta.tone}>{ratio.label}</Badge>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-400">
                  {formatAmount(platinumValue)} p = {formatAmount(ducatsValue)} ducats ·{' '}
                  {formatAmount(ratio.platinumPerDucat, 3)} p par ducat
                </p>
                <p className="mt-2 text-[11px] leading-relaxed text-slate-400">{ratio.advice}</p>
              </div>
            ) : (
              <p className="mt-4 text-[11px] leading-relaxed text-slate-400">{ratio.advice}</p>
            )}
          </section>

          <section className="panel-soft p-4" aria-label="Repères pièces Prime">
            <div className="flex items-center gap-2">
              <Gem className="h-3.5 w-3.5 text-gold-300" aria-hidden="true" />
              <h4 className="font-display text-sm font-semibold text-slate-100">
                Repères pièces Prime
              </h4>
            </div>
            <div className="scroll-thin mt-2.5 overflow-x-auto">
              <table className="w-full min-w-[260px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] text-[10px] uppercase tracking-[0.12em] text-slate-400">
                    <th scope="col" className="py-2 pr-3 font-medium">
                      Ducats
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">
                      Platine équivalent
                    </th>
                    <th
                      scope="col"
                      className="py-2 pl-3 text-right font-medium"
                      title="Prix maximal à payer pour rester dans votre seuil"
                    >
                      Prix plafond
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {DUCAT_BENCHMARKS.map((ducats) => {
                    const equivalent = convertDucats({
                      mode: 'ducats-to-platinum',
                      amount: ducats,
                      rate,
                    });
                    const ceiling = Math.floor(ducats / rate);
                    return (
                      <tr
                        key={ducats}
                        className="border-b border-white/[0.04] last:border-0"
                      >
                        <td className="py-2 pr-3 font-mono text-slate-200">
                          {formatNumber(ducats)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-gold-300">
                          {equivalent !== null ? `${formatAmount(equivalent, 3)} p` : '—'}
                        </td>
                        <td
                          className="whitespace-nowrap py-2 pl-3 text-right font-mono text-slate-300"
                          title={`Prix maximal à payer pour rester à ${formatAmount(rate)} ducats par platine`}
                        >
                          {ceiling > 0 ? `${formatNumber(ceiling)} p` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
              « Prix plafond » : prix maximal à payer pour rester dans votre seuil de{' '}
              {formatAmount(rate)} ducats par platine.
            </p>
          </section>
        </div>

        {/* Colonne droite : objectif ducats */}
        <section className="panel-soft flex flex-col p-4" aria-label="Objectif ducats">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Target className="h-3.5 w-3.5 text-gold-300" aria-hidden="true" />
              <h4 className="font-display text-sm font-semibold text-slate-100">Objectif ducats</h4>
            </div>
            {plan.valid && partRatio.valid && (
              <Badge tone={partVerdictMeta.tone}>{partRatio.label}</Badge>
            )}
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
            Combien de pièces acheter et à quel prix pour atteindre un achat chez Baro Ki’Teer.
          </p>

          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Objectifs rapides en ducats">
            {GOAL_PRESETS.map((preset) => {
              const active = targetValue === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTargetText(String(preset))}
                  className={cn(
                    'h-7 rounded-lg border px-2.5 text-[11px] font-medium transition-all',
                    active
                      ? 'border-gold-300/50 bg-gradient-to-br from-gold-300 to-gold-500 text-abyss-950'
                      : 'border-white/[0.08] bg-white/[0.03] text-slate-400 hover:border-white/20 hover:text-slate-100',
                  )}
                >
                  {formatNumber(preset)} ducats
                </button>
              );
            })}
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div>
              <label htmlFor="duc-goal" className={FIELD_LABEL}>
                Objectif (ducats)
              </label>
              <Input
                id="duc-goal"
                value={targetText}
                onChange={(event) => setTargetText(event.target.value)}
                inputMode="decimal"
                placeholder="350"
                autoComplete="off"
              />
            </div>
            <div>
              <label htmlFor="duc-part-price" className={FIELD_LABEL}>
                Prix par pièce (p)
              </label>
              <Input
                id="duc-part-price"
                value={pricePerPartText}
                onChange={(event) => setPricePerPartText(event.target.value)}
                inputMode="decimal"
                placeholder="5"
                autoComplete="off"
              />
            </div>
            <div>
              <label htmlFor="duc-part-ducats" className={FIELD_LABEL}>
                Ducats par pièce
              </label>
              <Input
                id="duc-part-ducats"
                value={ducatsPerPartText}
                onChange={(event) => setDucatsPerPartText(event.target.value)}
                inputMode="decimal"
                placeholder="45"
                autoComplete="off"
              />
            </div>
          </div>

          {plan.valid ? (
            <>
              <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <GoalTile
                  label="Pièces à acheter"
                  value={formatNumber(plan.partsNeeded)}
                  hint={
                    ducatsPerPart !== null
                      ? `${formatAmount(ducatsPerPart)} ducats par pièce`
                      : undefined
                  }
                />
                <GoalTile
                  label="Coût total"
                  value={`${formatNumber(plan.totalCost)} p`}
                  hint={pricePerPart !== null ? `${formatAmount(pricePerPart)} p par pièce` : undefined}
                />
                <GoalTile
                  label="Ducats obtenus"
                  value={formatNumber(plan.effectiveDucats)}
                  hint={
                    plan.leftoverDucats > 0
                      ? `+${formatNumber(plan.leftoverDucats)} en surplus`
                      : 'Objectif exact'
                  }
                />
                <GoalTile
                  label="Ratio"
                  value={
                    plan.ducatsPerPlatinum !== null
                      ? `${formatAmount(plan.ducatsPerPlatinum)} d/p`
                      : '—'
                  }
                  hint={partRatio.valid ? partRatio.label : undefined}
                />
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-slate-400">{plan.advice}</p>
            </>
          ) : (
            <p className="mt-3 text-[11px] leading-relaxed text-slate-400">{plan.advice}</p>
          )}

          <p className="mt-3 flex items-start gap-1.5 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[10.5px] leading-snug text-slate-400">
            <Info className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
            <span>
              Les ducats s’obtiennent à la borne Void Relic de votre Orbiteur, en convertissant des
              pièces Prime. Achetez les pièces sur Warframe Market, puis convertissez-les en ducats.
            </span>
          </p>
        </section>
      </div>

      <footer className="flex items-start gap-1.5 border-t border-white/[0.06] px-5 py-3 text-[11px] leading-relaxed text-slate-400">
        <Info className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
        <p>
          Repère : 1 platine = {formatAmount(rate)} ducats. Les pièces Prime valent 15, 25, 45, 65 ou
          100 ducats. Les ratios réels des annonces récentes vont souvent de 3 à 22 ducats par
          platine : comparez-les à votre seuil avant d’acheter.
        </p>
      </footer>
    </Card>
  );
}

export default Ducanator;
