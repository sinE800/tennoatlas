import { GraduationCap, Orbit, PackageCheck, Swords } from 'lucide-react';
import { ImageWithFallback } from '@/components/ui';
import { cn, formatNumber, warframeImageUrl } from '@/lib/utils';
import { ArsenalBadges, TogglePill, entryTone } from './ArsenalBits';
import {
  entrySubtitle,
  formatStatPercent,
  weaponDamageLabel,
  type ArsenalEntry,
} from './arsenalModel';

export interface ArsenalCardProps {
  entry: ArsenalEntry;
  owned: boolean;
  mastered: boolean;
  onOpen: () => void;
  onToggleOwned: () => void;
  onToggleMastered: () => void;
}

export function ArsenalCard({ entry, owned, mastered, onOpen, onToggleOwned, onToggleMastered }: ArsenalCardProps) {
  const { item } = entry;
  const tone = entryTone(entry);
  const canMaster = item.masterable !== false;
  const imageUrl = warframeImageUrl(item.imageName);

  const miniStats =
    entry.kind === 'warframe'
      ? [
          { label: 'Santé', value: formatNumber(entry.item.health) },
          { label: 'Bouclier', value: formatNumber(entry.item.shield) },
          { label: 'Armure', value: formatNumber(entry.item.armor) },
        ]
      : [
          { label: 'Dégâts', value: weaponDamageLabel(entry.item) },
          { label: 'Crit', value: formatStatPercent(entry.item.criticalChance, 1) },
          { label: 'Statut', value: formatStatPercent(entry.item.procChance, 1) },
        ];

  return (
    <article
      className={cn(
        'group panel panel-interactive relative flex items-stretch gap-3.5 overflow-hidden p-3.5 sm:gap-4 sm:p-4',
        mastered && canMaster
          ? 'border-ice-400/25 shadow-[0_24px_60px_-38px_rgba(0,0,0,0.95),0_0_0_1px_rgba(103,214,255,0.05)]'
          : owned && 'border-mint-400/20',
      )}
    >
      {/* Voile cliquable : ouvre la fiche sans imbriquer de boutons. */}
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Ouvrir la fiche de ${item.name}`}
        className="absolute inset-0 z-0 rounded-[inherit] focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-ice-400/70"
      />

      {item.isPrime && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold-400/60 to-transparent"
        />
      )}
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full opacity-70 blur-2xl transition-opacity duration-300 group-hover:opacity-100',
          item.isPrime
            ? 'bg-gold-400/[0.09]'
            : entry.kind === 'warframe' && entry.item.category === 'Archwing'
              ? 'bg-violet-400/[0.09]'
              : 'bg-ice-400/[0.07]',
        )}
      />

      <div
        className={cn(
          'pointer-events-none relative flex h-[116px] w-[92px] shrink-0 items-center justify-center overflow-hidden rounded-xl border sm:h-[128px] sm:w-[108px]',
          tone.imageBox,
        )}
      >
        <span
          aria-hidden="true"
          className={cn('pointer-events-none absolute inset-0', tone.glow)}
        />
        {entry.kind === 'warframe' ? (
          <Orbit
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-4 -right-4 h-20 w-20 text-white/[0.055]"
          />
        ) : (
          <Swords
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-4 -right-4 h-20 w-20 text-white/[0.055]"
          />
        )}
        <ImageWithFallback
          src={imageUrl}
          alt={item.name}
          className="relative z-[1] h-full w-full object-contain p-1.5 drop-shadow-[0_14px_20px_rgba(0,0,0,0.55)] transition-transform duration-300 ease-out group-hover:scale-[1.05]"
          fallback={<span className="font-display text-lg font-semibold text-slate-500">{item.name.slice(0, 1)}</span>}
          fallbackClassName="relative z-[1] flex h-full w-full items-center justify-center"
        />
        {mastered && canMaster && (
          <span
            className="absolute right-1.5 top-1.5 z-[2] flex h-5 w-5 items-center justify-center rounded-full border border-ice-400/40 bg-abyss-950/80 text-ice-300 shadow-lg"
            title="Maîtrisé"
          >
            <GraduationCap className="h-3 w-3" aria-hidden="true" />
            <span className="sr-only">Maîtrisé</span>
          </span>
        )}
      </div>

      <div className="pointer-events-none relative flex min-w-0 flex-1 flex-col py-0.5">
        <ArsenalBadges entry={entry} owned={owned} mastered={mastered} variant="card" />

        <h3
          title={item.name}
          className="mt-2 line-clamp-2 font-display text-[17px] font-semibold leading-[1.15] tracking-tight text-slate-50 sm:text-lg"
        >
          {item.name}
        </h3>
        <p className="mt-1 truncate text-[11px] font-medium text-slate-400 sm:text-xs">{entrySubtitle(entry)}</p>

        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
          {miniStats.map((stat) => (
            <span key={stat.label} className="inline-flex items-baseline gap-1 whitespace-nowrap">
              <span className="text-slate-500">{stat.label}</span>
              <span className={cn('font-mono text-[11px] font-medium text-slate-200', tone.accentClassName)}>
                {stat.value}
              </span>
            </span>
          ))}
        </div>

        <div className="pointer-events-auto relative z-10 mt-auto flex flex-wrap items-center gap-1.5 pt-3">
          <TogglePill
            active={owned}
            onClick={onToggleOwned}
            icon={<PackageCheck className="h-3.5 w-3.5" aria-hidden="true" />}
            tone="mint"
            title={owned ? 'Retirer de mes objets possédés' : 'Marquer comme possédé'}
          >
            Possédé
          </TogglePill>
          {canMaster ? (
            <TogglePill
              active={mastered}
              onClick={onToggleMastered}
              icon={<GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />}
              tone="ice"
              title={mastered ? 'Retirer de mes objets maîtrisés' : 'Marquer comme maîtrisé'}
            >
              Maîtrisé
            </TogglePill>
          ) : (
            <span className="text-[10px] font-medium text-slate-500">Non maîtrisable</span>
          )}
        </div>
      </div>
    </article>
  );
}
