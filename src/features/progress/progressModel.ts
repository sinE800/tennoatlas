import type { WarframeItem, WeaponItem } from '@/lib/types';
import { WEAPON_CATEGORY_LABELS, WEAPON_CATEGORIES, frameCategoryOf } from '@/features/arsenal/arsenalModel';

/**
 * Modèle de progression et de statistiques locales.
 *
 * Le rang de maîtrise est estimé à partir des objets cochés « maîtrisés » dans
 * l'Arsenal, au rang maximal (30, ou 40 pour les armes surclassées). Les points
 * de la Carte stellaire, des junctions et des intrinsèques ne sont pas comptés :
 * aucun de ces éléments n'est disponible dans une API publique de compte.
 */

export const MAX_MASTERY_RANK = 36;
export const WARFRAME_MASTERY_RATE = 200;
export const WEAPON_MASTERY_RATE = 100;

/** Points cumulés requis pour atteindre un rang (0 à 36). */
export function masteryThreshold(rank: number): number {
  if (!Number.isFinite(rank) || rank <= 0) return 0;
  const whole = Math.floor(rank);
  if (whole <= 30) return 2500 * whole * whole;
  return 2_250_000 + (Math.min(whole, MAX_MASTERY_RANK) - 30) * 147_500;
}

export function masteryRankForPoints(points: number): number {
  const safe = Number.isFinite(points) ? Math.max(0, Math.floor(points)) : 0;
  let rank = 0;
  while (rank < MAX_MASTERY_RANK && safe >= masteryThreshold(rank + 1)) rank += 1;
  return rank;
}

export function masteryRankLabel(rank: number): string {
  const whole = Math.max(0, Math.floor(rank));
  return whole > 30 ? `Légendaire ${whole - 30} · MR ${whole}` : `MR ${whole}`;
}

/** Points de maîtrise d'un objet monté à son rang maximal. */
export function masteryPointsForItem(
  kind: 'warframe' | 'weapon',
  item: { maxLevelCap?: number; masterable?: boolean },
): number {
  if (item.masterable === false) return 0;
  const cap =
    typeof item.maxLevelCap === 'number' && Number.isFinite(item.maxLevelCap) && item.maxLevelCap > 30
      ? Math.floor(item.maxLevelCap)
      : 30;
  return (kind === 'warframe' ? WARFRAME_MASTERY_RATE : WEAPON_MASTERY_RATE) * cap;
}

export interface MasterySummary {
  points: number;
  rank: number;
  rankLabel: string;
  legendary: boolean;
  currentFloor: number;
  nextThreshold: number | null;
  nextRankLabel: string | null;
  pointsIntoRank: number;
  pointsForNext: number;
  pointsToNext: number;
  rankProgressPercent: number;
  totalPossible: number;
  remainingPossible: number;
  completionPercent: number;
  framesMastered: number;
  framesTotal: number;
  weaponsMastered: number;
  weaponsTotal: number;
  masteredCount: number;
  masterableCount: number;
}

export function computeMastery(frames: WarframeItem[], weapons: WeaponItem[], mastered: Set<string>): MasterySummary {
  let points = 0;
  let totalPossible = 0;
  let framesMastered = 0;
  let framesTotal = 0;
  let weaponsMastered = 0;
  let weaponsTotal = 0;

  for (const frame of frames) {
    const itemPoints = masteryPointsForItem('warframe', frame);
    if (itemPoints <= 0) continue;
    framesTotal += 1;
    totalPossible += itemPoints;
    if (mastered.has(frame.uniqueName)) {
      framesMastered += 1;
      points += itemPoints;
    }
  }

  for (const weapon of weapons) {
    const itemPoints = masteryPointsForItem('weapon', weapon);
    if (itemPoints <= 0) continue;
    weaponsTotal += 1;
    totalPossible += itemPoints;
    if (mastered.has(weapon.uniqueName)) {
      weaponsMastered += 1;
      points += itemPoints;
    }
  }

  const rank = masteryRankForPoints(points);
  const currentFloor = masteryThreshold(rank);
  const nextThreshold = rank < MAX_MASTERY_RANK ? masteryThreshold(rank + 1) : null;
  const pointsForNext = nextThreshold !== null ? nextThreshold - currentFloor : 0;
  const pointsIntoRank = Math.max(0, points - currentFloor);
  const pointsToNext = nextThreshold !== null ? Math.max(0, nextThreshold - points) : 0;
  const rankProgressPercent = pointsForNext > 0 ? Math.min(100, (pointsIntoRank / pointsForNext) * 100) : 100;

  return {
    points,
    rank,
    rankLabel: masteryRankLabel(rank),
    legendary: rank > 30,
    currentFloor,
    nextThreshold,
    nextRankLabel: rank < MAX_MASTERY_RANK ? masteryRankLabel(rank + 1) : null,
    pointsIntoRank,
    pointsForNext,
    pointsToNext,
    rankProgressPercent,
    totalPossible,
    remainingPossible: Math.max(0, totalPossible - points),
    completionPercent: totalPossible > 0 ? Math.min(100, (points / totalPossible) * 100) : 0,
    framesMastered,
    framesTotal,
    weaponsMastered,
    weaponsTotal,
    masteredCount: framesMastered + weaponsMastered,
    masterableCount: framesTotal + weaponsTotal,
  };
}

/* ------------------------------------------------------------------ */
/* Objectifs de maîtrise                                               */
/* ------------------------------------------------------------------ */

export interface MasteryTarget {
  uniqueName: string;
  name: string;
  kind: 'warframe' | 'weapon';
  imageName?: string;
  category?: string;
  type?: string;
  isPrime: boolean;
  masteryReq: number;
  points: number;
  owned: boolean;
}

export function buildMasteryTargets(
  frames: WarframeItem[],
  weapons: WeaponItem[],
  mastered: Set<string>,
  owned: Set<string>,
): MasteryTarget[] {
  const targets: MasteryTarget[] = [];
  for (const frame of frames) {
    const points = masteryPointsForItem('warframe', frame);
    if (points <= 0 || mastered.has(frame.uniqueName)) continue;
    targets.push({
      uniqueName: frame.uniqueName,
      name: frame.name,
      kind: 'warframe',
      imageName: frame.imageName,
      category: frame.category,
      type: frame.type,
      isPrime: frame.isPrime === true,
      masteryReq: typeof frame.masteryReq === 'number' && Number.isFinite(frame.masteryReq) ? frame.masteryReq : 0,
      points,
      owned: owned.has(frame.uniqueName),
    });
  }
  for (const weapon of weapons) {
    const points = masteryPointsForItem('weapon', weapon);
    if (points <= 0 || mastered.has(weapon.uniqueName)) continue;
    targets.push({
      uniqueName: weapon.uniqueName,
      name: weapon.name,
      kind: 'weapon',
      imageName: weapon.imageName,
      category: weapon.category,
      type: weapon.type,
      isPrime: weapon.isPrime === true,
      masteryReq: typeof weapon.masteryReq === 'number' && Number.isFinite(weapon.masteryReq) ? weapon.masteryReq : 0,
      points,
      owned: owned.has(weapon.uniqueName),
    });
  }
  return targets;
}

/** Objets débloqués au rang actuel, les plus rentables d'abord. */
export function availableMasteryTargets(targets: MasteryTarget[], currentRank: number): MasteryTarget[] {
  return targets
    .filter((target) => target.masteryReq <= currentRank)
    .sort((a, b) => {
      const byPoints = b.points - a.points;
      if (byPoints !== 0) return byPoints;
      const byReq = a.masteryReq - b.masteryReq;
      if (byReq !== 0) return byReq;
      return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base', numeric: true });
    });
}

export interface NextRankPlan {
  picks: MasteryTarget[];
  pointsCovered: number;
  enough: boolean;
}

/** Sélectionne les objets débloqués à cumuler pour atteindre le rang suivant (codex seul). */
export function planNextRank(targets: MasteryTarget[], currentRank: number, pointsToNext: number): NextRankPlan {
  if (pointsToNext <= 0) return { picks: [], pointsCovered: 0, enough: true };
  const picks: MasteryTarget[] = [];
  let covered = 0;
  for (const target of availableMasteryTargets(targets, currentRank)) {
    if (covered >= pointsToNext) break;
    picks.push(target);
    covered += target.points;
  }
  return { picks, pointsCovered: covered, enough: covered >= pointsToNext };
}

/* ------------------------------------------------------------------ */
/* Complétion et statistiques de collection                            */
/* ------------------------------------------------------------------ */

export interface CollectionRow {
  key: string;
  label: string;
  owned: number;
  mastered: number;
  total: number;
  percent: number;
}

export interface CollectionTotals {
  framesOwned: number;
  framesMastered: number;
  weaponsOwned: number;
  weaponsMastered: number;
  ownedTotal: number;
  masteredTotal: number;
  totalItems: number;
  framesTotal: number;
  weaponsTotal: number;
  primesOwned: number;
  primesMastered: number;
  primesTotal: number;
}

export function computeCollectionTotals(
  frames: WarframeItem[],
  weapons: WeaponItem[],
  owned: Set<string>,
  mastered: Set<string>,
): CollectionTotals {
  // Même périmètre que la maîtrise et les lignes de collection : uniquement les objets maîtrisables.
  const masterableFrames = frames.filter((item) => item.masterable !== false);
  const masterableWeapons = weapons.filter((item) => item.masterable !== false);
  let framesOwned = 0;
  let framesMastered = 0;
  let weaponsOwned = 0;
  let weaponsMastered = 0;
  let primesOwned = 0;
  let primesMastered = 0;
  let primesTotal = 0;

  for (const frame of masterableFrames) {
    if (owned.has(frame.uniqueName)) framesOwned += 1;
    if (mastered.has(frame.uniqueName)) framesMastered += 1;
  }
  for (const weapon of masterableWeapons) {
    if (owned.has(weapon.uniqueName)) weaponsOwned += 1;
    if (mastered.has(weapon.uniqueName)) weaponsMastered += 1;
  }
  for (const item of [...masterableFrames, ...masterableWeapons]) {
    if (item.isPrime !== true) continue;
    primesTotal += 1;
    if (owned.has(item.uniqueName)) primesOwned += 1;
    if (mastered.has(item.uniqueName)) primesMastered += 1;
  }

  return {
    framesOwned,
    framesMastered,
    weaponsOwned,
    weaponsMastered,
    ownedTotal: framesOwned + weaponsOwned,
    masteredTotal: framesMastered + weaponsMastered,
    totalItems: masterableFrames.length + masterableWeapons.length,
    framesTotal: masterableFrames.length,
    weaponsTotal: masterableWeapons.length,
    primesOwned,
    primesMastered,
    primesTotal,
  };
}

function rowFor(key: string, label: string, uniqueNames: string[], owned: Set<string>, mastered: Set<string>): CollectionRow {
  const total = uniqueNames.length;
  const ownedCount = uniqueNames.filter((name) => owned.has(name)).length;
  const masteredCount = uniqueNames.filter((name) => mastered.has(name)).length;
  return { key, label, owned: ownedCount, mastered: masteredCount, total, percent: total > 0 ? (masteredCount / total) * 100 : 0 };
}

export function buildCollectionRows(
  frames: WarframeItem[],
  weapons: WeaponItem[],
  owned: Set<string>,
  mastered: Set<string>,
): CollectionRow[] {
  const rows: CollectionRow[] = [];

  const masterableFrames = frames.filter((item) => item.masterable !== false);
  const masterableWeapons = weapons.filter((item) => item.masterable !== false);
  const warframes = masterableFrames.filter((item) => frameCategoryOf(item) === 'Warframes').map((item) => item.uniqueName);
  const archwings = masterableFrames.filter((item) => frameCategoryOf(item) === 'Archwing').map((item) => item.uniqueName);
  if (warframes.length > 0) rows.push(rowFor('warframes', 'Warframes', warframes, owned, mastered));
  if (archwings.length > 0) rows.push(rowFor('archwings', 'Archwings', archwings, owned, mastered));

  for (const category of WEAPON_CATEGORIES) {
    const names = masterableWeapons.filter((item) => item.category === category).map((item) => item.uniqueName);
    if (names.length > 0) {
      rows.push(rowFor(category, WEAPON_CATEGORY_LABELS[category] ?? category, names, owned, mastered));
    }
  }

  const primes = [
    ...masterableFrames.filter((item) => item.isPrime === true).map((item) => item.uniqueName),
    ...masterableWeapons.filter((item) => item.isPrime === true).map((item) => item.uniqueName),
  ];
  if (primes.length > 0) rows.push(rowFor('prime', 'Prime (Warframes & armes)', primes, owned, mastered));

  return rows;
}
