import { useEffect, useRef, type ReactNode } from 'react';
import {
  Activity,
  BookOpen,
  Boxes,
  CircleDot,
  Clock,
  Crosshair,
  GraduationCap,
  HeartPulse,
  Layers,
  Lock,
  Orbit,
  PackageCheck,
  RefreshCw,
  Shield,
  ShieldCheck,
  Sparkles,
  Star,
  Swords,
  Target,
  Wind,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { Badge, Button, ImageWithFallback } from '@/components/ui';
import { cn, formatNumber, warframeImageUrl } from '@/lib/utils';
import { ArsenalBadges, entryTone } from './ArsenalBits';
import {
  capitalize,
  cleanMarkup,
  damageBreakdown,
  formatBuildTime,
  formatCrit,
  formatDecimal,
  formatSeconds,
  formatSpeed,
  formatSpeedLabel,
  formatStatPercent,
  frameKindLabel,
  introducedInfo,
  toLabelList,
  triggerLabel,
  weaponCategoryBadge,
  weaponDamageLabel,
  weaponDamageTotal,
  weaponTypeLabel,
  type ArsenalEntry,
} from './arsenalModel';
import type { WarframeItem, WeaponItem } from '@/lib/types';

type StatAccent = 'coral' | 'ice' | 'gold' | 'violet' | 'mint' | 'neutral';

interface DetailStat {
  label: string;
  value: string;
  hint?: string;
  icon: ReactNode;
  accent: StatAccent;
}

const STAT_ACCENTS: Record<StatAccent, string> = {
  coral: 'border-coral-400/20 bg-coral-400/[0.08] text-coral-400',
  ice: 'border-ice-400/20 bg-ice-400/[0.08] text-ice-300',
  gold: 'border-gold-400/20 bg-gold-400/[0.08] text-gold-300',
  violet: 'border-violet-400/20 bg-violet-400/[0.08] text-violet-300',
  mint: 'border-mint-400/20 bg-mint-400/[0.08] text-mint-300',
  neutral: 'border-white/10 bg-white/[0.04] text-slate-300',
};

function frameStats(item: WarframeItem): DetailStat[] {
  return [
    { label: 'Santé', value: formatNumber(item.health), icon: <HeartPulse className="h-3.5 w-3.5" />, accent: 'coral' },
    { label: 'Bouclier', value: formatNumber(item.shield), icon: <Shield className="h-3.5 w-3.5" />, accent: 'ice' },
    { label: 'Armure', value: formatNumber(item.armor), icon: <ShieldCheck className="h-3.5 w-3.5" />, accent: 'gold' },
    { label: 'Énergie', value: formatNumber(item.power), icon: <Zap className="h-3.5 w-3.5" />, accent: 'violet' },
    { label: 'Vitesse', value: formatDecimal(item.sprintSpeed, 2), icon: <Wind className="h-3.5 w-3.5" />, accent: 'ice' },
    {
      label: 'MR requis',
      value: formatNumber(item.masteryReq ?? 0),
      hint: (item.masteryReq ?? 0) === 0 ? 'Aucun prérequis' : undefined,
      icon: <GraduationCap className="h-3.5 w-3.5" />,
      accent: 'neutral',
    },
  ];
}

function weaponStats(item: WeaponItem): DetailStat[] {
  const stats: DetailStat[] = [];
  const total = weaponDamageTotal(item);
  const isMelee = item.category === 'Melee' || item.category === 'Arch-Melee';

  stats.push({
    label: 'Dégâts',
    value: total === null ? '—' : formatDecimal(total, 1),
    icon: <Activity className="h-3.5 w-3.5" />,
    accent: 'coral',
  });
  stats.push({
    label: 'Critique',
    value: formatCrit(item.criticalChance, item.criticalMultiplier),
    icon: <Target className="h-3.5 w-3.5" />,
    accent: 'gold',
  });
  stats.push({
    label: 'Statut',
    value: formatStatPercent(item.procChance, 1),
    icon: <Sparkles className="h-3.5 w-3.5" />,
    accent: 'violet',
  });
  stats.push({
    label: formatSpeedLabel(item.category),
    value: formatSpeed(item.fireRate),
    icon: <Zap className="h-3.5 w-3.5" />,
    accent: 'ice',
  });

  if (!isMelee) {
    if (typeof item.magazineSize === 'number') {
      stats.push({
        label: 'Chargeur',
        value: formatNumber(item.magazineSize),
        hint: 'projectiles',
        icon: <Layers className="h-3.5 w-3.5" />,
        accent: 'neutral',
      });
    }
    if (typeof item.reloadTime === 'number') {
      stats.push({
        label: 'Rechargement',
        value: formatSeconds(item.reloadTime),
        icon: <RefreshCw className="h-3.5 w-3.5" />,
        accent: 'ice',
      });
    }
    if (typeof item.accuracy === 'number') {
      stats.push({
        label: 'Précision',
        value: formatDecimal(item.accuracy, 1),
        icon: <Crosshair className="h-3.5 w-3.5" />,
        accent: 'mint',
      });
    }
  }

  if (typeof item.disposition === 'number') {
    stats.push({
      label: 'Disposition',
      value: `${formatDecimal(item.disposition, 0)} / 5`,
      hint: 'Riven',
      icon: <Star className="h-3.5 w-3.5" />,
      accent: 'gold',
    });
  }

  if (item.trigger) {
    stats.push({
      label: 'Déclenchement',
      value: triggerLabel(item.trigger),
      icon: <CircleDot className="h-3.5 w-3.5" />,
      accent: 'neutral',
    });
  }

  return stats;
}

function DetailSection({
  title,
  icon,
  aside,
  children,
}: {
  title: string;
  icon?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-display text-[12px] font-semibold uppercase tracking-[0.14em] text-slate-300">
          {icon}
          {title}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

export interface ArsenalDetailProps {
  entry: ArsenalEntry;
  owned: boolean;
  mastered: boolean;
  onClose: () => void;
  onToggleOwned: () => void;
  onToggleMastered: () => void;
}

export function ArsenalDetail({ entry, owned, mastered, onClose, onToggleOwned, onToggleMastered }: ArsenalDetailProps) {
  const item = entry.item;
  const frame = entry.kind === 'warframe' ? entry.item : null;
  const weapon = entry.kind === 'weapon' ? entry.item : null;
  const tone = entryTone(entry);
  const canMaster = item.masterable !== false;

  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Verrouille le défilement de la page, déplace le focus dans la fiche puis le restitue.
  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus({ preventScroll: true });
    };
  }, []);

  // Fermeture avec Échap.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Retour en haut du contenu quand on ouvre une autre fiche.
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [entry]);

  const description = cleanMarkup(item.description);
  const passive = frame ? cleanMarkup(frame.passiveDescription) : '';
  const auraLabels = frame ? toLabelList(frame.aura) : [];
  const polarityLabels = frame ? toLabelList(frame.polarities) : [];
  const abilities = frame?.abilities ?? [];
  const components = item.components ?? [];
  const buildPrice = typeof item.buildPrice === 'number' && item.buildPrice > 0 ? item.buildPrice : null;
  const buildTimeLabel = formatBuildTime(item.buildTime);
  const rushPrice =
    typeof item.skipBuildTimePrice === 'number' && item.skipBuildTimePrice > 0 ? item.skipBuildTimePrice : null;
  const hasCrafting = components.length > 0 || buildPrice !== null || buildTimeLabel !== null || rushPrice !== null;
  const introduced = introducedInfo(item);
  const stats = frame ? frameStats(frame) : weapon ? weaponStats(weapon) : [];
  const damageParts = weapon ? damageBreakdown(weapon.damage) : [];

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-abyss-950/75 backdrop-blur-sm"
        aria-hidden="true"
        onClick={onClose}
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="arsenal-detail-title"
        className="animate-rise fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col border-l border-white/10 bg-[#070d17] shadow-[-30px_0_80px_-30px_rgba(0,0,0,0.95)]"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/[0.07] bg-abyss-900/70 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5 text-xs text-slate-400">
            <BookOpen className="h-4 w-4 text-gold-400" aria-hidden="true" />
            <span className="font-medium text-slate-300">Fiche codex</span>
            <span className="hidden text-slate-600 sm:inline" aria-hidden="true">
              ·
            </span>
            <span className="hidden items-center gap-1 sm:inline-flex">
              <Lock className="h-3 w-3" aria-hidden="true" />
              Suivi local
            </span>
          </div>
          <Button
            ref={closeButtonRef}
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Fermer la fiche"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div ref={scrollRef} className="scroll-thin flex-1 overflow-y-auto overscroll-contain">
          {/* En-tête */}
          <div className="relative overflow-hidden border-b border-white/[0.07]">
            <div aria-hidden="true" className={cn('absolute inset-0 opacity-90', tone.glow)} />
            <div
              aria-hidden="true"
              className="bg-grid-faint absolute inset-0 opacity-50 [mask-image:linear-gradient(to_bottom,black,transparent)]"
            />
            {frame ? (
              <Orbit
                aria-hidden="true"
                className="pointer-events-none absolute -right-10 -top-8 h-60 w-60 text-white/[0.035]"
              />
            ) : (
              <Swords
                aria-hidden="true"
                className="pointer-events-none absolute -right-10 -top-8 h-60 w-60 text-white/[0.035]"
              />
            )}

            <div className="relative px-5 pb-5 pt-5 sm:px-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5">
                <div
                  className={cn(
                    'relative flex h-36 w-28 shrink-0 items-center justify-center overflow-hidden rounded-2xl border sm:h-44 sm:w-36',
                    tone.imageBox,
                  )}
                >
                  <ImageWithFallback
                    src={warframeImageUrl(item.imageName)}
                    alt={item.name}
                    className="h-full w-full object-contain p-2 drop-shadow-[0_16px_24px_rgba(0,0,0,0.55)]"
                    fallback={<span className="font-display text-2xl font-semibold text-slate-500">{item.name.slice(0, 1)}</span>}
                    fallbackClassName="flex h-full w-full items-center justify-center"
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <ArsenalBadges entry={entry} owned={owned} mastered={mastered} variant="detail" size="md" />
                  <h2
                    id="arsenal-detail-title"
                    className="mt-2.5 font-display text-2xl font-semibold leading-tight tracking-tight text-slate-50 sm:text-[28px]"
                  >
                    {item.name}
                  </h2>
                  <p className={cn('mt-1 text-xs font-medium', tone.accentClassName)}>
                    {frame
                      ? `${frameKindLabel(frame)}${auraLabels.length > 0 ? ` · Aura ${auraLabels.map((entry) => capitalize(entry)).join(', ')}` : ''}`
                      : `${weaponCategoryBadge(weapon?.category)} · ${weaponTypeLabel(weapon?.type)}${weapon?.vaulted ? ' · Chambré' : ''}`}
                  </p>
                  {description ? (
                    <p className="mt-3 text-sm leading-relaxed text-slate-300">{description}</p>
                  ) : (
                    <p className="mt-3 text-sm italic text-slate-500">Aucune description fournie par le codex.</p>
                  )}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  aria-pressed={owned}
                  onClick={onToggleOwned}
                  className={cn(
                    'inline-flex h-9 items-center gap-2 rounded-xl border px-3.5 text-xs font-medium transition-all duration-150 active:scale-[0.98]',
                    owned
                      ? 'border-mint-400/40 bg-mint-400/15 text-mint-300 shadow-[0_8px_22px_-12px_rgba(111,227,161,0.6)]'
                      : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-mint-400/25 hover:bg-mint-400/[0.08] hover:text-mint-200',
                  )}
                >
                  <PackageCheck className="h-4 w-4" aria-hidden="true" />
                  {owned ? 'Possédé' : 'Marquer possédé'}
                </button>

                {canMaster ? (
                  <button
                    type="button"
                    aria-pressed={mastered}
                    onClick={onToggleMastered}
                    className={cn(
                      'inline-flex h-9 items-center gap-2 rounded-xl border px-3.5 text-xs font-medium transition-all duration-150 active:scale-[0.98]',
                      mastered
                        ? 'border-ice-400/40 bg-ice-400/15 text-ice-300 shadow-[0_8px_22px_-12px_rgba(103,214,255,0.6)]'
                        : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-ice-400/25 hover:bg-ice-400/[0.08] hover:text-ice-200',
                    )}
                  >
                    <GraduationCap className="h-4 w-4" aria-hidden="true" />
                    {mastered ? 'Maîtrisé' : 'Marquer maîtrisé'}
                  </button>
                ) : (
                  <span className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 text-xs text-slate-500">
                    <GraduationCap className="h-4 w-4" aria-hidden="true" />
                    Non maîtrisable
                  </span>
                )}

                <span className="ml-auto hidden items-center gap-1.5 text-[11px] text-slate-500 sm:inline-flex">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  Enregistré sur cet appareil
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-6 px-5 py-6 sm:px-6">
            {/* Statistiques */}
            <DetailSection
              title="Statistiques"
              icon={<Activity className="h-4 w-4 text-ice-400" aria-hidden="true" />}
              aside={<span className="text-[10px] text-slate-500">Valeurs de base du codex</span>}
            >
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {stats.map((stat) => (
                  <div key={stat.label} className="panel-soft rounded-xl p-3">
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border',
                          STAT_ACCENTS[stat.accent],
                        )}
                        aria-hidden="true"
                      >
                        {stat.icon}
                      </span>
                      <span className="text-[10px] font-semibold uppercase leading-tight tracking-[0.1em] text-slate-500">
                        {stat.label}
                      </span>
                    </div>
                    <p className="mt-2 font-display text-[17px] font-semibold leading-tight text-slate-50">
                      {stat.value}
                    </p>
                    {stat.hint && <p className="mt-0.5 text-[10px] text-slate-500">{stat.hint}</p>}
                  </div>
                ))}
              </div>

              {frame && (auraLabels.length > 0 || polarityLabels.length > 0) && (
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-400">
                  {auraLabels.length > 0 && (
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      Aura
                      {auraLabels.map((aura, index) => (
                        <Badge key={`${aura}-${index}`} tone="gold">
                          {capitalize(aura)}
                        </Badge>
                      ))}
                    </span>
                  )}
                  {polarityLabels.length > 0 && (
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      Polarités
                      {polarityLabels.map((polarity, index) => (
                        <Badge key={`${polarity}-${index}`} tone="neutral">
                          {capitalize(polarity)}
                        </Badge>
                      ))}
                    </span>
                  )}
                </div>
              )}

              {weapon && (
                <div className="panel-soft mt-3 rounded-xl p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="label-caps text-slate-400">Répartition des dégâts</span>
                    <span className="font-mono text-xs text-slate-200">{weaponDamageLabel(weapon)}</span>
                  </div>
                  {damageParts.length > 0 ? (
                    <>
                      <div
                        className="mt-2.5 flex h-2 w-full overflow-hidden rounded-full bg-white/[0.06]"
                        role="img"
                        aria-label="Répartition des types de dégâts"
                      >
                        {damageParts.map((part) => (
                          <span
                            key={part.key}
                            style={{ width: `${part.share * 100}%`, backgroundColor: part.color }}
                            title={`${part.label} · ${Math.round(part.share * 100)} %`}
                          />
                        ))}
                      </div>
                      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-slate-400">
                        {damageParts.map((part) => (
                          <li key={part.key} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                            <span
                              aria-hidden="true"
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: part.color }}
                            />
                            <span className="text-slate-300">{part.label}</span>
                            <span className="font-mono text-slate-500">{formatDecimal(part.value, 1)}</span>
                            <span className="text-slate-600" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono">{Math.round(part.share * 100)} %</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p className="mt-2 text-xs text-slate-500">
                      Répartition détaillée non fournie pour cette arme.
                    </p>
                  )}
                </div>
              )}
            </DetailSection>

            {/* Aptitudes & passive */}
            {frame && (
              <DetailSection
                title="Aptitudes & passive"
                icon={<Sparkles className="h-4 w-4 text-gold-400" aria-hidden="true" />}
                aside={
                  abilities.length > 0 ? (
                    <span className="text-[10px] text-slate-500">
                      {abilities.length} aptitude{abilities.length > 1 ? 's' : ''}
                    </span>
                  ) : undefined
                }
              >
                {passive && (
                  <div className="panel-soft rounded-xl p-3.5">
                    <div className="flex items-center gap-2">
                      <span
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-gold-400/20 bg-gold-400/10 text-gold-300"
                        aria-hidden="true"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                      </span>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-gold-300/90">
                        Passive
                      </p>
                    </div>
                    <p className="mt-2 text-[13px] leading-relaxed text-slate-300">{passive}</p>
                  </div>
                )}

                {abilities.length > 0 && (
                  <ol className={cn('space-y-2.5', passive && 'mt-2.5')}>
                    {abilities.map((ability, index) => {
                      const abilityDescription = cleanMarkup(ability.description);
                      return (
                        <li
                          key={`${ability.uniqueName ?? ability.name}-${index}`}
                          className="panel-soft flex gap-3 rounded-xl p-3"
                        >
                          <ImageWithFallback
                            src={warframeImageUrl(ability.imageName)}
                            alt=""
                            className="h-11 w-11 shrink-0 rounded-xl border border-gold-400/15 bg-gold-400/[0.07] object-contain p-1.5"
                            fallback={
                              <span className="font-display text-sm font-semibold text-gold-300">{index + 1}</span>
                            }
                            fallbackClassName="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-gold-400/15 bg-gold-400/[0.07]"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline gap-2">
                              <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-slate-500">
                                {String(index + 1).padStart(2, '0')}
                              </span>
                              <h4 className="font-display text-sm font-semibold text-slate-100">{ability.name}</h4>
                            </div>
                            {abilityDescription && (
                              <p className="mt-1 text-xs leading-relaxed text-slate-400">{abilityDescription}</p>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}

                {!passive && abilities.length === 0 && (
                  <p className="panel-soft rounded-xl p-3.5 text-xs text-slate-500">
                    Aucune aptitude détaillée dans le codex pour cette entrée.
                  </p>
                )}
              </DetailSection>
            )}

            {/* Fabrication */}
            {hasCrafting && (
              <DetailSection
                title="Fabrication"
                icon={<Wrench className="h-4 w-4 text-gold-400" aria-hidden="true" />}
              >
                <div className="space-y-3">
                  {(buildPrice !== null || buildTimeLabel !== null || rushPrice !== null) && (
                    <div className="flex flex-wrap items-center gap-2">
                      {buildPrice !== null && (
                        <Badge tone="gold" size="md">
                          Coût · {formatNumber(buildPrice)} crédits
                        </Badge>
                      )}
                      {buildTimeLabel !== null && (
                        <Badge tone="neutral" size="md" icon={<Clock className="h-3 w-3" aria-hidden="true" />}>
                          Fabrication · {buildTimeLabel}
                        </Badge>
                      )}
                      {rushPrice !== null && (
                        <Badge tone="ice" size="md">
                          Accélération · {formatNumber(rushPrice)} platine
                        </Badge>
                      )}
                    </div>
                  )}

                  {components.length > 0 && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {components.map((component, index) => {
                        const componentName = component.name ?? 'Composant';
                        const rawDucats = component.primeSellingPrice;
                        const componentDucats =
                          typeof component.ducats === 'number'
                            ? component.ducats
                            : typeof rawDucats === 'number'
                              ? rawDucats
                              : null;
                        const count =
                          typeof component.itemCount === 'number' && component.itemCount > 0 ? component.itemCount : 1;
                        return (
                          <div
                            key={`${component.uniqueName ?? componentName}-${index}`}
                            className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.025] p-2.5"
                          >
                            <ImageWithFallback
                              src={warframeImageUrl(component.imageName)}
                              alt=""
                              className="h-8 w-8 shrink-0 object-contain"
                              fallback={<Boxes className="h-4 w-4 text-slate-500" aria-hidden="true" />}
                              fallbackClassName="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.06] bg-white/[0.03]"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-medium text-slate-200" title={componentName}>
                                {componentName}
                              </p>
                              <p className="text-[10px] text-slate-500">
                                Quantité <span className="font-mono text-slate-400">×{formatNumber(count)}</span>
                              </p>
                            </div>
                            {componentDucats !== null && componentDucats > 0 && (
                              <Badge tone="gold" className="font-mono">
                                {formatNumber(componentDucats)} ducats
                              </Badge>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </DetailSection>
            )}

            {/* Informations complémentaires */}
            <section className="border-t border-white/[0.06] pt-4">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-500">
                {introduced && (
                  <span>
                    Introduit&nbsp;: <span className="text-slate-400">{introduced}</span>
                  </span>
                )}
                <span>
                  Échange&nbsp;:{' '}
                  <span className="text-slate-400">
                    {item.tradable === true ? 'possible' : 'non échangeable'}
                  </span>
                </span>
                <span>
                  Maîtrisable&nbsp;: <span className="text-slate-400">{canMaster ? 'oui' : 'non'}</span>
                </span>
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-slate-600">
                Données du codex communautaire WarframeStatus (WFCD). Les statistiques affichées sont celles de base,
                sans mods ni améliorations. TennoAtlas n’est pas affilié à Digital Extremes.
              </p>
            </section>
          </div>
        </div>
      </aside>
    </>
  );
}
