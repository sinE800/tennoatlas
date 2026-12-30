import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { OverlayApp } from './OverlayApp';
import { startCrossWindowSync, useAppStore } from '@/store/useAppStore';
import '../index.css';
import './overlay.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 10 * 60_000,
      retry: 1,
      refetchOnWindowFocus: true,
      // Hors-ligne, la superposition doit afficher l'erreur au lieu de rester en pause.
      networkMode: 'always',
    },
  },
});

// Le clic à travers est une aide ponctuelle : il ne doit jamais être conservé
// d'un lancement à l'autre, sinon le cadenas devient inatteignable.
if (useAppStore.getState().overlay.clickThrough) {
  useAppStore.getState().setOverlayPreferences({ clickThrough: false });
}

startCrossWindowSync();

const container = document.getElementById('overlay-root');
if (container) {
  createRoot(container).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <OverlayApp />
      </QueryClientProvider>
    </StrictMode>,
  );
}
