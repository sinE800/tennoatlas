import { useState } from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Info,
  Layers,
  Monitor,
  MousePointerClick,
  Pin,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui';
import { hideOverlay, isDesktop, setOverlayClickThrough, showOverlay, toggleOverlay } from '@/lib/desktop';
import { safeErrorMessage } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { InlineFeedback, SettingsCard, Toggle } from './SettingsControls';

type ActionKey = 'show' | 'hide' | 'toggle';

interface Feedback {
  tone: 'ok' | 'error' | 'info';
  text: string;
}

export function OverlaySettingsCard() {
  const overlay = useAppStore((state) => state.overlay);
  const setOverlayPreferences = useAppStore((state) => state.setOverlayPreferences);
  const desktop = isDesktop();
  const [busy, setBusy] = useState<ActionKey | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const opacityPercent = Math.round(overlay.opacity * 100);

  const runAction = async (action: ActionKey) => {
    if (busy) return;
    setBusy(action);
    setFeedback(null);
    try {
      if (action === 'show') await showOverlay();
      else if (action === 'hide') await hideOverlay();
      else await toggleOverlay();
      setFeedback({
        tone: 'ok',
        text: desktop
          ? action === 'hide'
            ? 'Superposition masquée.'
            : action === 'show'
              ? 'Superposition affichée au premier plan.'
              : 'Superposition basculée.'
          : action === 'toggle'
            ? 'Fenêtre d’aperçu basculée.'
            : action === 'hide'
              ? 'Fenêtre d’aperçu fermée.'
              : 'Fenêtre d’aperçu ouverte.',
      });
    } catch (error) {
      setFeedback({ tone: 'error', text: safeErrorMessage(error) });
    } finally {
      setBusy(null);
    }
  };

  const handleClickThrough = async (next: boolean) => {
    setOverlayPreferences({ clickThrough: next });
    setFeedback(null);
    if (!desktop) return;
    try {
      await setOverlayClickThrough(next);
      setFeedback({
        tone: next ? 'info' : 'ok',
        text: next
          ? 'Clic à travers activé. Utilisez Ctrl+Maj+O pour masquer la superposition et reprendre la main.'
          : 'Clic à travers désactivé : la superposition intercepte à nouveau la souris.',
      });
    } catch (error) {
      setOverlayPreferences({ clickThrough: !next });
      setFeedback({ tone: 'error', text: `Impossible de modifier le clic à travers : ${safeErrorMessage(error)}` });
    }
  };

  const noSections = !overlay.showCycles && !overlay.showFissures && !overlay.showTrader;

  return (
    <SettingsCard
      icon={<Monitor className="h-5 w-5" aria-hidden="true" />}
      title="Superposition"
      description="Un panneau compact, transparent et toujours au premier plan pour suivre l’essentiel pendant que vous jouez."
      contentClassName="space-y-5"
    >
      {/* Aperçu illustratif */}
      <div className="relative overflow-hidden rounded-2xl border border-white/[0.07] bg-[radial-gradient(120%_100%_at_100%_0%,rgba(103,214,255,0.13),transparent_55%),linear-gradient(155deg,#0b1526,#050910)] p-3.5 sm:p-4">
        <div className="bg-grid-faint pointer-events-none absolute inset-0 opacity-35" aria-hidden="true" />
        <div className="relative mb-3 flex items-center justify-between gap-2">
          <p className="label-caps">Aperçu illustratif</p>
          <span className="font-mono text-[10px] text-slate-400">Opacité {opacityPercent} %</span>
        </div>
        <div className="relative flex justify-center sm:justify-end">
          <div
            className="w-full max-w-[272px] rounded-2xl border border-white/10 bg-[#07101d]/95 p-3 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.95)] backdrop-blur-md"
            style={{ opacity: overlay.opacity }}
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] pb-2.5">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg border border-gold-400/25 bg-gold-400/10 text-gold-300">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                </span>
                <span className="font-display text-xs font-semibold tracking-tight text-slate-100">TennoAtlas</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full border border-mint-400/20 bg-mint-400/10 px-1.5 py-0.5 text-[9px] font-medium leading-none text-mint-300">
                  <span className="h-1 w-1 rounded-full bg-mint-400" aria-hidden="true" />
                  Direct
                </span>
                <span className="flex h-5 w-5 items-center justify-center rounded-md border border-white/10 bg-white/[0.04] text-slate-400">
                  <X className="h-2.5 w-2.5" aria-hidden="true" />
                </span>
              </div>
            </div>

            <div className="mt-2.5 space-y-2">
              {noSections ? (
                <p className="rounded-lg border border-dashed border-white/10 px-2.5 py-3 text-center text-[10px] text-slate-400">
                  Toutes les sections sont masquées.
                </p>
              ) : (
                <>
                  {overlay.showCycles && (
                    <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.03] px-2.5 py-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-ice-400/20 bg-ice-400/10 text-ice-300">
                        <Eye className="h-3 w-3" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium leading-tight text-slate-200">Cycles planétaires</p>
                        {!overlay.compact && (
                          <p className="mt-0.5 truncate text-[9px] leading-tight text-slate-400">Cetus, Vallis, Cambion, Zariman…</p>
                        )}
                      </div>
                    </div>
                  )}
                  {overlay.showFissures && (
                    <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.03] px-2.5 py-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-gold-400/20 bg-gold-400/10 text-gold-300">
                        <Layers className="h-3 w-3" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium leading-tight text-slate-200">Fissures du Néant</p>
                        {!overlay.compact && (
                          <p className="mt-0.5 truncate text-[9px] leading-tight text-slate-400">Les plus proches de l’expiration</p>
                        )}
                      </div>
                    </div>
                  )}
                  {overlay.showTrader && (
                    <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.03] px-2.5 py-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-violet-400/20 bg-violet-400/10 text-violet-300">
                        <Pin className="h-3 w-3" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium leading-tight text-slate-200">Baro & Varzia</p>
                        {!overlay.compact && (
                          <p className="mt-0.5 truncate text-[9px] leading-tight text-slate-400">Compte à rebours des marchands</p>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="mt-2.5 flex items-center justify-between border-t border-white/[0.07] pt-2 text-[9px] text-slate-400">
              <span>Glisser pour déplacer</span>
              <span className="kbd !text-[9px]">Ctrl+Maj+O</span>
            </div>
          </div>
        </div>
      </div>

      {/* Opacité */}
      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <label htmlFor="overlay-opacity" className="flex items-center gap-2 text-sm font-medium text-slate-100">
            <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            Opacité du panneau
          </label>
          <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-xs text-gold-200">
            {opacityPercent} %
          </span>
        </div>
        <input
          id="overlay-opacity"
          type="range"
          min={0.5}
          max={1}
          step={0.02}
          value={overlay.opacity}
          onChange={(event) => setOverlayPreferences({ opacity: Number(event.target.value) })}
          className="h-1.5 w-full cursor-pointer accent-gold-400"
          aria-valuetext={`${opacityPercent} pour cent`}
        />
        <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-400">
          <span>50 %</span>
          <span>100 %</span>
        </div>
      </div>

      {/* Sections affichées */}
      <div className="space-y-3.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
        <p className="label-caps">Sections affichées</p>
        <Toggle
          label="Mode compact"
          description="Masque les descriptions pour garder l’essentiel à l’écran."
          checked={overlay.compact}
          onChange={(compact) => setOverlayPreferences({ compact })}
        />
        <div className="hairline" aria-hidden="true" />
        <Toggle
          label="Cycles planétaires"
          description="Cetus, Vallis, Cambion, Zariman et Duviri."
          checked={overlay.showCycles}
          onChange={(showCycles) => setOverlayPreferences({ showCycles })}
        />
        <Toggle
          label="Fissures du Néant"
          description="Les fissures actives triées par expiration."
          checked={overlay.showFissures}
          onChange={(showFissures) => setOverlayPreferences({ showFissures })}
        />
        <Toggle
          label="Baro Ki’Teer & Varzia"
          description="Présence et compte à rebours des marchands."
          checked={overlay.showTrader}
          onChange={(showTrader) => setOverlayPreferences({ showTrader })}
        />
      </div>

      {/* Clic à travers */}
      <div className="space-y-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
        <Toggle
          label={desktop ? 'Clic à travers' : 'Clic à travers (bureau uniquement)'}
          description={
            desktop
              ? 'Les clics de souris traversent la superposition. Utilisez Ctrl+Maj+O pour la masquer et reprendre la main.'
              : 'Disponible dans l’application de bureau. Dans le navigateur, la superposition s’ouvre dans une fenêtre séparée.'
          }
          checked={overlay.clickThrough}
          onChange={(next) => void handleClickThrough(next)}
          disabled={!desktop}
        />
        {desktop && overlay.clickThrough && (
          <div className="flex items-start gap-2 rounded-xl border border-gold-400/20 bg-gold-400/[0.06] px-3 py-2.5 text-[11px] leading-relaxed text-gold-200">
            <MousePointerClick className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Mode clic à travers actif : la superposition n’intercepte plus la souris. Appuyez sur Ctrl+Maj+O pour la masquer.</span>
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2">
        {desktop ? (
          <>
            <Button
              variant="primary"
              size="md"
              icon={<Eye className="h-4 w-4" aria-hidden="true" />}
              loading={busy === 'show'}
              disabled={busy !== null && busy !== 'show'}
              onClick={() => void runAction('show')}
            >
              Afficher
            </Button>
            <Button
              variant="secondary"
              size="md"
              icon={<Monitor className="h-4 w-4" aria-hidden="true" />}
              loading={busy === 'toggle'}
              disabled={busy !== null && busy !== 'toggle'}
              onClick={() => void runAction('toggle')}
            >
              Basculer
            </Button>
            <Button
              variant="ghost"
              size="md"
              icon={<EyeOff className="h-4 w-4" aria-hidden="true" />}
              loading={busy === 'hide'}
              disabled={busy !== null && busy !== 'hide'}
              onClick={() => void runAction('hide')}
            >
              Masquer
            </Button>
          </>
        ) : (
          <Button
            variant="primary"
            size="md"
            icon={<Monitor className="h-4 w-4" aria-hidden="true" />}
            loading={busy === 'show'}
            onClick={() => void runAction('show')}
          >
            Ouvrir la superposition
          </Button>
        )}
      </div>

      {feedback && <InlineFeedback tone={feedback.tone}>{feedback.text}</InlineFeedback>}

      <div className="flex items-start gap-2 rounded-xl border border-white/[0.06] bg-black/15 px-3 py-2.5 text-[11px] leading-relaxed text-slate-400">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ice-400/80" aria-hidden="true" />
        <span>
          La superposition reste visible au-dessus de Warframe en mode fenêtré ou sans bordure. Le plein écran exclusif peut la
          masquer. Raccourci global dans l’application de bureau : <span className="kbd">Ctrl+Maj+O</span>.
        </span>
      </div>

      {!desktop && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-400/20 bg-amber-400/[0.05] px-3 py-2.5 text-[11px] leading-relaxed text-amber-300">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Mode navigateur : la superposition s’ouvre dans une fenêtre popup. Les réglages ci-dessus s’y appliquent en direct.
          </span>
        </div>
      )}
    </SettingsCard>
  );
}
