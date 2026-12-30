import { useMemo, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  Clock,
  Coins,
  Info,
  Layers,
  Repeat,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { Badge, Card, Input, type BadgeTone } from '@/components/ui';
import { cn, formatNumber } from '@/lib/utils';
import {
  DEFAULT_PLAN_MAX_DAYS,
  simulatePlatinumGoal,
  type PlatinumGoalPlan,
} from './plannerModel';

export interface PlatinumPlannerProps {
  className?: string;
}

const FIELD_LABEL = 'mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-slate-400';

function parseNumber(value: string): number | null {
  const clean = value.replace(',', '.').trim();
  if (!clean) return null;
  const parsed = Number(clean);
  return Number.isFinite(parsed) ? parsed : null;
}

type PlanStatus = 'done' | 'reachable' | 'long' | 'infeasible';

const STATUS_META: Record<PlanStatus, { label: string; tone: BadgeTone }> = {
  done: { label: 'Objectif atteint', tone: 'mint' },
  reachable: { label: 'Réalisable', tone: 'ice' },
  long: { label: 'Trop long', tone: 'gold' },
  infeasible: { label: 'Infaisable', tone: 'coral' },
};

function statusFromPlan(plan: PlatinumGoalPlan): PlanStatus {
  if (!plan.feasible) return 'infeasible';
  if (plan.days === 0) return 'done';
  if (plan.days !== null) return 'reachable';
  return 'long';
}

function pluralDays(days: number): string {
  return days <= 1 ? `${days} jour` : `${formatNumber(days)} jours`;
}

/**
 * Planificateur d'objectif platine : estime en combien de jours atteindre un objectif
 * de profit avec un capital, une marge unitaire et un rang de maîtrise donnés.
 */
export function PlatinumPlanner({ className }: PlatinumPlannerProps) {
  const [capital, setCapital] = useState('100');
  const [targetProfit, setTargetProfit] = useState('500');
  const [unitPrice, setUnitPrice] = useState('20');
  const [marginPercent, setMarginPercent] = useState('50');
  const [masteryRank, setMasteryRank] = useState('10');

  const marginValue = parseNumber(marginPercent);
  const capitalValue = parseNumber(capital);
  const targetValue = parseNumber(targetProfit);

  const plan = useMemo<PlatinumGoalPlan>(
    () =>
      simulatePlatinumGoal({
        capital: parseNumber(capital) ?? Number.NaN,
        targetProfit: parseNumber(targetProfit) ?? Number.NaN,
        unitPrice: parseNumber(unitPrice) ?? Number.NaN,
        marginPercent: parseNumber(marginPercent) ?? Number.NaN,
        masteryRank: parseNumber(masteryRank) ?? Number.NaN,
      }),
    [capital, targetProfit, unitPrice, marginPercent, masteryRank],
  );

  const status = statusFromPlan(plan);
  const meta = STATUS_META[status];

  const daysLabel = !plan.feasible
    ? '—'
    : plan.days === null
      ? '> 10 ans'
      : pluralDays(plan.days);

  const summary = !plan.feasible
    ? 'Corrigez les paramètres pour lancer la simulation.'
    : plan.days === 0
      ? 'Votre objectif est déjà atteint : aucun échange nécessaire.'
      : plan.days === null
        ? `Avec ${formatNumber(plan.cyclesPerDay)} achat-revente${plan.cyclesPerDay > 1 ? 's' : ''} par jour et ${formatNumber(plan.profitPerUnit)} p de profit unitaire, l’objectif n’est pas atteint après ${formatNumber(DEFAULT_PLAN_MAX_DAYS)} jours.`
        : `Avec ${formatNumber(plan.cyclesPerDay)} achat-revente${plan.cyclesPerDay > 1 ? 's' : ''} par jour à ${formatNumber(plan.profitPerUnit)} p de profit, vous atteignez ${formatNumber(targetValue ?? 0)} p de profit en ${pluralDays(plan.days)}.`;

  const tiles: Array<{
    label: string;
    value: string;
    hint: string;
    icon: ReactNode;
  }> = [
    {
      label: 'Achat-reventes',
      value: plan.feasible ? formatNumber(plan.flips) : '—',
      hint: 'unités achetées puis revendues',
      icon: <Repeat className="h-3 w-3 text-ice-300" aria-hidden="true" />,
    },
    {
      label: 'Échanges',
      value: plan.feasible ? formatNumber(plan.trades) : '—',
      hint: `${formatNumber(plan.tradesPerDay)} max par jour`,
      icon: <Layers className="h-3 w-3 text-violet-300" aria-hidden="true" />,
    },
    {
      label: 'Profit par unité',
      value: plan.feasible ? `${formatNumber(plan.profitPerUnit)} p` : '—',
      hint:
        marginValue !== null
          ? `marge de ${formatNumber(marginValue)} % sur l’achat`
          : 'marge en % du prix d’achat',
      icon: <TrendingUp className="h-3 w-3 text-mint-300" aria-hidden="true" />,
    },
    {
      label: 'Profit du 1er jour',
      value: plan.feasible ? `${formatNumber(plan.firstDayProfit)} p` : '—',
      hint: `${formatNumber(plan.cyclesPerDay)} cycle${plan.cyclesPerDay > 1 ? 's' : ''} par jour au maximum`,
      icon: <Clock className="h-3 w-3 text-gold-300" aria-hidden="true" />,
    },
    {
      label: 'Platine final',
      value: plan.feasible ? `${formatNumber(plan.finalPlatinum)} p` : '—',
      hint: `capital de ${formatNumber(capitalValue ?? 0)} p + profit cumulé`,
      icon: <Wallet className="h-3 w-3 text-gold-300" aria-hidden="true" />,
    },
    {
      label: 'Crédits requis',
      value: plan.feasible ? `${formatNumber(plan.creditsNeeded)} cr` : '—',
      hint: '500 crédits par platine reçu',
      icon: <Coins className="h-3 w-3 text-slate-400" aria-hidden="true" />,
    },
  ];

  return (
    <Card
      className={cn('overflow-hidden p-0', className)}
      aria-label="Planificateur d’objectif platine"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gold-400/20 bg-gold-400/[0.08] text-gold-300">
            <Target className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-sm font-semibold text-slate-100">Objectif platine</h3>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
              Estimez en combien de jours atteindre un objectif de platine, avec votre capital et
              votre rang de maîtrise.
            </p>
          </div>
        </div>
        <Badge tone={meta.tone}>{meta.label}</Badge>
      </header>

      <div className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        {/* Saisie */}
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="plan-capital" className={FIELD_LABEL}>
                Capital de départ (p)
              </label>
              <Input
                id="plan-capital"
                value={capital}
                onChange={(event) => setCapital(event.target.value)}
                placeholder="100"
                inputMode="decimal"
                autoComplete="off"
              />
            </div>
            <div>
              <label htmlFor="plan-target" className={FIELD_LABEL}>
                Objectif de profit (p)
              </label>
              <Input
                id="plan-target"
                value={targetProfit}
                onChange={(event) => setTargetProfit(event.target.value)}
                placeholder="500"
                inputMode="decimal"
                autoComplete="off"
              />
            </div>
            <div>
              <label htmlFor="plan-unit" className={FIELD_LABEL}>
                Prix d’achat unitaire (p)
              </label>
              <Input
                id="plan-unit"
                value={unitPrice}
                onChange={(event) => setUnitPrice(event.target.value)}
                placeholder="20"
                inputMode="decimal"
                autoComplete="off"
              />
            </div>
            <div>
              <label htmlFor="plan-margin" className={FIELD_LABEL}>
                Marge par unité (%)
              </label>
              <Input
                id="plan-margin"
                value={marginPercent}
                onChange={(event) => setMarginPercent(event.target.value)}
                placeholder="50"
                inputMode="decimal"
                autoComplete="off"
              />
            </div>
          </div>

          <div>
            <label htmlFor="plan-mr" className={FIELD_LABEL}>
              Rang de maîtrise
            </label>
            <Input
              id="plan-mr"
              value={masteryRank}
              onChange={(event) => setMasteryRank(event.target.value)}
              placeholder="10"
              inputMode="numeric"
              autoComplete="off"
            />
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
              Votre rang de maîtrise fixe le nombre d’échanges par jour :{' '}
              <span className="font-mono text-slate-400">{formatNumber(plan.tradesPerDay)}</span> au
              maximum, soit{' '}
              <span className="font-mono text-slate-400">
                {formatNumber(plan.cyclesPerDay)}
              </span>{' '}
              achat-revente{plan.cyclesPerDay > 1 ? 's' : ''} complet
              {plan.cyclesPerDay > 1 ? 's' : ''} par jour (2 échanges par unité).
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-400">
            <p className="flex items-start gap-1.5">
              <Info className="mt-0.5 h-3 w-3 shrink-0 text-ice-300" aria-hidden="true" />
              <span>
                Chaque unité est achetée au prix unitaire puis revendue avec votre marge. Le capital
                et le profit sont réinvestis chaque jour ; le nombre d’échanges est plafonné par le
                rang de maîtrise.
              </span>
            </p>
          </div>
        </div>

        {/* Résultat */}
        <div className="space-y-3">
          <div
            className={cn(
              'rounded-2xl border p-4',
              status === 'infeasible'
                ? 'border-coral-400/25 bg-coral-400/[0.06]'
                : status === 'reachable' || status === 'done'
                  ? 'border-mint-400/25 bg-mint-400/[0.06]'
                  : 'border-gold-400/25 bg-gold-400/[0.06]',
            )}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="label-caps !tracking-[0.1em] !text-slate-400">Jours estimés</p>
                <p
                  className={cn(
                    'mt-1.5 font-display text-3xl font-semibold leading-none',
                    !plan.feasible
                      ? 'text-slate-400'
                      : status === 'long'
                        ? 'text-gold-300'
                        : 'text-mint-300',
                  )}
                >
                  {daysLabel}
                </p>
              </div>
              <Badge tone={meta.tone}>{meta.label}</Badge>
            </div>
            <p className="mt-2.5 text-[11px] leading-relaxed text-slate-400">{summary}</p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {tiles.map((tile) => (
              <div key={tile.label} className="panel-soft p-3">
                <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.08em] text-slate-400">
                  {tile.icon}
                  {tile.label}
                </p>
                <p
                  className={cn(
                    'mt-1.5 font-mono text-sm font-semibold',
                    plan.feasible ? 'text-slate-100' : 'text-slate-400',
                  )}
                >
                  {tile.value}
                </p>
                <p className="mt-0.5 text-[10px] leading-snug text-slate-400">{tile.hint}</p>
              </div>
            ))}
          </div>

          {plan.warnings.length > 0 && (
            <ul className="space-y-1.5">
              {plan.warnings.map((warning) => (
                <li
                  key={warning}
                  className="flex items-start gap-2 text-[11px] leading-snug text-slate-400"
                >
                  <AlertTriangle
                    className={cn(
                      'mt-0.5 h-3.5 w-3.5 shrink-0',
                      plan.feasible ? 'text-gold-400/80' : 'text-coral-400',
                    )}
                    aria-hidden="true"
                  />
                  <span>{warning}</span>
                </li>
              ))}
            </ul>
          )}

          <p className="flex items-start gap-1.5 text-[10px] leading-snug text-slate-400">
            <Info className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
            Simulation jour par jour : vous réinvestissez tout le profit, chaque achat-revente
            consomme 2 échanges et votre rang de maîtrise fixe le nombre d’échanges par jour (remis à
            zéro à 00:00 UTC). Les prix et les ventes ne sont pas garantis.
          </p>
        </div>
      </div>
    </Card>
  );
}

export default PlatinumPlanner;
