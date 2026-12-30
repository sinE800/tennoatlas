/**
 * Modèle du planificateur d'objectif platine et des coûts de montée en rang.
 * Aucun accès réseau ni DOM : calculs purs et déterministes.
 *
 * Rappels vérifiés :
 * - Échanges par jour = rang de maîtrise (remise à zéro à 00:00 UTC).
 * - Un achat-revente consomme 2 échanges : 1 achat puis 1 vente.
 * - Recevoir du platine coûte 500 crédits par platine encaissé.
 * - Mods : Endo et crédits = base × (2^rang − 1), bases 10/483, 20/966, 30/1449, 40/1932.
 * - Arcanes : (r + 1)(r + 2) / 2 exemplaires au total (rang 5 → 21), aucun coût Endo/crédits.
 */

export const DEFAULT_PLAN_MAX_DAYS = 3650;
const MAX_MASTERY_RANK = 60;
const MAX_MOD_RANK = 30;

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isPositiveFinite(value: unknown): value is number {
  return isFiniteNumber(value) && value > 0;
}

function clampInt(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.floor(value)));
}

/* ------------------------------------------------------------------ */
/* Objectif platine                                                    */
/* ------------------------------------------------------------------ */

export interface PlatinumGoalInput {
  /** Platine disponible au départ. */
  capital: number;
  /** Profit en platine à atteindre. */
  targetProfit: number;
  /** Prix d'achat d'une unité (platine). */
  unitPrice: number;
  /** Marge par unité en % du prix d'achat (ex. 50 = +50 %). */
  marginPercent: number;
  /** Rang de maîtrise : nombre d'échanges par jour. */
  masteryRank: number;
  /** Nombre de jours maximal simulé (défaut 3650). */
  maxDays?: number;
}

export interface PlatinumGoalPlan {
  /** Vrai si les paramètres permettent de trader (voir `days` pour l'objectif). */
  feasible: boolean;
  /** Jours nécessaires pour atteindre l'objectif (0 = déjà atteint), null si infaisable ou trop long. */
  days: number | null;
  /** Échanges autorisés par jour = rang de maîtrise borné. */
  tradesPerDay: number;
  /** Achat-reventes complets possibles par jour = floor(tradesPerDay / 2). */
  cyclesPerDay: number;
  /** Nombre total d'unités achetées puis revendues. */
  flips: number;
  /** Nombre total d'échanges consommés (2 par unité). */
  trades: number;
  /** Profit par unité (platines). */
  profitPerUnit: number;
  /** Profit réalisé le premier jour. */
  firstDayProfit: number;
  /** Capital de départ + profit cumulé. */
  finalPlatinum: number;
  /** Crédits nécessaires à la vente : 500 × platine encaissé. */
  creditsNeeded: number;
  warnings: string[];
}

/**
 * Simule jour par jour un objectif de profit en platine.
 * Le capital et le profit sont réinvestis chaque jour ; le nombre d'échanges par jour
 * est plafonné par le rang de maîtrise (2 échanges par achat-revente).
 */
export function simulatePlatinumGoal(input: PlatinumGoalInput): PlatinumGoalPlan {
  const capitalRaw = input?.capital;
  const targetRaw = input?.targetProfit;
  const unitRaw = input?.unitPrice;
  const marginRaw = input?.marginPercent;
  const masteryRaw = input?.masteryRank;

  const masteryRank = isFiniteNumber(masteryRaw) ? clampInt(masteryRaw, 0, MAX_MASTERY_RANK) : 0;
  const tradesPerDay = masteryRank;
  const cyclesPerDay = Math.floor(tradesPerDay / 2);
  const maxDays = isFiniteNumber(input?.maxDays)
    ? clampInt(input.maxDays, 1, 20_000)
    : DEFAULT_PLAN_MAX_DAYS;

  const profitPerUnit =
    isPositiveFinite(unitRaw) && isFiniteNumber(marginRaw) && marginRaw > 0
      ? round2((unitRaw * marginRaw) / 100)
      : 0;

  const issues: string[] = [];
  const numbersValid =
    isFiniteNumber(capitalRaw) &&
    isFiniteNumber(targetRaw) &&
    isFiniteNumber(unitRaw) &&
    isFiniteNumber(marginRaw);

  if (!numbersValid) {
    issues.push('Renseignez un capital, un objectif, un prix unitaire et une marge valides.');
  }
  if (isFiniteNumber(unitRaw) && unitRaw <= 0) {
    issues.push('Le prix d’achat unitaire doit être supérieur à 0 p.');
  }
  if (isFiniteNumber(marginRaw) && marginRaw <= 0) {
    issues.push('Marge nulle ou négative : chaque achat-revente doit rapporter du platine.');
  } else if (isPositiveFinite(unitRaw) && isFiniteNumber(marginRaw) && marginRaw > 0 && profitPerUnit <= 0) {
    issues.push('Marge nulle ou négative : chaque achat-revente doit rapporter du platine.');
  }
  if (isFiniteNumber(capitalRaw) && capitalRaw < 0) {
    issues.push('Le capital de départ ne peut pas être négatif.');
  }
  if (isFiniteNumber(targetRaw) && targetRaw < 0) {
    issues.push('L’objectif de profit ne peut pas être négatif.');
  }
  if (cyclesPerDay < 1) {
    issues.push(
      'Il faut au moins 2 échanges par jour (rang de maîtrise 2) pour boucler un achat-revente.',
    );
  }
  if (isPositiveFinite(unitRaw) && isFiniteNumber(capitalRaw) && capitalRaw >= 0 && capitalRaw < unitRaw) {
    issues.push(
      `Capital insuffisant pour acheter une unité à ${Math.round(unitRaw * 100) / 100} p.`,
    );
  }

  if (issues.length > 0) {
    return {
      feasible: false,
      days: null,
      tradesPerDay,
      cyclesPerDay,
      flips: 0,
      trades: 0,
      profitPerUnit: 0,
      firstDayProfit: 0,
      finalPlatinum: 0,
      creditsNeeded: 0,
      warnings: issues,
    };
  }

  const capital = capitalRaw as number;
  const targetProfit = targetRaw as number;
  const unitPrice = unitRaw as number;

  // Objectif nul : déjà atteint.
  if (targetProfit === 0) {
    return {
      feasible: true,
      days: 0,
      tradesPerDay,
      cyclesPerDay,
      flips: 0,
      trades: 0,
      profitPerUnit,
      firstDayProfit: 0,
      finalPlatinum: round2(capital),
      creditsNeeded: 0,
      warnings: [],
    };
  }

  const warnings: string[] = [];
  let cumulativeProfit = 0;
  let flips = 0;
  let trades = 0;
  let firstDayProfit = 0;
  let days: number | null = null;

  for (let day = 1; day <= maxDays; day += 1) {
    const available = capital + cumulativeProfit;
    const units = Math.min(Math.floor((available + 1e-9) / unitPrice), cyclesPerDay);
    if (units <= 0) break;
    const profitDay = round2(units * profitPerUnit);
    if (day === 1) firstDayProfit = profitDay;
    cumulativeProfit = round2(cumulativeProfit + profitDay);
    flips += units;
    trades += units * 2;
    if (cumulativeProfit + 1e-9 >= targetProfit) {
      days = day;
      break;
    }
  }

  if (days === null) {
    warnings.push(`Objectif non atteint en ${maxDays} jours avec ces paramètres.`);
  }

  const finalPlatinum = round2(capital + cumulativeProfit);
  const creditsNeeded = Math.round(500 * flips * (unitPrice + profitPerUnit));

  return {
    feasible: true,
    days,
    tradesPerDay,
    cyclesPerDay,
    flips,
    trades,
    profitPerUnit,
    firstDayProfit,
    finalPlatinum,
    creditsNeeded,
    warnings,
  };
}

/* ------------------------------------------------------------------ */
/* Montée en rang : mods et arcanes                                    */
/* ------------------------------------------------------------------ */

export type ModRarityBase = 'common' | 'uncommon' | 'rare' | 'legendary';

/** Coût de base par rang pour un mod : Endo et crédits. */
export const MOD_RANKUP_BASE: Record<ModRarityBase, { endo: number; credits: number }> = {
  common: { endo: 10, credits: 483 },
  uncommon: { endo: 20, credits: 966 },
  rare: { endo: 30, credits: 1449 },
  legendary: { endo: 40, credits: 1932 },
};

/** Rareté de base pour le coût de fusion. Rareté inconnue ou « peculiar » → uncommon. */
export function resolveModRarity(rarity?: string | null): ModRarityBase {
  const key = typeof rarity === 'string' ? rarity.trim().toLowerCase() : '';
  if (key === 'common' || key === 'uncommon' || key === 'rare' || key === 'legendary') return key;
  return 'uncommon';
}

export interface ModRankupCost {
  rarity: ModRarityBase;
  fromRank: number;
  toRank: number;
  endo: number;
  credits: number;
}

/**
 * Coût en Endo et en crédits pour monter un mod du rang `fromRank` au rang `toRank`.
 * endo = base.endo × (2^to − 2^from), credits = base.credits × (2^to − 2^from).
 * Exemple : mod légendaire du rang 0 au rang 10 → 40 920 Endo et 1 976 436 crédits.
 */
export function modRankupCost(input: {
  rarity?: string | null;
  fromRank?: number;
  toRank: number;
}): ModRankupCost {
  const rarity = resolveModRarity(input?.rarity);
  const rawTo = isFiniteNumber(input?.toRank) ? Math.floor(input.toRank) : 0;
  const toRank = clampInt(rawTo, 0, MAX_MOD_RANK);
  const rawFrom = isFiniteNumber(input?.fromRank) ? Math.floor(input.fromRank as number) : 0;
  const fromRank = clampInt(rawFrom, 0, toRank);
  const steps = 2 ** toRank - 2 ** fromRank;
  const base = MOD_RANKUP_BASE[rarity];
  return {
    rarity,
    fromRank,
    toRank,
    endo: base.endo * steps,
    credits: base.credits * steps,
  };
}

/** Nombre total d'exemplaires d'un arcane pour atteindre `maxRank`, premier exemplaire compris. */
export function arcaneCopiesNeeded(maxRank: number): number {
  const rank = isFiniteNumber(maxRank) ? clampInt(maxRank, 0, MAX_MOD_RANK) : 0;
  return ((rank + 1) * (rank + 2)) / 2;
}

/**
 * Exemplaires à ajouter à un arcane déjà au rang `fromRank` pour atteindre `toRank`.
 * Exemple : rang 0 → rang 5 : 20 exemplaires ajoutés (21 au total, premier compris).
 */
export function arcaneCopiesForRanks(fromRank: number, toRank: number): number {
  const to = isFiniteNumber(toRank) ? clampInt(toRank, 0, MAX_MOD_RANK) : 0;
  const from = isFiniteNumber(fromRank) ? clampInt(fromRank, 0, to) : 0;
  return arcaneCopiesNeeded(to) - arcaneCopiesNeeded(from);
}
