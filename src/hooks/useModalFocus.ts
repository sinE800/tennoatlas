import { useEffect, type RefObject } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function focusableIn(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (node) => node.getAttribute('aria-hidden') !== 'true' && (node.offsetWidth > 0 || node.offsetHeight > 0 || node === document.activeElement),
  );
}

/**
 * Comportement commun des fiches modales : focus initial, piège de focus
 * (Tab / Maj+Tab restent dans la fiche), fermeture avec Échap et restitution
 * du focus à l’élément d’origine.
 */
export function useModalFocus(
  containerRef: RefObject<HTMLElement | null>,
  onClose: () => void,
  initialFocusRef?: RefObject<HTMLElement | null>,
): void {
  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const target = initialFocusRef?.current ?? containerRef.current;
    target?.focus({ preventScroll: true });
    return () => {
      previouslyFocused?.focus({ preventScroll: true });
    };
  }, [containerRef, initialFocusRef]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;
      const container = containerRef.current;
      if (!container) return;
      const focusable = focusableIn(container);
      if (focusable.length === 0) {
        event.preventDefault();
        container.focus({ preventScroll: true });
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      const inside = active instanceof Node && container.contains(active);
      // Si le focus est resté sur un élément non tabbable du panneau, on le ramène dans la boucle.
      const activeIsFocusable = active instanceof HTMLElement && focusable.includes(active);
      if (event.shiftKey) {
        if (!inside || !activeIsFocusable || active === first) {
          event.preventDefault();
          last.focus();
        }
      } else if (!inside || !activeIsFocusable || active === last) {
        event.preventDefault();
        first.focus();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [containerRef, onClose]);
}
