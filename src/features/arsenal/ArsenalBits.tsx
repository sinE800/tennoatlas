import type { ReactNode } from 'react';
import { GraduationCap, PackageCheck } from 'lucide-react';
import { Badge, type BadgeTone } from '@/components/ui';
import { cn } from '@/lib/utils';
import {
  frameKindLabel,
  weaponCategoryBadge,
  type ArsenalEntry,
} from './arsenalModel';

export interface EntryTone {
  /** Halo coloré affiché derrière l'image / dans l'en-tête de la fiche. */
  glow: string;
  /** Fond + bordure du cadre d'image. */
  imageBox: string;
  /** Couleur d'accent du fil d'Ariane. */
  accentClassName: string;
}

/** Identité visuelle d'une entrée : or pour les Primes, violet pour les Archwings, cyan sinon. */
export function entryTone(entry: ArsenalEntry): EntryTone {
  if (entry.item.isPrime) {
    return {
      glow: 'bg-[radial-gradient(circle_at_50%_42%,rgba(229,183,108,0.24),rgba(8,14,25,0.15)_62%,transparent_78%)]',
      imageBox:
        'border-gold-400/20 bg-[radial-gradient(circle_at_50%_42%,rgba(229,183,108,0.20),rgba(8,14,25,0.32)_72%)]',
      accentClassName: 'text-gold-300',
    };
  }
  if (entry.kind === 'warframe' && entry.item.category === 'Archwing') {
    return {
      glow: 'bg-[radial-gradient(circle_at_50%_42%,rgba(157,140,255,0.22),rgba(8,14,25,0.15)_62%,transparent_78%)]',
      imageBox:
        'border-violet-400/20 bg-[radial-gradient(circle_at_50%_42%,rgba(157,140,255,0.20),rgba(8,14,25,0.32)_72%)]',
      accentClassName: 'text-violet-300',
    };
  }
  return {
    glow: 'bg-[radial-gradient(circle_at_50%_42%,rgba(103,214,255,0.19),rgba(8,14,25,0.15)_62%,transparent_78%)]',
    imageBox:
      'border-ice-400/15 bg-[radial-gradient(circle_at_50%_42%,rgba(103,214,255,0.15),rgba(8,14,25,0.32)_72%)]',
    accentClassName: 'text-ice-300',
  };
}

export interface ArsenalBadgesProps {
  entry: ArsenalEntry;
  owned: boolean;
  mastered: boolean;
  /** « card » : badges compactés (Prime / Chambré / Archwing ou catégorie). « detail » : état complet. */
  variant?: 'card' | 'detail';
  size?: 'sm' | 'md';
}

export function ArsenalBadges({ entry, owned, mastered, variant = 'card', size = 'sm' }: ArsenalBadgesProps) {
  const item = entry.item;
  const isFrame = entry.kind === 'warframe';
  const canMaster = item.masterable !== false;
  const badges: ReactNode[] = [];

  if (item.isPrime) {
    badges.push(
      <Badge key="prime" tone="gold" size={size}>
        Prime
      </Badge>,
    );
  }
  if (isFrame && entry.item.category === 'Archwing') {
    badges.push(
      <Badge key="archwing" tone="violet" size={size}>
        Archwing
      </Badge>,
    );
  }
  if (!isFrame && entry.item.vaulted) {
    badges.push(
      <Badge key="vaulted" tone="amber" size={size}>
        Chambré
      </Badge>,
    );
  }

  const hasCoreBadge = badges.length > 0;

  if (variant === 'detail') {
    const categoryLabel = isFrame ? frameKindLabel(entry.item) : weaponCategoryBadge(item.category);
    const alreadyShown = isFrame && entry.item.category === 'Archwing';
    if (!alreadyShown) {
      const categoryTone: BadgeTone = item.isPrime ? 'neutral' : 'ice';
      badges.push(
        <Badge key="category" tone={categoryTone} size={size}>
          {categoryLabel}
        </Badge>,
      );
    }
    if (owned) {
      badges.push(
        <Badge key="owned" tone="mint" size={size} icon={<PackageCheck className="h-3 w-3" aria-hidden="true" />}>
          Possédé
        </Badge>,
      );
    }
    if (mastered && canMaster) {
      badges.push(
        <Badge key="mastered" tone="ice" size={size} icon={<GraduationCap className="h-3 w-3" aria-hidden="true" />}>
          Maîtrisé
        </Badge>,
      );
    }
    if (!canMaster) {
      badges.push(
        <Badge key="not-masterable" tone="neutral" size={size}>
          Non maîtrisable
        </Badge>,
      );
    }
  } else if (!hasCoreBadge) {
    badges.push(
      <Badge key="category" tone={isFrame ? 'ice' : 'neutral'} size={size}>
        {isFrame ? frameKindLabel(entry.item) : weaponCategoryBadge(item.category)}
      </Badge>,
    );
  }

  return <div className="flex flex-wrap items-center gap-1.5">{badges}</div>;
}

export interface TogglePillProps {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  children: ReactNode;
  tone?: 'mint' | 'ice';
  title?: string;
  className?: string;
}

/** Bascule compacte « Possédé » / « Maîtrisé » utilisée sur les cartes. */
export function TogglePill({ active, onClick, icon, children, tone = 'mint', title, className }: TogglePillProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      title={title}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={cn(
        'inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition-all duration-150 active:scale-[0.97]',
        active
          ? tone === 'mint'
            ? 'border-mint-400/40 bg-mint-400/15 text-mint-300 shadow-[0_6px_18px_-10px_rgba(111,227,161,0.55)]'
            : 'border-ice-400/40 bg-ice-400/15 text-ice-300 shadow-[0_6px_18px_-10px_rgba(103,214,255,0.55)]'
          : 'border-white/[0.08] bg-white/[0.03] text-slate-400 hover:border-white/20 hover:bg-white/[0.07] hover:text-slate-200',
        className,
      )}
    >
      {icon}
      {children}
    </button>
  );
}
