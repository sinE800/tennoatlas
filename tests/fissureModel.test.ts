import { describe, expect, it } from 'vitest';
import {
  ALL_TIERS,
  DEFAULT_FILTERS,
  buildRecruitmentMessage,
  collectTiers,
  computeSummary,
  computeTierCounts,
  enemyLabel,
  filterFissures,
  getActiveFissures,
  getFissureProgress,
  getTierMeta,
  getUrgency,
  isFissureActive,
  missionTypeLabel,
} from '@/features/fissures/fissureModel';
import type { Fissure } from '@/lib/types';

const NOW = Date.parse('2026-12-26T22:00:00.000Z');
const iso = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();

function fissure(overrides: Partial<Fissure> & Pick<Fissure, 'id'>): Fissure {
  return {
    activation: iso(-30),
    expiry: iso(40),
    node: 'Tessera (Venus)',
    missionType: 'Defense',
    enemy: 'Corpus',
    tier: 'Lith',
    ...overrides,
  };
}

const FIXTURES: Fissure[] = [
  fissure({ id: 'neo-hard-late', tier: 'Neo', expiry: iso(50), isHard: true, missionType: 'Survival', node: 'Yuvarium (Lua)', enemy: 'Grineer' }),
  fissure({ id: 'lith-storm-first', tier: 'Lith', expiry: iso(4), isStorm: true, missionType: 'Extermination', node: 'E Prime (Earth)' }),
  fissure({ id: 'axi-hard', tier: 'Axi', expiry: iso(25), isHard: true, missionType: 'Defense', node: 'Stephano (Uranus)' }),
  fissure({ id: 'meso', tier: 'Meso', expiry: iso(12), missionType: 'Spy', node: 'Bode (Ceres)', enemy: 'Grineer' }),
  fissure({ id: 'expired', tier: 'Requiem', expiry: iso(-1) }),
  fissure({ id: 'omnia', tier: 'Omnia', expiry: iso(75), missionType: 'Convoy_defense', node: 'TauNode156', enemy: 'The Murmur' }),
];

describe('modèle des fissures', () => {
  it('ne garde que les fissures actives, triées par fermeture imminente', () => {
    expect(isFissureActive(FIXTURES[0], NOW)).toBe(true);
    expect(isFissureActive(FIXTURES[4], NOW)).toBe(false);
    const active = getActiveFissures(FIXTURES, NOW);
    expect(active.map((entry) => entry.id)).toEqual(['lith-storm-first', 'meso', 'axi-hard', 'neo-hard-late', 'omnia']);
    expect(getActiveFissures(null, NOW)).toEqual([]);
  });

  it('ordonne les paliers connus puis les paliers inconnus', () => {
    expect(collectTiers(FIXTURES)).toEqual(['Lith', 'Meso', 'Neo', 'Axi', 'Requiem', 'Omnia']);
    expect(collectTiers([fissure({ id: 'x', tier: 'Zeta' }), fissure({ id: 'y', tier: 'Lith' })])).toEqual(['Lith', 'Zeta']);
    expect(getTierMeta('Inconnu').label).toBe('Inconnu');
    expect(getTierMeta('Axi').label).toBe('Axi');
  });

  it('filtre par palier, Tranchant d’Acier, Tempête et recherche insensible aux accents', () => {
    const byTier = filterFissures(FIXTURES, { ...DEFAULT_FILTERS, tier: 'Neo' }, NOW);
    expect(byTier.map((entry) => entry.id)).toEqual(['neo-hard-late']);

    const hard = filterFissures(FIXTURES, { ...DEFAULT_FILTERS, steelPath: true }, NOW);
    expect(hard.map((entry) => entry.id)).toEqual(['axi-hard', 'neo-hard-late']);

    const storm = filterFissures(FIXTURES, { ...DEFAULT_FILTERS, storm: true }, NOW);
    expect(storm.map((entry) => entry.id)).toEqual(['lith-storm-first']);

    const defense = filterFissures(FIXTURES, { ...DEFAULT_FILTERS, query: 'defense' }, NOW);
    // « Convoy_defense » contient aussi « defense » et reste donc trouvé par la recherche.
    expect(defense.map((entry) => entry.id)).toEqual(['axi-hard', 'omnia']);
    expect(missionTypeLabel('Convoy_defense')).toBe('Défense de convoi');

    const combined = filterFissures(
      FIXTURES,
      { ...DEFAULT_FILTERS, tier: 'Neo', steelPath: true, query: 'survie lua' },
      NOW,
    );
    expect(combined.map((entry) => entry.id)).toEqual(['neo-hard-late']);

    expect(filterFissures(FIXTURES, { ...DEFAULT_FILTERS, tier: ALL_TIERS, query: 'introuvable' }, NOW)).toEqual([]);
  });

  it('compte les paliers selon les filtres hors palier et calcule le résumé', () => {
    const counts = computeTierCounts(FIXTURES, { ...DEFAULT_FILTERS, steelPath: true }, NOW);
    expect(counts).toEqual({ Axi: 1, Neo: 1 });
    const summary = computeSummary(FIXTURES, NOW);
    expect(summary.active).toBe(5);
    expect(summary.hard).toBe(2);
    expect(summary.storm).toBe(1);
    expect(summary.next?.id).toBe('lith-storm-first');
    expect(computeSummary(null, NOW)).toEqual({ active: 0, hard: 0, storm: 0, next: null });
  });

  it('calcule la jauge, l’urgence et le message de recrutement', () => {
    const f = fissure({ id: 'progress', activation: iso(-40), expiry: iso(40), isHard: true, isStorm: true });
    expect(getFissureProgress(f, NOW)).toBe(50);
    expect(getFissureProgress(f, NOW + 200 * 60_000)).toBe(0);
    expect(getFissureProgress(fissure({ id: 'bad', activation: 'n/a', expiry: 'n/a' }), NOW)).toBeNull();

    expect(getUrgency(4 * 60_000 + 59_000)).toBe('critical');
    expect(getUrgency(5 * 60_000)).toBe('soon');
    expect(getUrgency(14 * 60_000 + 59_000)).toBe('soon');
    expect(getUrgency(15 * 60_000)).toBe('calm');

    const message = buildRecruitmentMessage(f, NOW);
    expect(message).toContain('Fissure Lith (Tranchant d’Acier, Tempête)');
    expect(message).toContain('Tessera (Venus)');
    expect(message).toContain('Défense');
    expect(message).toContain('40:00 restantes');
    expect(message).toContain('Cherche escouade !');
  });

  it('traduit les libellés métier, y compris les missions récentes', () => {
    expect(missionTypeLabel('Defense')).toBe('Défense');
    expect(missionTypeLabel('Void Cascade')).toBe('Cascade du Néant');
    expect(missionTypeLabel('Convoy_defense')).toBe('Défense de convoi');
    expect(missionTypeLabel('TypeInconnu')).toBe('TypeInconnu');
    expect(missionTypeLabel(null)).toBe('Mission');
    expect(enemyLabel('Infested')).toBe('Infestés');
    expect(enemyLabel('The Murmur')).toBe('Murmure');
    expect(enemyLabel('FactionInconnue')).toBe('FactionInconnue');
    expect(enemyLabel(undefined)).toBe('');
  });
});
