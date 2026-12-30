import { useCallback, useEffect, useSyncExternalStore } from 'react';
import type { TabId } from '@/lib/types';
import { isTabId } from './navigation';

function parseHash(hash: string): TabId {
  const clean = hash.replace(/^#\/?/, '').split(/[?/]/)[0]?.trim() ?? '';
  return isTabId(clean) ? clean : 'dashboard';
}

function readHash(): TabId {
  if (typeof window === 'undefined') return 'dashboard';
  return parseHash(window.location.hash);
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

/**
 * Route par hash, sans dépendance externe.
 * Un hash vide ou inconnu est normalisé vers #/dashboard sans recharger la page.
 */
export function useHashRoute(): TabId {
  const tab = useSyncExternalStore(subscribe, readHash, () => 'dashboard' as TabId);

  useEffect(() => {
    const normalize = () => {
      const current = parseHash(window.location.hash);
      const expected = `#/${current}`;
      if (window.location.hash !== expected) {
        window.history.replaceState(null, '', expected);
      }
    };
    normalize();
    window.addEventListener('hashchange', normalize);
    return () => window.removeEventListener('hashchange', normalize);
  }, [tab]);

  return tab;
}

/** Navigation programmatique (les liens de l'interface utilisent de simples ancres #/onglet). */
export function useNavigateTab(): (tab: TabId) => void {
  return useCallback((next: TabId) => {
    if (window.location.hash !== `#/${next}`) {
      window.location.hash = `#/${next}`;
    }
  }, []);
}
