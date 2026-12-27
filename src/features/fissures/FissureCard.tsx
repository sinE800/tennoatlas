import {
  Activity,
  Bomb,
  Check,
  Copy,
  Crosshair,
  Droplets,
  Eye,
  Flame,
  HeartPulse,
  Hourglass,
  LifeBuoy,
  MapPin,
  Orbit,
  Pickaxe,
  RadioTower,
  Rocket,
  Shield,
  Skull,
  Swords,
  Target,
  Waves,
  Wind,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { Fissure } from '@/lib/types';
import { cn, formatClock, formatTime, msUntil } from '@/lib/utils';
import { Badge, Button, Card, ProgressBar } from '@/components/ui';
import {
  enemyLabel,
  getFissureProgress,
  getTierMeta,
  getUrgency,
  missionTypeLabel,
} from './fissureModel';

const MISSION_ICONS: Record<string, LucideIcon> = {
  Extermination: Crosshair,
  Defense: Shield,
  'Mobile Defense': Shield,
  Survival: HeartPulse,
  Capture: Target,
  Rescue: LifeBuoy,
  Sabotage: Bomb,
  Spy: Eye,
  Interception: RadioTower,
  Excavation: Pickaxe,
  Assault: Swords,
  Skirmish: Rocket,
  Volatile: Flame,
  'Void Cascade': Waves,
  'Void Flood': Droplets,
  Disruption: Zap,
  Hijack: Rocket,
  Defection: Activity,
  Pursuit: Target,
  'Infested Salvage': Activity,
  'Mirror Defense': Shield,
  Ascension: Rocket,
  'Hell-Scrub': Flame,
};

function missionIconFor(fissure: Fissure): LucideIcon {
  return MISSION_ICONS[fissure.missionTypeKey ?? ''] ?? MISSION_ICONS[fissure.missionType] ?? Orbit;
}

export interface FissureCardProps {
  fissure: Fissure;
  now: number;
  /** Vrai pour la fissure qui ferme le plus tôt dans la liste affichée. */
  isNext: boolean;
  /** Vrai si l'annonce de cette fissure vient d'être copiée. */
  copied: boolean;
  onCopy: (fissure: Fissure) => void;
}

export function FissureCard({ fissure, now, isNext, copied, onCopy }: FissureCardProps) {
  const meta = getTierMeta(fissure.tier);
  const MissionIcon = missionIconFor(fissure);
  const remaining = Math.max(0, msUntil(fissure.expiry, now));
  const urgency = getUrgency(remaining);
  const progress = getFissureProgress(fissure, now);
  const critical = urgency === 'critical';
  const soon = urgency === 'soon';
  const mission = missionTypeLabel(fissure.missionType);
  const enemy = enemyLabel(fissure.enemy) || 'Ennemi inconnu';

  const clockTone = critical ? 'text-coral-400' : soon ? 'text-amber-300' : 'text-slate-50';
  const urgencyBadge = critical
    ? 'border-coral-400/25 bg-coral-400/10 text-coral-400'
    : soon
      ? 'border-amber-400/25 bg-amber-400/10 text-amber-300'
      : 'border-white/[0.07] bg-white/[0.04] text-slate-400';
  const urgencyLabel = critical ? 'Dernière chance' : soon ? 'Bientôt clos' : 'En cours';

  return (
    <Card padded={false} interactive className="group flex h-full flex-col overflow-hidden">
      <div className={cn('h-[3px] w-full shrink-0 bg-gradient-to-r to-transparent', meta.line)} aria-hidden="true" />

      <div className="relative flex flex-1 flex-col p-4 sm:p-5">
        {/* Ambiance et filigrane du palier */}
        <div
          className={cn('pointer-events-none absolute -right-14 -top-16 h-44 w-44 rounded-full blur-3xl', meta.wash)}
          aria-hidden="true"
        />
        <span
          className={cn(
            'pointer-events-none absolute -right-1 top-9 select-none font-display text-[68px] font-bold leading-none tracking-tighter',
            meta.watermark,
          )}
          aria-hidden="true"
        >
          {meta.label}
        </span>

        <div className="relative flex flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase leading-none tracking-[0.14em]',
                meta.badge,
              )}
            >
              <span className={cn('h-1.5 w-1.5 rounded-full', meta.dot)} aria-hidden="true" />
              {meta.label}
            </span>

            {fissure.isHard && (
              <Badge tone="violet" icon={<Swords className="h-3 w-3" aria-hidden="true" />}>
                Tranchant d’Acier
              </Badge>
            )}
            {fissure.isStorm && (
              <Badge tone="coral" icon={<Wind className="h-3 w-3" aria-hidden="true" />}>
                Tempête
              </Badge>
            )}
            {isNext && (
              <Badge tone="gold" dot>
                Prochaine à fermer
              </Badge>
            )}
          </div>

          <div className="mt-4 flex items-start gap-3">
            <span
              className={cn(
                'flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border',
                meta.badge,
              )}
              aria-hidden="true"
            >
              <MissionIcon className="h-5 w-5" />
            </span>
            <div className="min-w-0 pt-0.5">
              <h3 className="font-display text-lg font-semibold leading-snug text-slate-50">{mission}</h3>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-300">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                <span className="truncate" title={fissure.node}>
                  {fissure.node}
                </span>
              </p>
            </div>
          </div>

          <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Skull className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              {enemy}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Hourglass className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              Fin à {formatTime(fissure.expiry)}
            </span>
          </div>

          <div className="mt-4 rounded-xl border border-white/[0.06] bg-black/25 px-3.5 py-3">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="label-caps text-[9px]! tracking-[0.14em]!">Fermeture dans</p>
                <p className={cn('mt-1 font-mono text-[26px] font-semibold leading-none tabular-nums tracking-tight', clockTone)}>
                  {formatClock(remaining)}
                </p>
              </div>
              <span
                className={cn(
                  'mb-0.5 inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-medium leading-none',
                  urgencyBadge,
                )}
              >
                <span
                  className={cn(
                    'h-1.5 w-1.5 rounded-full bg-current',
                    (critical || soon) && 'animate-pulse',
                  )}
                  aria-hidden="true"
                />
                {urgencyLabel}
              </span>
            </div>
            {progress !== null && (
              <ProgressBar
                value={progress}
                className="mt-3 h-1 bg-white/[0.06]"
                barClassName={cn('bg-gradient-to-r', meta.bar, critical && 'from-coral-500 to-coral-400')}
                label={`Temps restant avant fermeture : ${formatClock(remaining)}`}
              />
            )}
          </div>

          <div className="mt-auto pt-4">
            <Button
              variant={copied ? 'outline' : 'secondary'}
              size="sm"
              className="w-full"
              icon={
                copied ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )
              }
              onClick={() => onCopy(fissure)}
              aria-label={`Copier le message de recrutement pour ${mission} à ${fissure.node}`}
            >
              {copied ? 'Annonce copiée' : 'Copier l’annonce'}
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}
