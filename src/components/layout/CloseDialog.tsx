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
export function CloseDialog({ open, busy, onMinimize, onQuit, onCancel }: CloseDialogProps) {
  const minimizeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusTimer = window.setTimeout(() => minimizeRef.current?.focus(), 30);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (busy === null) onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      previous?.focus?.();
    };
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
      <div className="panel relative w-full max-w-md animate-rise p-5 sm:p-6">
        <button
          type="button"
          aria-label="Annuler"
          disabled={busy !== null}
          onClick={onCancel}
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-white/[0.06] hover:text-slate-200 disabled:pointer-events-none disabled:opacity-50"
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

        <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
          « Réduire » garde l’application ouverte dans la barre des tâches. « Quitter pour de bon » arrête l’application et
          la superposition.
        </p>
      </div>
    </div>
  );
}
