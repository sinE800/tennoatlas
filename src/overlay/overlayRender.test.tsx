import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Worldstate } from '@/lib/types';
import { worldstateQueryKey } from '@/features/worldstate/useWorldstate';
import { OverlayApp } from './OverlayApp';

function fixtureWorld(): Worldstate {
  const now = Date.now();
  const iso = (offsetMs: number) => new Date(now + offsetMs).toISOString();
  return {
    cetusCycle: { activation: iso(-30 * 60_000), expiry: iso(40 * 60_000), state: 'night', isDay: false },
    vallisCycle: { activation: iso(-10 * 60_000), expiry: iso(15 * 60_000), state: 'warm', isWarm: true },
    cambionCycle: { activation: iso(-20 * 60_000), expiry: iso(20 * 60_000), state: 'vome' },
    zarimanCycle: { activation: iso(-20 * 60_000), expiry: iso(40 * 60_000), state: 'grineer', isCorpus: false },
    duviriCycle: {
      activation: iso(-60 * 60_000),
      expiry: iso(60 * 60_000),
      state: 'joy',
      choices: [{ category: 'normal', choices: ['Saryn', 'Vauban', 'Nova'] }],
    },
    fissures: [
      {
        id: 'f1',
        activation: iso(-30 * 60_000),
        expiry: iso(4 * 60_000),
        node: 'Ishtar (Venus)',
        missionType: 'Mobile Defense',
        tier: 'Axi',
        enemy: 'Corpus',
        isHard: true,
        isStorm: true,
      },
      {
        id: 'f2',
        activation: iso(-20 * 60_000),
        expiry: iso(35 * 60_000),
        node: 'Spear (Mars)',
        missionType: 'Defense',
        tier: 'Lith',
        enemy: 'Grineer',
      },
    ],
    voidTrader: {
      activation: iso(-24 * 3_600_000),
      expiry: iso(6 * 3_600_000),
      character: "Baro Ki'Teer",
      location: 'Kronia Relay (Saturn)',
    },
    vaultTrader: {
      activation: iso(2 * 3_600_000),
      expiry: iso(48 * 3_600_000),
      character: 'Varzia',
      location: "Maroo's Bazaar (Mars)",
    },
  };
}

function renderOverlay(): string {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  client.setQueryData(worldstateQueryKey('pc', 'fr'), fixtureWorld());
  return renderToString(
    <QueryClientProvider client={client}>
      <OverlayApp />
    </QueryClientProvider>,
  );
}

describe('OverlayApp — rendu serveur', () => {
  it('affiche les cycles, les fissures, les voyageurs et les contrôles', () => {
    const html = renderOverlay();
    expect(html).toContain('>Tenno<span class="text-gradient-gold">Atlas</span>');
    expect(html).toContain('Superposition · ');
    expect(html).toContain('overlay-root');
    expect(html).toContain('overlay-frame');
    expect(html).toContain('data-tauri-drag-region');
    expect(html).toContain('Cycles planétaires');
    expect(html).toContain('Cetus');
    expect(html).toContain('Nuit');
    expect(html).toContain('Vallis');
    expect(html).toContain('Chaud');
    expect(html).toContain('Duviri');
    expect(html).toContain('Choix : Saryn · Vauban · Nova');
    expect(html).toContain('Fissures du Néant');
    expect(html).toContain('Défense mobile');
    expect(html).toContain('Tempête');
    expect(html).toMatch(/2(<!-- -->)? active(<!-- -->)?s?/);
    expect(html).toContain('Voyageurs');
    expect(html).toContain('Baro Ki');
    expect(html).toContain('En visite');
    expect(html).toContain('Varzia');
    expect(html).toContain('Arrive bientôt');
    expect(html).toContain('Aperçu navigateur');
    expect(html).toContain('aria-label="Actualiser les données en direct"');
    expect(html).toContain('aria-label="Fermer la superposition"');
    expect(html).toContain('aria-label="Activer le clic à travers"');
    expect(html).toContain('disabled');
  });
});
