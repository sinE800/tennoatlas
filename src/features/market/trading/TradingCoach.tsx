import { AlertTriangle, CheckCircle2, Clock, Coins, Gem, Layers, Lightbulb, Store } from 'lucide-react';
import { Badge, Card } from '@/components/ui';
import { cn } from '@/lib/utils';
import { TRADING_FACTS } from './traderModel';

export interface TradingCoachProps {
  className?: string;
}

interface Strategy {
  title: string;
  icon: React.ReactNode;
  tone: string;
  steps: string[];
  mistake: string;
}

const STRATEGIES: Strategy[] = [
  {
    title: 'Achat-revente sous la médiane',
    icon: <Store className="h-4 w-4" aria-hidden="true" />,
    tone: 'border-gold-400/20 bg-gold-400/[0.08] text-gold-300',
    steps: [
      'Repérez une offre de vente nettement sous la médiane 48 h (15 à 25 % de remise) avec un volume solide.',
      'Achetez uniquement à un joueur en ligne, puis publiez votre annonce 1 platine sous le vendeur le plus bas.',
      'Revendez près de la médiane ou du prix affiché, sans descendre sous votre plancher de marge.',
    ],
    mistake: 'Acheter un objet peu liquide : la marge paraît belle, mais la revente peut prendre des semaines.',
  },
  {
    title: 'Arbitrage d’ensembles Prime',
    icon: <Layers className="h-4 w-4" aria-hidden="true" />,
    tone: 'border-ice-400/20 bg-ice-400/[0.08] text-ice-300',
    steps: [
      'Comparez le prix de l’ensemble complet à la somme des prix des pièces (écran « Analyse de l’objet »).',
      'Si les pièces coûtent moins cher que l’ensemble, achetez les pièces et revendez l’ensemble assemblé.',
      'Comptez un échange par pièce plus un pour vendre l’ensemble : vérifiez votre quota de trades du jour.',
    ],
    mistake: 'Oublier qu’une pièce rare peut être lente à obtenir ou que le vendeur d’ensemble peut être plus compétitif.',
  },
  {
    title: 'Montée en rang : mods et arcanes',
    icon: <Gem className="h-4 w-4" aria-hidden="true" />,
    tone: 'border-violet-400/20 bg-violet-400/[0.08] text-violet-300',
    steps: [
      'Comparez toujours le même rang : prix rang 0 contre prix rang maximal.',
      'Pour un arcane, prévoyez 21 exemplaires pour le rang 5 (10 pour le rang 3) et vérifiez la marge.',
      'Pour un mod, ajoutez le coût en Endo et en crédits avant de conclure : ils ne sont pas dans le prix affiché.',
    ],
    mistake: 'Comparer un mod rang 0 à un mod rang max sans compter l’Endo, les crédits et la taxe de 1 000 000 de crédits pour les mods légendaires.',
  },
  {
    title: 'Ducats et Baro Ki’Teer',
    icon: <Coins className="h-4 w-4" aria-hidden="true" />,
    tone: 'border-mint-400/20 bg-mint-400/[0.08] text-mint-300',
    steps: [
      'Achetez les pièces Prime les moins chères : visez au moins 10 à 12 ducats par platine.',
      'Pendant la visite de Baro (48 h, tous les deux semaines), achetez ses mods Primés au prix de la pénurie.',
      'Revendez après son départ, quand l’offre se raréfie, sans attendre un retour annoncé.',
    ],
    mistake: 'Acheter un mod Primé juste avant l’arrivée de Baro s’il risque de figurer dans son stock.',
  },
  {
    title: 'Annonces et gestion du temps',
    icon: <Clock className="h-4 w-4" aria-hidden="true" />,
    tone: 'border-coral-400/20 bg-coral-400/[0.08] text-coral-400',
    steps: [
      'Gardez au maximum 3 annonces visibles par objet et mettez à jour vos prix chaque jour.',
      'Restez « en jeu » quand vous publiez : les acheteurs contactent d’abord les joueurs disponibles.',
      'Utilisez vos trades du jour avant 00:00 UTC, puis ceux du lendemain après la remise à zéro.',
    ],
    mistake: 'Multiplier les annonces ou baisser les prix en dessous de votre coût d’achat pendant une guerre des prix.',
  },
];

/** Guide de trading : méthodes concrètes et faits vérifiés sur Warframe Market. */
export function TradingCoach({ className }: TradingCoachProps) {
  return (
    <section className={cn('space-y-4', className)} aria-label="Guide de trading">
      <Card className="overflow-hidden p-0">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gold-400/20 bg-gold-400/[0.08] text-gold-300">
              <Lightbulb className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="font-display text-sm font-semibold text-slate-100">Stratégies de trading</h3>
              <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                Cinq méthodes pour gagner du platine sur Warframe Market, expliquées pas à pas.
              </p>
            </div>
          </div>
          <Badge tone="gold">Guide</Badge>
        </header>

        <div className="grid gap-3 p-5 md:grid-cols-2 xl:grid-cols-3">
          {STRATEGIES.map((strategy) => (
            <article key={strategy.title} className="panel-soft flex flex-col p-4">
              <div className="flex items-center gap-2.5">
                <span
                  className={cn(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
                    strategy.tone,
                  )}
                >
                  {strategy.icon}
                </span>
                <h4 className="font-display text-xs font-semibold leading-snug text-slate-100">
                  {strategy.title}
                </h4>
              </div>
              <ul className="mt-3 flex-1 space-y-2">
                {strategy.steps.map((step) => (
                  <li key={step} className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-300">
                    <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-mint-300/80" aria-hidden="true" />
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 flex items-start gap-1.5 rounded-lg border border-coral-400/15 bg-coral-400/[0.05] px-2.5 py-2 text-[10.5px] leading-snug text-slate-400">
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-coral-400" aria-hidden="true" />
                <span>
                  <span className="font-medium text-coral-400">Erreur à éviter : </span>
                  {strategy.mistake}
                </span>
              </p>
            </article>
          ))}

          <aside className="flex flex-col justify-center rounded-xl border border-dashed border-gold-400/25 bg-gold-400/[0.04] p-4">
            <AlertTriangle className="h-5 w-5 text-gold-300" aria-hidden="true" />
            <p className="mt-2 font-display text-sm font-semibold text-slate-100">Pas de gain garanti</p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
              Warframe Market publie des annonces : aucun achat ni aucune vente ne s’exécute tout seul.
              Chaque échange se fait dans le jeu, avec un autre joueur. Les prix et les volumes changent
              vite après une mise à jour ou une visite de Baro.
            </p>
          </aside>
        </div>
      </Card>

      <Card className="overflow-hidden p-0">
        <header className="border-b border-white/[0.06] px-5 py-4">
          <h3 className="font-display text-sm font-semibold text-slate-100">Les règles à connaître</h3>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Mécaniques vérifiées du jeu et de Warframe Market, à garder en tête avant chaque trade.
          </p>
        </header>
        <ul className="grid gap-2 p-4 sm:grid-cols-2">
          {TRADING_FACTS.map((fact) => (
            <li key={fact.title} className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-3">
              <p className="flex items-start gap-2 text-xs font-medium leading-snug text-slate-100">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-300" aria-hidden="true" />
                {fact.title}
              </p>
              <p className="mt-1 pl-3.5 text-[11px] leading-relaxed text-slate-400">{fact.detail}</p>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}

export default TradingCoach;
