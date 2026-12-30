import { describe, expect, it } from 'vitest';
import type { WarframeItem, WeaponItem } from '@/lib/types';
import {
  MAX_MASTERY_RANK,
  availableMasteryTargets,
  buildCollectionRows,
  buildMasteryTargets,
  computeCollectionTotals,
  computeMastery,
  masteryPointsForItem,
  masteryRankForPoints,
  masteryRankLabel,
  masteryThreshold,
  planNextRank,
} from '@/features/progress/progressModel';

const frame = (overrides: Partial<WarframeItem> & Pick<WarframeItem, 'uniqueName' | 'name'>): WarframeItem => ({
  category: 'Warframes',
  masterable: true,
  masteryReq: 0,
  isPrime: false,
  ...overrides,
});

const weapon = (overrides: Partial<WeaponItem> & Pick<WeaponItem, 'uniqueName' | 'name'>): WeaponItem => ({
  category: 'Primary',
  type: 'Rifle',
  masterable: true,
  masteryReq: 0,
  isPrime: false,
  ...overrides,
});

const FRAMES: WarframeItem[] = [
  frame({ uniqueName: '/f/excalibur', name: 'Excalibur' }),
  frame({ uniqueName: '/f/rhino-prime', name: 'Rhino Prime', isPrime: true, masteryReq: 5 }),
  frame({ uniqueName: '/f/helminth', name: 'Helminth', masterable: false }),
];

const WEAPONS: WeaponItem[] = [
  weapon({ uniqueName: '/w/boltor', name: 'Boltor', masteryReq: 2 }),
  weapon({ uniqueName: '/w/braton-prime', name: 'Braton Prime', masteryReq: 15, maxLevelCap: 40, isPrime: true }),
  weapon({ uniqueName: '/w/lato', name: 'Lato', category: 'Secondary', type: 'Pistol', masteryReq: 0 }),
  weapon({ uniqueName: '/w/zaw', name: 'Zaw Strike', masterable: false }),
  weapon({ uniqueName: '/w/skana', name: 'Skana', category: 'Melee', type: 'Melee', masteryReq: 0 }),
];

const MASTERED = new Set(['/f/excalibur', '/w/boltor', '/w/braton-prime', '/inconnu']);
const OWNED = new Set(['/f/excalibur', '/w/braton-prime', '/w/lato']);

describe('progressModel — rangs de maîtrise', () => {
  it('applique les seuils officiels jusqu’au rang légendaire 6', () => {
    expect(masteryThreshold(0)).toBe(0);
    expect(masteryThreshold(1)).toBe(2_500);
    expect(masteryThreshold(2)).toBe(10_000);
    expect(masteryThreshold(3)).toBe(22_500);
    expect(masteryThreshold(10)).toBe(250_000);
    expect(masteryThreshold(30)).toBe(2_250_000);
    expect(masteryThreshold(31)).toBe(2_397_500);
    expect(masteryThreshold(36)).toBe(3_135_000);
    expect(masteryThreshold(99)).toBe(3_135_000);
  });

  it('convertit les points en rang et formate le libellé', () => {
    expect(masteryRankForPoints(0)).toBe(0);
    expect(masteryRankForPoints(2_499)).toBe(0);
    expect(masteryRankForPoints(2_500)).toBe(1);
    expect(masteryRankForPoints(9_999)).toBe(1);
    expect(masteryRankForPoints(10_000)).toBe(2);
    expect(masteryRankForPoints(2_250_000)).toBe(30);
    expect(masteryRankForPoints(2_397_500)).toBe(31);
    expect(masteryRankForPoints(99_000_000)).toBe(MAX_MASTERY_RANK);
    expect(masteryRankLabel(12)).toBe('MR 12');
    expect(masteryRankLabel(31)).toBe('Légendaire 1 · MR 31');
    expect(masteryRankLabel(36)).toBe('Légendaire 6 · MR 36');
  });

  it('attribue les points par objet, armes surclassées incluses', () => {
    expect(masteryPointsForItem('warframe', {})).toBe(6_000);
    expect(masteryPointsForItem('warframe', { maxLevelCap: 40 })).toBe(8_000);
    expect(masteryPointsForItem('weapon', {})).toBe(3_000);
    expect(masteryPointsForItem('weapon', { maxLevelCap: 40 })).toBe(4_000);
    expect(masteryPointsForItem('weapon', { maxLevelCap: 30 })).toBe(3_000);
    expect(masteryPointsForItem('warframe', { masterable: false })).toBe(0);
    expect(masteryPointsForItem('weapon', { masterable: false, maxLevelCap: 40 })).toBe(0);
  });
});

describe('progressModel — synthèse et objectifs', () => {
  it('calcule le rang, la progression et la complétion du codex', () => {
    const summary = computeMastery(FRAMES, WEAPONS, MASTERED);
    expect(summary.points).toBe(13_000);
    expect(summary.rank).toBe(2);
    expect(summary.rankLabel).toBe('MR 2');
    expect(summary.nextRankLabel).toBe('MR 3');
    expect(summary.currentFloor).toBe(10_000);
    expect(summary.nextThreshold).toBe(22_500);
    expect(summary.pointsForNext).toBe(12_500);
    expect(summary.pointsIntoRank).toBe(3_000);
    expect(summary.pointsToNext).toBe(9_500);
    expect(summary.rankProgressPercent).toBeCloseTo(24, 5);
    expect(summary.totalPossible).toBe(25_000);
    expect(summary.remainingPossible).toBe(12_000);
    expect(summary.completionPercent).toBeCloseTo((13_000 / 25_000) * 100, 5);
    expect(summary).toMatchObject({
      framesMastered: 1,
      framesTotal: 2,
      weaponsMastered: 2,
      weaponsTotal: 4,
      masteredCount: 3,
      masterableCount: 6,
      legendary: false,
    });
  });

  it('gère un codex vide et un rang maximal', () => {
    const empty = computeMastery([], [], new Set());
    expect(empty).toMatchObject({ points: 0, rank: 0, totalPossible: 0, completionPercent: 0, rankProgressPercent: 0 });

    const all = new Set([...FRAMES, ...WEAPONS].filter((item) => item.masterable !== false).map((item) => item.uniqueName));
    const maxed = computeMastery(FRAMES, WEAPONS, all);
    expect(maxed.points).toBe(25_000);
    expect(maxed.completionPercent).toBe(100);
    expect(maxed.rank).toBe(3);
    expect(maxed.masteredCount).toBe(maxed.masterableCount);
  });

  it('liste les objets non maîtrisés et planifie le rang suivant', () => {
    const targets = buildMasteryTargets(FRAMES, WEAPONS, MASTERED, OWNED);
    expect(targets.map((target) => target.name).sort()).toEqual(['Lato', 'Rhino Prime', 'Skana']);
    expect(targets.find((target) => target.name === 'Lato')?.owned).toBe(true);
    expect(targets.find((target) => target.name === 'Rhino Prime')).toMatchObject({ kind: 'warframe', isPrime: true, masteryReq: 5, points: 6_000, owned: false });

    const unlocked = availableMasteryTargets(targets, 2);
    expect(unlocked.map((target) => target.name)).toEqual(['Lato', 'Skana']);
    expect(availableMasteryTargets(targets, 5).map((target) => target.name)).toEqual(['Rhino Prime', 'Lato', 'Skana']);

    const partial = planNextRank(targets, 2, 9_500);
    expect(partial.enough).toBe(false);
    expect(partial.pointsCovered).toBe(6_000);
    expect(partial.picks).toHaveLength(2);

    const enough = planNextRank(targets, 5, 12_000);
    expect(enough.enough).toBe(true);
    expect(enough.pointsCovered).toBe(12_000);
    expect(enough.picks.map((target) => target.name)).toEqual(['Rhino Prime', 'Lato', 'Skana']);

    expect(planNextRank(targets, 2, 0)).toEqual({ picks: [], pointsCovered: 0, enough: true });
    expect(planNextRank(targets, 0, 3_000)).toMatchObject({ pointsCovered: 3_000, enough: true });
    expect(planNextRank(targets, 0, 3_000).picks.map((target) => target.name)).toEqual(['Lato']);
    expect(planNextRank([], 0, 3_000)).toEqual({ picks: [], pointsCovered: 0, enough: false });
  });

  it('calcule les statistiques de collection par catégorie', () => {
    const totals = computeCollectionTotals(FRAMES, WEAPONS, OWNED, MASTERED);
    expect(totals).toEqual({
      framesOwned: 1,
      framesMastered: 1,
      weaponsOwned: 2,
      weaponsMastered: 2,
      ownedTotal: 3,
      masteredTotal: 3,
      totalItems: 6,
      framesTotal: 2,
      weaponsTotal: 4,
      primesOwned: 1,
      primesMastered: 1,
      primesTotal: 2,
    });

    const rows = buildCollectionRows(FRAMES, WEAPONS, OWNED, MASTERED);
    expect(rows.map((row) => row.key)).toEqual(['warframes', 'Primary', 'Secondary', 'Melee', 'prime']);
    expect(rows[0]).toMatchObject({ label: 'Warframes', owned: 1, mastered: 1, total: 2, percent: 50 });
    expect(rows[1]).toMatchObject({ label: 'Primaires', owned: 1, mastered: 2, total: 2, percent: 100 });
    expect(rows[2]).toMatchObject({ label: 'Secondaires', owned: 1, mastered: 0, total: 1, percent: 0 });
    expect(rows[3]).toMatchObject({ label: 'Mêlée', owned: 0, mastered: 0, total: 1 });
    expect(rows[4]).toMatchObject({ label: 'Prime (Warframes & armes)', owned: 1, mastered: 1, total: 2, percent: 50 });
  });
});
