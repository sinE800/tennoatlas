import { useEffect, useRef, useState } from 'react';
import {
  Boxes,
  CheckCircle2,
  Clock,
  Hammer,
  Lock,
  Minus,
  PackageCheck,
  Plus,
  ShieldCheck,
  Target,
  Trash2,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { Badge, Button, ImageWithFallback, ProgressBar } from '@/components/ui';
import { cn, formatNumber, warframeImageUrl } from '@/lib/utils';
import { formatBuildTime, formatDecimal } from '@/features/arsenal/arsenalModel';
import { ComponentKindBadge, QuantityStepper } from './FoundryBits';
import {
  MAX_CRAFT_QUANTITY,
  FOUNDRY_KIND_LABELS,
  recipeKindLabel,
  recipeStatus,
  type FoundryGoal,
  type FoundryStartResult,
  type Recipe,
} from './foundryModel';

export interface FoundryDetailProps {
  recipe: Recipe;
  inventory: Record<string, number>;
  goal: FoundryGoal | null;
  jobCount: number;
  onClose: () => void;
  onAddGoal: (quantity: number) => void;
  onRemoveGoal: () => void;
  onSetInventory: (uniqueName: string, count: number) => void;
  onStart: (quantity: number) => FoundryStartResult;
}

function missingLabel(count: number): string {
  return `Manque ${formatNumber(count)}`;
}

export function FoundryDetail({
  recipe,
  inventory,
  goal,
  jobCount,
  onClose,
  onAddGoal,
  onRemoveGoal,
  onSetInventory,
  onStart,
}: FoundryDetailProps) {
  const [quantity, setQuantity] = useState(1);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error' | 'info'; text: string } | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const status = recipeStatus(recipe, inventory, quantity);
  const buildTimeLabel = formatBuildTime(recipe.buildTime);
  const buildTimeMs = (recipe.buildTime ?? 0) * 1000;
  const canStart = status.ready && jobCount < 24;
  const missingUnits = status.missing.reduce((sum, requirement) => sum + requirement.missing, 0);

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

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [recipe.uniqueName]);

  const handleStart = () => {
    const result = onStart(quantity);
    if (result.ok) {
      setNotice({
        tone: 'ok',
        text:
          buildTimeMs > 0
            ? `Fabrication lancée ×${formatNumber(result.count)}. Fin prévue dans ${formatBuildTime(Math.round(buildTimeMs / 1000)) ?? '—'} (chronomètre local).`
            : `Fabrication lancée ×${formatNumber(result.count)} : prête à récupérer immédiatement.`,
      });
      return;
    }
    if (result.reason === 'missing') {
      setNotice({ tone: 'error', text: 'Stock insuffisant : mettez à jour les quantités ci-dessus puis réessayez.' });
    } else if (result.reason === 'limit') {
      setNotice({ tone: 'error', text: 'Limite de 24 fabrications en cours atteinte. Récupérez ou annulez une fabrication.' });
    } else {
      setNotice({ tone: 'error', text: 'Quantité invalide.' });
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-40 bg-abyss-950/75 backdrop-blur-sm" aria-hidden="true" onClick={onClose} />

      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="foundry-detail-title"
        className="animate-rise fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col border-l border-white/10 bg-[#070d17] shadow-[-30px_0_80px_-30px_rgba(0,0,0,0.95)]"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/[0.07] bg-abyss-900/70 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5 text-xs text-slate-400">
            <Hammer className="h-4 w-4 text-gold-400" aria-hidden="true" />
            <span className="font-medium text-slate-300">Fiche de fabrication</span>
            <span className="hidden text-slate-600 sm:inline" aria-hidden="true">
              ·
            </span>
            <span className="hidden items-center gap-1 sm:inline-flex">
              <Lock className="h-3 w-3" aria-hidden="true" />
              Suivi local
            </span>
          </div>
          <Button ref={closeButtonRef} variant="ghost" size="icon" onClick={onClose} aria-label="Fermer la fiche de fabrication">
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div ref={scrollRef} className="scroll-thin flex-1 overflow-y-auto overscroll-contain">
          {/* En-tête */}
          <div className="relative overflow-hidden border-b border-white/[0.07]">
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(229,183,108,0.14),transparent_58%)]"
            />
            <div className="relative px-5 pb-5 pt-5 sm:px-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5">
                <div className="relative flex h-36 w-28 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-gold-400/15 bg-gold-400/[0.05] sm:h-44 sm:w-36">
                  <ImageWithFallback
                    src={warframeImageUrl(recipe.imageName)}
                    alt={recipe.name}
                    className="h-full w-full object-contain p-2 drop-shadow-[0_16px_24px_rgba(0,0,0,0.55)]"
                    fallback={<span className="font-display text-2xl font-semibold text-slate-500">{recipe.name.slice(0, 1)}</span>}
                    fallbackClassName="flex h-full w-full items-center justify-center"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={recipe.kind === 'warframe' ? 'ice' : 'gold'}>{recipeKindLabel(recipe)}</Badge>
                    <Badge tone="neutral">{FOUNDRY_KIND_LABELS[recipe.kind]}</Badge>
                    {recipe.isPrime && <Badge tone="gold">Prime</Badge>}
                    <Badge tone="neutral">MR {formatNumber(recipe.masteryReq)}</Badge>
                  </div>
                  <h2
                    id="foundry-detail-title"
                    className="mt-2.5 font-display text-2xl font-semibold leading-tight tracking-tight text-slate-50 sm:text-[28px]"
                  >
                    {recipe.name}
                  </h2>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {recipe.credits !== null && (
                      <Badge tone="gold" size="md">
                        {formatNumber(recipe.credits)} crédits
                      </Badge>
                    )}
                    {buildTimeLabel !== null && (
                      <Badge tone="neutral" size="md" icon={<Clock className="h-3 w-3" aria-hidden="true" />}>
                        {buildTimeLabel}
                      </Badge>
                    )}
                    {recipe.rushPrice !== null && (
                      <Badge tone="ice" size="md" icon={<Zap className="h-3 w-3" aria-hidden="true" />}>
                        Accélération · {formatNumber(recipe.rushPrice)} platine
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-6 px-5 py-6 sm:px-6">
            {/* Quantité */}
            <section>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 font-display text-[12px] font-semibold uppercase tracking-[0.14em] text-slate-300">
                  <Boxes className="h-4 w-4 text-ice-400" aria-hidden="true" />
                  Quantité à fabriquer
                </h3>
                <QuantityStepper
                  value={quantity}
                  onChange={(next) => {
                    setQuantity(next);
                    setNotice(null);
                  }}
                  min={1}
                  max={MAX_CRAFT_QUANTITY}
                  label="Quantité à fabriquer"
                />
              </div>
              <div
                className={cn(
                  'flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs leading-relaxed',
                  status.ready
                    ? 'border-mint-400/20 bg-mint-400/[0.06] text-mint-200'
                    : 'border-coral-400/20 bg-coral-400/[0.06] text-slate-200',
                )}
              >
                {status.ready ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-mint-300" aria-hidden="true" />
                ) : (
                  <Wrench className="mt-0.5 h-4 w-4 shrink-0 text-coral-400" aria-hidden="true" />
                )}
                <span>
                  {status.ready
                    ? `Tout est réuni pour fabriquer ${quantity > 1 ? `${formatNumber(quantity)} exemplaires` : 'cet objet'}.`
                    : `Il manque ${formatNumber(missingUnits)} unité${missingUnits > 1 ? 's' : ''} sur ${formatNumber(status.missingCount)} composant${status.missingCount > 1 ? 's' : ''} pour ${quantity > 1 ? `${formatNumber(quantity)} exemplaires` : 'cet objet'}. Ajustez votre stock ci-dessous.`}
                </span>
              </div>
            </section>

            {/* Composants */}
            <section>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 font-display text-[12px] font-semibold uppercase tracking-[0.14em] text-slate-300">
                  <Boxes className="h-4 w-4 text-gold-400" aria-hidden="true" />
                  Composants & ressources
                </h3>
                <span className="text-[10px] text-slate-500">
                  {formatNumber(status.totalCount)} élément{status.totalCount > 1 ? 's' : ''} requis
                </span>
              </div>

              <ul className="space-y-2.5">
                {status.requirements.map((requirement) => {
                  const isBlueprint = requirement.kind === 'blueprint';
                  const enough = requirement.missing === 0;
                  return (
                    <li key={requirement.uniqueName} className="panel-soft rounded-xl p-3">
                      <div className="flex flex-wrap items-start gap-3">
                        <ImageWithFallback
                          src={warframeImageUrl(requirement.imageName)}
                          alt=""
                          className="h-10 w-10 shrink-0 rounded-lg object-contain"
                          fallback={<Boxes className="h-4 w-4 text-slate-500" aria-hidden="true" />}
                          fallbackClassName="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/[0.06] bg-white/[0.03]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-sm font-medium text-slate-100">{requirement.name}</p>
                            <ComponentKindBadge kind={requirement.kind} />
                            {isBlueprint && <Badge tone="neutral">Réutilisable · non consommé</Badge>}
                          </div>
                          <p className="mt-1 text-[11px] text-slate-400">
                            Requis <span className="font-mono text-slate-200">{formatNumber(requirement.count)}</span>
                            <span className="mx-1.5 text-slate-600" aria-hidden="true">
                              ·
                            </span>
                            Stock <span className={cn('font-mono', enough ? 'text-mint-300' : 'text-coral-400')}>{formatNumber(requirement.owned)}</span>
                          </p>
                        </div>
                        <div className="shrink-0">
                          {enough ? (
                            <Badge tone="mint" icon={<CheckCircle2 className="h-3 w-3" aria-hidden="true" />}>
                              Suffisant
                            </Badge>
                          ) : (
                            <Badge tone="coral">{missingLabel(requirement.missing)}</Badge>
                          )}
                        </div>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-white/[0.05] pt-2.5">
                        {isBlueprint ? (
                          requirement.owned < requirement.count ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              icon={<PackageCheck className="h-3.5 w-3.5" aria-hidden="true" />}
                              onClick={() => onSetInventory(requirement.uniqueName, requirement.count)}
                            >
                              Marquer le blueprint possédé
                            </Button>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-[11px] text-mint-300">
                              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                              Blueprint en stock (conservé après fabrication)
                            </span>
                          )
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">Mon stock</span>
                            <div className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-black/20 p-1">
                              <button
                                type="button"
                                aria-label={`Diminuer le stock de ${requirement.name}`}
                                onClick={() => onSetInventory(requirement.uniqueName, Math.max(0, requirement.owned - 1))}
                                disabled={requirement.owned <= 0}
                                className="flex h-6 w-6 items-center justify-center rounded-md text-slate-300 transition hover:bg-white/[0.08] hover:text-white disabled:pointer-events-none disabled:opacity-35"
                              >
                                <Minus className="h-3 w-3" aria-hidden="true" />
                              </button>
                              <input
                                type="number"
                                min={0}
                                max={1_000_000}
                                inputMode="numeric"
                                value={requirement.owned}
                                onChange={(event) =>
                                  onSetInventory(
                                    requirement.uniqueName,
                                    event.target.value === '' ? 0 : Math.max(0, Math.floor(Number(event.target.value))),
                                  )
                                }
                                aria-label={`Stock de ${requirement.name}`}
                                className="h-6 w-16 rounded-md border border-white/10 bg-white/[0.04] px-1 text-center font-mono text-[11px] text-slate-100 outline-none focus:border-ice-400/50"
                              />
                              <button
                                type="button"
                                aria-label={`Augmenter le stock de ${requirement.name}`}
                                onClick={() => onSetInventory(requirement.uniqueName, requirement.owned + 1)}
                                className="flex h-6 w-6 items-center justify-center rounded-md text-slate-300 transition hover:bg-white/[0.08] hover:text-white"
                              >
                                <Plus className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </div>
                            {requirement.missing > 0 && (
                              <button
                                type="button"
                                onClick={() => onSetInventory(requirement.uniqueName, requirement.count)}
                                className="rounded-lg border border-white/10 bg-white/[0.035] px-2 py-1.5 text-[11px] font-medium text-slate-300 transition hover:border-mint-400/30 hover:text-mint-200"
                                title={`Déclarer ${formatNumber(requirement.count)} en stock`}
                              >
                                = requis ({formatNumber(requirement.count)})
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {!enough && requirement.drops.length > 0 && (
                        <div className="mt-2 rounded-lg border border-white/[0.055] bg-black/20 px-2.5 py-2 text-[11px] leading-relaxed text-slate-400">
                          <span className="font-medium text-slate-300">Où l’obtenir :</span>{' '}
                          {requirement.drops
                            .slice(0, 2)
                            .map(
                              (drop) =>
                                `${drop.location}${typeof drop.chance === 'number' && drop.chance > 0 ? ` (${formatDecimal(drop.chance, 1)} %)` : ''}`,
                            )
                            .join(' · ')}
                          {requirement.drops.length > 2 && (
                            <span className="text-slate-500"> · +{requirement.drops.length - 2} autre{requirement.drops.length - 2 > 1 ? 's' : ''} source{requirement.drops.length - 2 > 1 ? 's' : ''} dans le codex</span>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>

            {/* Progression du stock pour la quantité */}
            <section className="panel-soft rounded-xl p-3.5">
              <div className="flex items-center justify-between gap-3">
                <span className="label-caps text-slate-400">Stock prêt pour cette quantité</span>
                <span className="font-mono text-xs text-slate-200">
                  {formatNumber(status.totalCount - status.missingCount)} / {formatNumber(status.totalCount)}
                </span>
              </div>
              <ProgressBar
                value={status.totalCount > 0 ? ((status.totalCount - status.missingCount) / status.totalCount) * 100 : 100}
                className="mt-2.5 h-2"
                barClassName="bg-gradient-to-r from-ice-400 via-gold-300 to-gold-400"
                label="Composants prêts pour cette fabrication"
              />
              <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                {goal
                  ? `Objectif en cours : ×${formatNumber(goal.quantity)}. « Ajouter aux objectifs » cumule la quantité choisie.`
                  : 'Ajoutez cet objet à vos objectifs pour suivre tout ce qu’il vous manque sur la page Forge.'}
              </p>
            </section>

            {notice && (
              <div
                role={notice.tone === 'error' ? 'alert' : 'status'}
                className={cn(
                  'flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs leading-relaxed',
                  notice.tone === 'ok' && 'border-mint-400/25 bg-mint-400/[0.07] text-mint-200',
                  notice.tone === 'info' && 'border-ice-400/25 bg-ice-400/[0.07] text-ice-200',
                  notice.tone === 'error' && 'border-coral-400/25 bg-coral-400/[0.07] text-coral-200',
                )}
              >
                {notice.tone === 'ok' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <Wrench className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>{notice.text}</span>
              </div>
            )}

            {/* Actions */}
            <section className="space-y-2.5 border-t border-white/[0.06] pt-4">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
                <Button
                  variant="primary"
                  icon={<Hammer className="h-4 w-4" aria-hidden="true" />}
                  onClick={handleStart}
                  disabled={!canStart}
                  className="sm:flex-1"
                >
                  {status.ready
                    ? `Lancer la fabrication${quantity > 1 ? ` ×${formatNumber(quantity)}` : ''}`
                    : 'Composants manquants'}
                </Button>
                {goal ? (
                  <Button variant="ghost" icon={<Trash2 className="h-4 w-4" aria-hidden="true" />} onClick={onRemoveGoal}>
                    Retirer des objectifs
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    icon={<Target className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => onAddGoal(quantity)}
                  >
                    Ajouter aux objectifs{quantity > 1 ? ` ×${formatNumber(quantity)}` : ''}
                  </Button>
                )}
              </div>
              {!status.ready && (
                <p className="text-[11px] leading-relaxed text-slate-500">
                  Le lancement est possible quand chaque composant est présent dans votre stock. Les quantités sont celles que vous
                  déclarez : TennoAtlas ne lit jamais votre compte de jeu.
                </p>
              )}
              {jobCount >= 24 && (
                <p role="alert" className="text-[11px] leading-relaxed text-coral-400">
                  Limite de 24 fabrications en cours atteinte. Récupérez ou annulez une fabrication dans la liste.
                </p>
              )}
            </section>

            <section className="border-t border-white/[0.06] pt-4">
              <p className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-500">
                <Lock className="mt-px h-3.5 w-3.5 shrink-0 text-mint-400/80" aria-hidden="true" />
                Chronomètre local, non synchronisé avec le jeu. « Récupérer » ajoute l’objet à votre arsenal possédé ; « Annuler »
                restitue les composants consommés (le blueprint est conservé).
              </p>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-600">
                Recette issue des composants WarframeStatus (WFCD). Les sous-recettes des pièces (Châssis, Canon, etc.) ne sont pas
                fournies par l’API : déclarez ces pièces dans votre stock. Les composants et ressources sont consommés, le blueprint
                est conservé.
              </p>
            </section>
          </div>
        </div>
      </aside>
    </>
  );
}
