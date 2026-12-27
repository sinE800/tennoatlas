import { describe, expect, it } from 'vitest';
import type { Worldstate } from '@/lib/types';
import {
  buildOverlayCycles,
  countdownLabel,
  fissureTierTone,
  getOverlayFissures,
  getOverlayTraders,
  overlaySyncLabel,
  translateMission,
} from './overlayModel';

const NOW = Date.parse('2026-12-26T22:00:00.000Z');

function iso(offsetMs: number): string {
  return new Date(NOW + offsetMs).toISOString();
}

const world: Worldstate = {
  cetusCycle: { activation: iso(-50 * 60_000), expiry: iso(50 * 60_000), state: 'day', isDay: true },
  vallisCycle: { activation: iso(-10 * 60_000), expiry: iso(10 * 60_000), state: 'cold', isWarm: false },
  cambionCycle: { activation: iso(-20 * 60_000), expiry: iso(20 * 60_000), state: 'fass' },
  zarimanCycle: { activation: iso(-30 * 60_000), expiry: iso(30 * 60_000), isCorpus: true },
  duviriCycle: {
    activation: iso(-60 * 60_000),
    expiry: iso(60 * 60_000),
    state: 'anger',
    choices: [
      { category: 'normal', choices: ['Saryn', 'Vauban', 'Nova'] },
      { category: 'hard', choices: ['Dera', 'Cestra'] },
    ],
  },
  fissures: [
    {
      id: 'expired',
      activation: iso(-30 * 60_000),
      expiry: iso(-60_000),
      node: 'Roche (Phobos)',
      missionType: 'Extermination',
      tier: 'Meso',
    },
    {
      id: 'later',
      activation: iso(-10 * 60_000),
      expiry: iso(50 * 60_000),
      node: 'Spear (Mars)',
      missionType: 'Defense',
      tier: 'Lith',
      enemy: 'Grineer',
    },
    {
      id: 'urgent',
      activation: iso(-40 * 60_000),
      expiry: iso(4 * 60_000),
      node: 'Ishtar (Venus)',
      missionType: 'Mobile Defense',
      tier: 'Axi',
      enemy: 'Corpus',
      isHard: true,
      isStorm: true,
    },
    {
      id: 'requiem',
      activation: iso(-10 * 60_000),
      expiry: iso(25 * 60_000),
      node: "Ker (Cérès)",
      missionType: 'Survival',
      tier: 'Requiem',
    },
  ],
  voidTrader: {
    activation: iso(-24 * 60 * 60_000),
    expiry: iso(6 * 60 * 60_000),
    character: "Baro Ki'Teer",
    location: 'Kronia Relay (Saturn)',
  },
  vaultTrader: {
    activation: iso(2 * 60 * 60_000),
    expiry: iso(48 * 60 * 60_000),
    character: 'Varzia',
    location: "Maroo's Bazaar (Mars)",
  },
};

describe('overlayModel — cycles', () => {
  it('construit les cinq cycles avec libellés, icônes, tonalités et progression', () => {
    const cycles = buildOverlayCycles(world, NOW);
    expect(cycles.map((cycle) => cycle.key)).toEqual(['cetus', 'vallis', 'cambion', 'zariman', 'duviri']);
    const cetus = cycles[0];
    expect(cetus.stateLabel).toBe('Jour');
    expect(cetus.icon).toBe('sun');
    expect(cetus.tone).toBe('gold');
    expect(cetus.remainingMs).toBe(50 * 60_000);
    expect(cetus.progress).toBeCloseTo(50, 0);
    expect(cycles[1].stateLabel).toBe('Froid');
    expect(cycles[2].stateLabel).toBe('Fass');
    expect(cycles[3].stateLabel).toBe('Corpus');
    const duviri = cycles[4];
    expect(duviri.stateLabel).toBe('Colère');
    expect(duviri.icon).toBe('anger');
    expect(duviri.detail).toBe('Choix : Saryn · Vauban · Nova');
  });

  it('tolère un monde vide sans exception', () => {
    const cycles = buildOverlayCycles(undefined, NOW);
    expect(cycles).toHaveLength(5);
    for (const cycle of cycles) {
      expect(cycle.stateLabel).toBe('—');
      expect(cycle.endsAt).toBeNull();
      expect(cycle.remainingMs).toBe(0);
      expect(cycle.progress).toBe(0);
    }
  });
});

describe('overlayModel — fissures', () => {
  it('filtre les fissures expirées et trie par fermeture imminente', () => {
    const fissures = getOverlayFissures(world, NOW);
    expect(fissures.map((fissure) => fissure.id)).toEqual(['urgent', 'requiem', 'later']);
    const urgent = fissures[0];
    expect(urgent.urgent).toBe(true);
    expect(urgent.isHard).toBe(true);
    expect(urgent.isStorm).toBe(true);
    expect(urgent.tierLabel).toBe('Axi');
    expect(urgent.tone).toBe('violet');
    expect(urgent.mission).toBe('Défense mobile');
    expect(fissures[2].mission).toBe('Défense');
    expect(fissures[2].urgent).toBe(false);
    expect(fissures[2].enemy).toBe('Grineer');
  });

  it('traduit les missions connues et conserve les autres', () => {
    expect(translateMission('Survival')).toBe('Survie');
    expect(translateMission('Void Cascade')).toBe('Cascade du Néant');
    expect(translateMission('Mission maison')).toBe('Mission maison');
    expect(translateMission('')).toBe('Mission');
  });

  it('associe les paliers aux bonnes tonalités', () => {
    expect(fissureTierTone('Lith')).toBe('ice');
    expect(fissureTierTone('Meso')).toBe('mint');
    expect(fissureTierTone('Neo')).toBe('gold');
    expect(fissureTierTone('Axi')).toBe('violet');
    expect(fissureTierTone('Requiem')).toBe('coral');
    expect(fissureTierTone('Omnia')).toBe('amber');
    expect(fissureTierTone('Inconnu')).toBe('neutral');
  });
});

describe('overlayModel — voyageurs et libellés', () => {
  it('classe Baro en visite et Varzia en approche', () => {
    const traders = getOverlayTraders(world, NOW);
    expect(traders).toHaveLength(2);
    expect(traders[0]).toMatchObject({ key: 'baro', status: 'active', statusLabel: 'En visite', tone: 'gold' });
    expect(traders[0].remainingMs).toBe(6 * 60 * 60_000);
    expect(traders[1]).toMatchObject({ key: 'varzia', status: 'upcoming', statusLabel: 'Arrive bientôt', tone: 'violet' });
    expect(traders[1].remainingMs).toBe(2 * 60 * 60_000);
  });

  it('ignore les voyages terminés', () => {
    const ended: Worldstate = {
      voidTrader: { activation: iso(-72 * 3_600_000), expiry: iso(-3_600_000) },
      vaultTrader: null,
    };
    expect(getOverlayTraders(ended, NOW)).toEqual([]);
  });

  it('formate les compte à rebours et l’état de synchronisation', () => {
    expect(countdownLabel(65_000)).toBe('1:05');
    expect(countdownLabel(0)).toBe('0:00');
    expect(countdownLabel(3 * 3_600_000 + 5 * 60_000)).toBe('3:05:00');
    expect(overlaySyncLabel(0, NOW, false, false)).toBe('En attente de données');
    expect(overlaySyncLabel(NOW - 24_000, NOW, false, false)).toBe('Synchronisé à l’instant');
    expect(overlaySyncLabel(NOW - 3 * 60_000, NOW, false, false)).toBe('Synchronisé il y a 3 min');
    expect(overlaySyncLabel(NOW - 24_000, NOW, true, false)).toBe('Synchronisation…');
    expect(overlaySyncLabel(NOW - 24_000, NOW, false, true)).toBe('Synchronisation partielle');
  });
});
