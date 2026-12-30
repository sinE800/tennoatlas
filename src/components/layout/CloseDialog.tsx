import { useEffect, useRef } from 'react';
import { Minimize2, Power, X } from 'lucide-react';
import { Button } from '@/components/ui';

export type CloseChoice = 'minimize' | 'quit';

interface CloseDialogProps {
  open: boolean;
  busy: CloseChoice | null;
  onMinimize: () => void;
  onQuit: () => void;
  onCancel: () => void;
}

/** Demande à l'utilisateur s'il veut réduire la fenêtre ou quitter l'application pour de bon. */
const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function CloseDialog({ open, busy, onMinimize, onQuit, onCancel }: CloseDialogProps) {
  const minimizeRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  // Focus initial et restitution : ne dépend que de l'ouverture, pas de `busy`.
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusTimer = window.setTimeout(() => minimizeRef.current?.focus(), 30);
    return () => {
      window.clearTimeout(focusTimer);
      previous?.focus?.();
    };
  }, [open]);

  // Quand une action démarre, le bouton focalisé est désactivé : on garde le focus dans le dialogue.
  useEffect(() => {
    if (open && busy !== null) panelRef.current?.focus({ preventScroll: true });
  }, [open, busy]);

  // Échap et piège de focus (Tab / Maj+Tab restent dans le dialogue).
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (busy === null) onCancel();
        return;
      }
      if (event.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusable = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (node) => !node.hasAttribute('disabled') && (node.offsetWidth > 0 || node.offsetHeight > 0 || node === document.activeElement),
      );
      if (focusable.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      const inside = active instanceof Node && panel.contains(active);
      if (event.shiftKey) {
        if (!inside || active === first) {
          event.preventDefault();
          last.focus();
        }
      } else if (!inside || active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="close-dialog-title"
      aria-describedby="close-dialog-description"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Annuler la fermeture"
        disabled={busy !== null}
        onClick={onCancel}
        className="absolute inset-0 h-full w-full animate-fade-in cursor-default bg-abyss-950/75 backdrop-blur-sm disabled:cursor-wait"
      />
      <div ref={panelRef} tabIndex={-1} className="panel relative w-full max-w-md animate-rise p-5 outline-none sm:p-6">
        <button
          type="button"
          aria-label="Annuler"
          disabled={busy !== null}
          onClick={onCancel}
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/[0.06] hover:text-slate-200 disabled:pointer-events-none disabled:opacity-50"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-gold-400/25 bg-gold-400/10 text-gold-300">
          <Power className="h-5 w-5" aria-hidden="true" />
        </span>
        <h2
          id="close-dialog-title"
          className="mt-4 pr-8 font-display text-xl font-semibold tracking-tight text-slate-50"
        >
          Fermer TennoAtlas ?
        </h2>
        <p id="close-dialog-description" className="mt-2 text-sm leading-relaxed text-slate-400">
          Voulez-vous quitter l’application pour de bon ou simplement réduire la fenêtre ?
        </p>

        <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
          <Button
            ref={minimizeRef}
            variant="secondary"
            size="md"
            icon={<Minimize2 className="h-4 w-4" aria-hidden="true" />}
            loading={busy === 'minimize'}
            disabled={busy !== null && busy !== 'minimize'}
            onClick={onMinimize}
            className="w-full"
          >
            Réduire
          </Button>
          <Button
            variant="danger"
            size="md"
            icon={<Power className="h-4 w-4" aria-hidden="true" />}
            loading={busy === 'quit'}
            disabled={busy !== null && busy !== 'quit'}
            onClick={onQuit}
            className="w-full"
          >
            Quitter pour de bon
          </Button>
        </div>

        <p className="mt-3 text-[11px] leading-relaxed text-slate-400">
          « Réduire » garde l’application ouverte dans la barre des tâches. « Quitter pour de bon » arrête l’application et
          la superposition.
        </p>
      </div>
    </div>
  );
}
