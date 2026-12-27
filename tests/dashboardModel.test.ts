import { describe, expect, it } from 'vitest';
import {
  activeFissures,
  buildPriorities,
  cycleProgress,
  fissureTierTone,
  resolveCycle,
  translateEnemy,
  translateMissionType,
} from '@/features/dashboard/dashboardModel';
import type { Fissure, Worldstate } from '@/lib/types';

const NOW = Date.parse('2026-12-26T22:00:00.000Z');
const iso = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();

const WORLDSTATE: Worldstate = {
  cetusCycle: { activation: iso(-60), expiry: iso(40), isDay: true, state: 'day' },
  vallisCycle: { activation: iso(-10), expiry: iso(20), isWarm: false, state: 'cold' },
  cambionCycle: { activation: iso(-60), expiry: iso(40), state: 'vome' },
  zarimanCycle: { activation: iso(-60), expiry: iso(90), isCorpus: false, state: 'grineer' },
  earthCycle: { activation: iso(-60), expiry: iso(40), isDay: false, state: 'night' },
  duviriCycle: { activation: iso(-60), expiry: iso(40), state: 'sorrow' },
  sortie: {
    activation: iso(-300),
    expiry: iso(600),
    boss: 'Ambulas',
    faction: 'Corpus',
    variants: [{ node: 'Tharsis (Mars)', missionType: 'Mobile Defense' }, { node: 'Elion (Mercury)', missionType: 'Rescue' }, { node: 'Augustus (Mars)', missionType: 'Interception' }],
  },
  archonHunt: {
    activation: iso(-300),
    expiry: iso(-5),
    boss: 'Boreal',
    faction: 'Grineer',
    missions: [{ node: 'A', type: 'Defense' }],
  },
  arbitration: {
    id: 'arb-1',
    node: 'Tessera (Venus)',
    type: 'Survival',
    enemy: 'Infested',
    expiry: iso(30),
    expired: false,
  },
  steelPath: {
    expiry: iso(500),
    currentReward: { name: 'Umbra Forma Blueprint', cost: 150 },
  },
  voidTrader: {
    character: "Baro Ki'Teer",
    location: 'Kronia Relay (Saturn)',
    activation: iso(120),
    expiry: iso(300),
    inventory: [{ item: 'Primed Continuity', ducats: 350, credits: 200000 }],
  },
  vaultTrader: {
    character: 'Varzia',
    activation: iso(-500),
    expiry: iso(-10),
  },
};

const FISSURES: Fissure[] = [
  { id: 'late', activation: iso(-20), expiry: iso(40), node: 'Z', missionType: 'Extermination', tier: 'Meso', isHard: false },
  { id: 'soon', activation: iso(-20), expiry: iso(4), node: 'B', missionType: 'Defense', tier: 'Axi', isHard: true },
  { id: 'expired', activation: iso(-40), expiry: iso(-1), node: 'X', missionType: 'Spy', tier: 'Lith' },
  { id: 'tie-a', activation: iso(-20), expiry: iso(20), node: 'A (Earth)', missionType: 'Capture', tier: 'Neo' },
  { id: 'bad', activation: iso(-20), expiry: iso(20), node: '', missionType: 'Capture', tier: 'Neo' },
  { id: 'tie-b', activation: iso(-20), expiry: iso(20), node: 'B (Earth)', missionType: 'Capture', tier: 'Neo' },
];

describe('modèle du tableau de bord', () => {
  it('résout les cycles en libellés français', () => {
    expect(resolveCycle('cetus', WORLDSTATE)).toMatchObject({ title: 'Pluies de Cetus', stateLabel: 'Jour', tone: 'gold' });
    expect(resolveCycle('vallis', WORLDSTATE)).toMatchObject({ title: 'Vallées d’Orbis', stateLabel: 'Froid', tone: 'ice' });
    expect(resolveCycle('cambion', WORLDSTATE)).toMatchObject({ stateLabel: 'Vome', tone: 'violet' });
    expect(resolveCycle('zariman', WORLDSTATE)).toMatchObject({ stateLabel: 'Grineer', tone: 'coral' });
    expect(resolveCycle('earth', WORLDSTATE)).toMatchObject({ stateLabel: 'Nuit', tone: 'violet' });
    expect(resolveCycle('duviri', WORLDSTATE)).toMatchObject({ stateLabel: 'Chagrin', tone: 'ice' });
    expect(resolveCycle('duviri', { duviriCycle: { state: 'inconnu' } })).toMatchObject({ stateLabel: 'Inconnu', tone: 'neutral' });
    expect(resolveCycle('cetus', undefined)).toMatchObject({ stateLabel: 'Indisponible', tone: 'neutral' });
  });

  it('borne la progression d’un cycle entre 0 et 100', () => {
    const cycle = { activation: iso(-60), expiry: iso(60) };
    expect(cycleProgress(cycle, NOW)).toBe(50);
    expect(cycleProgress(cycle, NOW - 600 * 60_000)).toBe(0);
    expect(cycleProgress(cycle, NOW + 600 * 60_000)).toBe(100);
    expect(cycleProgress(undefined, NOW)).toBe(0);
    expect(cycleProgress({ activation: iso(10), expiry: iso(-10) }, NOW)).toBe(0);
  });

  it('traduit missions, ennemis et tons de palier', () => {
    expect(translateMissionType('mobile defense')).toBe('Défense mobile');
    expect(translateMissionType('Void Cascade')).toBe('Cascade du Néant');
    expect(translateMissionType('Mission libre')).toBe('Mission libre');
    expect(translateMissionType(null)).toBe('Mission');
    expect(translateEnemy('Infested')).toBe('Infestés');
    expect(translateEnemy('Tenno')).toBe('Tenno');
    expect(translateEnemy('')).toBe('');
    expect(fissureTierTone('Axi')).toBe('coral');
    expect(fissureTierTone('Omnia')).toBe('amber');
    expect(fissureTierTone('Zeta')).toBe('neutral');
  });

  it('trie les fissures actives et écarte les entrées incomplètes', () => {
    const list = activeFissures({ fissures: FISSURES }, NOW);
    expect(list.map((entry) => entry.id)).toEqual(['soon', 'tie-a', 'tie-b', 'late']);
    expect(activeFissures(undefined, NOW)).toEqual([]);
  });

  it('construit les priorités actives sans les missions expirées ou invalides', () => {
    const priorities = buildPriorities(WORLDSTATE, NOW);
    expect(priorities.map((entry) => entry.id)).toEqual(['sortie', 'arbitration', 'steel-path', 'baro']);
    const sortie = priorities.find((entry) => entry.id === 'sortie');
    expect(sortie?.badge).toBe('3 missions');
    expect(sortie?.subtitle).toBe('Ambulas · Corpus');
    const arbitration = priorities.find((entry) => entry.id === 'arbitration');
    expect(arbitration?.subtitle).toBe('Survie · Tessera (Venus) · Infestés');
    const steel = priorities.find((entry) => entry.id === 'steel-path');
    expect(steel?.subtitle).toContain('Umbra Forma Blueprint');
    expect(steel?.subtitle).toContain('150');
    const baro = priorities.find((entry) => entry.id === 'baro');
    expect(baro).toMatchObject({ statusLabel: 'Arrive bientôt', countdownLabel: 'Arrive dans', badge: '1 objet', expiresAt: iso(120) });
    expect(buildPriorities(undefined, NOW)).toEqual([]);
  });

  it('ignore un arbitrage inconnu et un voyageur sans date fiable', () => {
    const priorities = buildPriorities(
      {
        arbitration: { id: 'a', node: 'SolNode12', type: 'Unknown', expired: false, expiry: '+275760-09-13T00:00:00.000Z' },
        voidTrader: { activation: '1970-01-01T00:00:00.000Z', expiry: '+275760-09-13T00:00:00.000Z', location: 'X' },
        vaultTrader: { activation: iso(-50), expiry: iso(90), location: 'Bazar de Maroo', inventory: [] },
      },
      NOW,
    );
    expect(priorities.map((entry) => entry.id)).toEqual(['varzia']);
    expect(priorities[0]).toMatchObject({ statusLabel: 'En visite', countdownLabel: 'Repart dans', badge: undefined });
  });
});
