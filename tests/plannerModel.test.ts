import { describe, expect, it } from 'vitest';
import {
  MOD_RANKUP_BASE,
  arcaneCopiesForRanks,
  arcaneCopiesNeeded,
  modRankupCost,
  resolveModRarity,
  simulatePlatinumGoal,
  type PlatinumGoalInput,
} from '@/features/market/trading/plannerModel';

const BASE_INPUT: PlatinumGoalInput = {
  capital: 50,
  targetProfit: 100,
  unitPrice: 10,
  marginPercent: 50,
  masteryRank: 10,
};

describe('simulatePlatinumGoal', () => {
  it('simule un objectif simple avec réinvestissement du profit', () => {
    // 5 cycles/jour, profit 5 p par unité : 25 p le jour 1, puis le capital reste suffisant.
    const plan = simulatePlatinumGoal(BASE_INPUT);
    expect(plan.feasible).toBe(true);
    expect(plan.tradesPerDay).toBe(10);
    expect(plan.cyclesPerDay).toBe(5);
    expect(plan.profitPerUnit).toBe(5);
    expect(plan.days).toBe(4);
    expect(plan.flips).toBe(20);
    expect(plan.trades).toBe(40);
    expect(plan.firstDayProfit).toBe(25);
    expect(plan.finalPlatinum).toBe(150);
    expect(plan.creditsNeeded).toBe(150_000);
    expect(plan.warnings).toEqual([]);
  });

  it('plafonne le nombre d’échanges par jour avec le rang de maîtrise', () => {
    // MR 2 : 2 échanges par jour, soit 1 seul achat-revente par jour.
    const plan = simulatePlatinumGoal({
      capital: 100,
      targetProfit: 20,
      unitPrice: 10,
      marginPercent: 50,
      masteryRank: 2,
    });
    expect(plan.feasible).toBe(true);
    expect(plan.tradesPerDay).toBe(2);
    expect(plan.cyclesPerDay).toBe(1);
    expect(plan.days).toBe(4);
    expect(plan.flips).toBe(4);
    expect(plan.trades).toBe(8);
    expect(plan.firstDayProfit).toBe(5);
    expect(plan.finalPlatinum).toBe(120);
    expect(plan.creditsNeeded).toBe(30_000);
  });

  it('laisse le capital limiter les premiers jours avant la composition', () => {
    // MR 20 : 10 cycles/jour. Capital 15 p, profit 10 p par unité, objectif 100 p.
    // J1 : 1 unité (15 p) → 10 p ; J2 : 2 unités (25 p) → 30 p ; J3 : 4 unités (45 p) → 70 p ;
    // J4 : 8 unités (85 p) → 150 p : objectif atteint.
    const plan = simulatePlatinumGoal({
      capital: 15,
      targetProfit: 100,
      unitPrice: 10,
      marginPercent: 100,
      masteryRank: 20,
    });
    expect(plan.feasible).toBe(true);
    expect(plan.cyclesPerDay).toBe(10);
    expect(plan.days).toBe(4);
    expect(plan.flips).toBe(15);
    expect(plan.trades).toBe(30);
    expect(plan.firstDayProfit).toBe(10);
    expect(plan.finalPlatinum).toBe(165);
    expect(plan.creditsNeeded).toBe(150_000);
  });

  it('atteint l’objectif dès le premier jour si la capacité le permet', () => {
    const plan = simulatePlatinumGoal({
      capital: 200,
      targetProfit: 10,
      unitPrice: 20,
      marginPercent: 50,
      masteryRank: 10,
    });
    expect(plan.feasible).toBe(true);
    expect(plan.days).toBe(1);
    expect(plan.flips).toBe(5);
    expect(plan.trades).toBe(10);
    expect(plan.firstDayProfit).toBe(50);
    expect(plan.finalPlatinum).toBe(250);
    expect(plan.creditsNeeded).toBe(500 * 5 * 30);
  });

  it('considère un objectif nul comme déjà atteint', () => {
    const plan = simulatePlatinumGoal({ ...BASE_INPUT, targetProfit: 0 });
    expect(plan.feasible).toBe(true);
    expect(plan.days).toBe(0);
    expect(plan.flips).toBe(0);
    expect(plan.trades).toBe(0);
    expect(plan.profitPerUnit).toBe(5);
    expect(plan.firstDayProfit).toBe(0);
    expect(plan.finalPlatinum).toBe(50);
    expect(plan.creditsNeeded).toBe(0);
    expect(plan.warnings).toEqual([]);
  });

  it('signale un objectif non atteint après maxDays sans bloquer la simulation', () => {
    const plan = simulatePlatinumGoal({
      capital: 100,
      targetProfit: 20,
      unitPrice: 10,
      marginPercent: 50,
      masteryRank: 2,
      maxDays: 2,
    });
    expect(plan.feasible).toBe(true);
    expect(plan.days).toBeNull();
    expect(plan.flips).toBe(2);
    expect(plan.trades).toBe(4);
    expect(plan.finalPlatinum).toBe(110);
    expect(plan.creditsNeeded).toBe(15_000);
    expect(plan.warnings).toContain('Objectif non atteint en 2 jours avec ces paramètres.');
  });

  it('borne maxDays à au moins un jour', () => {
    const plan = simulatePlatinumGoal({ ...BASE_INPUT, maxDays: 0 });
    expect(plan.feasible).toBe(true);
    expect(plan.days).toBeNull();
    expect(plan.flips).toBe(5);
  });

  it('refuse un rang de maîtrise inférieur à 2 avec un message clair', () => {
    for (const masteryRank of [0, 1, -5]) {
      const plan = simulatePlatinumGoal({ ...BASE_INPUT, masteryRank });
      expect(plan.feasible).toBe(false);
      expect(plan.days).toBeNull();
      expect(plan.flips).toBe(0);
      expect(plan.trades).toBe(0);
      expect(plan.profitPerUnit).toBe(0);
      expect(plan.firstDayProfit).toBe(0);
      expect(plan.finalPlatinum).toBe(0);
      expect(plan.creditsNeeded).toBe(0);
      expect(plan.warnings).toContain(
        'Il faut au moins 2 échanges par jour (rang de maîtrise 2) pour boucler un achat-revente.',
      );
    }
  });

  it('borne le rang de maîtrise à 60 échanges par jour', () => {
    const plan = simulatePlatinumGoal({ ...BASE_INPUT, masteryRank: 150 });
    expect(plan.feasible).toBe(true);
    expect(plan.tradesPerDay).toBe(60);
    expect(plan.cyclesPerDay).toBe(30);
  });

  it('refuse une marge nulle ou négative', () => {
    for (const marginPercent of [0, -10]) {
      const plan = simulatePlatinumGoal({ ...BASE_INPUT, marginPercent });
      expect(plan.feasible).toBe(false);
      expect(plan.days).toBeNull();
      expect(plan.profitPerUnit).toBe(0);
      expect(plan.flips).toBe(0);
      expect(plan.warnings).toContain(
        'Marge nulle ou négative : chaque achat-revente doit rapporter du platine.',
      );
    }
  });

  it('refuse une marge qui s’arrondit à zéro', () => {
    const plan = simulatePlatinumGoal({
      ...BASE_INPUT,
      unitPrice: 1,
      marginPercent: 0.4,
    });
    expect(plan.feasible).toBe(false);
    expect(plan.profitPerUnit).toBe(0);
    expect(plan.warnings).toContain(
      'Marge nulle ou négative : chaque achat-revente doit rapporter du platine.',
    );
  });

  it('refuse un capital inférieur au prix d’une unité', () => {
    const plan = simulatePlatinumGoal({ ...BASE_INPUT, capital: 5, unitPrice: 10 });
    expect(plan.feasible).toBe(false);
    expect(plan.days).toBeNull();
    expect(plan.finalPlatinum).toBe(0);
    expect(plan.warnings).toContain('Capital insuffisant pour acheter une unité à 10 p.');
  });

  it('accepte un capital exactement égal au prix d’une unité', () => {
    const plan = simulatePlatinumGoal({
      capital: 10,
      targetProfit: 5,
      unitPrice: 10,
      marginPercent: 50,
      masteryRank: 2,
    });
    expect(plan.feasible).toBe(true);
    expect(plan.days).toBe(1);
    expect(plan.flips).toBe(1);
    expect(plan.profitPerUnit).toBe(5);
  });

  it('refuse les prix, capitaux et objectifs invalides', () => {
    const zeroPrice = simulatePlatinumGoal({ ...BASE_INPUT, unitPrice: 0 });
    expect(zeroPrice.feasible).toBe(false);
    expect(zeroPrice.warnings).toContain('Le prix d’achat unitaire doit être supérieur à 0 p.');

    const negativeCapital = simulatePlatinumGoal({ ...BASE_INPUT, capital: -1 });
    expect(negativeCapital.feasible).toBe(false);
    expect(negativeCapital.warnings).toContain('Le capital de départ ne peut pas être négatif.');

    const negativeTarget = simulatePlatinumGoal({ ...BASE_INPUT, targetProfit: -10 });
    expect(negativeTarget.feasible).toBe(false);
    expect(negativeTarget.warnings).toContain('L’objectif de profit ne peut pas être négatif.');

    const notANumber = simulatePlatinumGoal({ ...BASE_INPUT, capital: Number.NaN });
    expect(notANumber.feasible).toBe(false);
    expect(notANumber.days).toBeNull();
    expect(notANumber.warnings).toContain(
      'Renseignez un capital, un objectif, un prix unitaire et une marge valides.',
    );
  });

  it('arrondit le profit unitaire à deux décimales', () => {
    const plan = simulatePlatinumGoal({
      ...BASE_INPUT,
      unitPrice: 15,
      marginPercent: 33.33,
      capital: 15,
      targetProfit: 5,
      masteryRank: 2,
    });
    expect(plan.feasible).toBe(true);
    expect(plan.profitPerUnit).toBe(5);
    expect(plan.days).toBe(1);
    expect(plan.creditsNeeded).toBe(500 * 1 * 20);
  });

  it('garde des résultats finis avec de très grandes valeurs', () => {
    const plan = simulatePlatinumGoal({
      capital: 1_000_000,
      targetProfit: 1_000_000,
      unitPrice: 1_000,
      marginPercent: 50,
      masteryRank: 60,
    });
    expect(plan.feasible).toBe(true);
    expect(plan.days).not.toBeNull();
    expect(plan.profitPerUnit).toBe(500);
    expect(Number.isFinite(plan.finalPlatinum)).toBe(true);
    expect(Number.isFinite(plan.creditsNeeded)).toBe(true);
    expect(Number.isFinite(plan.profitPerUnit)).toBe(true);
  });
});

describe('modRankupCost et resolveModRarity', () => {
  it('expose les bases par rareté', () => {
    expect(MOD_RANKUP_BASE).toEqual({
      common: { endo: 10, credits: 483 },
      uncommon: { endo: 20, credits: 966 },
      rare: { endo: 30, credits: 1449 },
      legendary: { endo: 40, credits: 1932 },
    });
  });

  it('résout la rareté avec un repli sur uncommon', () => {
    expect(resolveModRarity('common')).toBe('common');
    expect(resolveModRarity('uncommon')).toBe('uncommon');
    expect(resolveModRarity('rare')).toBe('rare');
    expect(resolveModRarity(' LEGENDARY ')).toBe('legendary');
    expect(resolveModRarity('peculiar')).toBe('uncommon');
    expect(resolveModRarity('inconnue')).toBe('uncommon');
    expect(resolveModRarity(null)).toBe('uncommon');
    expect(resolveModRarity(undefined)).toBe('uncommon');
  });

  it('calcule un mod commun du rang 0 au rang 5', () => {
    const cost = modRankupCost({ rarity: 'common', toRank: 5 });
    expect(cost.rarity).toBe('common');
    expect(cost.fromRank).toBe(0);
    expect(cost.toRank).toBe(5);
    expect(cost.endo).toBe(10 * (2 ** 5 - 1));
    expect(cost.endo).toBe(310);
    expect(cost.credits).toBe(483 * 31);
    expect(cost.credits).toBe(14_973);
  });

  it('calcule un mod peu commun du rang 0 au rang 3', () => {
    const cost = modRankupCost({ rarity: 'uncommon', toRank: 3 });
    expect(cost.endo).toBe(20 * 7);
    expect(cost.credits).toBe(966 * 7);
  });

  it('calcule un mod rare du rang 0 au rang 10', () => {
    const cost = modRankupCost({ rarity: 'rare', toRank: 10 });
    expect(cost.endo).toBe(30 * 1023);
    expect(cost.endo).toBe(30_690);
    expect(cost.credits).toBe(1449 * 1023);
    expect(cost.credits).toBe(1_482_327);
  });

  it('calcule un mod légendaire (Primé) du rang 0 au rang 10', () => {
    const cost = modRankupCost({ rarity: 'legendary', fromRank: 0, toRank: 10 });
    expect(cost.endo).toBe(40_920);
    expect(cost.credits).toBe(1_976_436);
  });

  it('calcule une montée partielle depuis un rang déjà obtenu', () => {
    const cost = modRankupCost({ rarity: 'legendary', fromRank: 5, toRank: 10 });
    expect(cost.fromRank).toBe(5);
    expect(cost.toRank).toBe(10);
    expect(cost.endo).toBe(40 * (1024 - 32));
    expect(cost.credits).toBe(1932 * (1024 - 32));
    expect(cost.credits).toBe(1_916_544);
  });

  it('renvoie zéro sans montée de rang et borne les rangs', () => {
    expect(modRankupCost({ rarity: 'rare', toRank: 5, fromRank: 5 })).toMatchObject({ endo: 0, credits: 0 });
    expect(modRankupCost({ rarity: 'rare', toRank: 5, fromRank: 9 })).toMatchObject({
      fromRank: 5,
      toRank: 5,
      endo: 0,
      credits: 0,
    });
    expect(modRankupCost({ rarity: 'common', toRank: -3, fromRank: 0 })).toMatchObject({
      toRank: 0,
      endo: 0,
      credits: 0,
    });
    expect(modRankupCost({ rarity: 'common', toRank: 2, fromRank: -4 })).toMatchObject({
      fromRank: 0,
      toRank: 2,
      endo: 30,
    });
    expect(modRankupCost({ rarity: null, toRank: 0 })).toMatchObject({
      rarity: 'uncommon',
      endo: 0,
      credits: 0,
    });
  });
});

describe('arcanes : copies nécessaires', () => {
  it('calcule le nombre total de copies selon le rang', () => {
    expect(arcaneCopiesNeeded(0)).toBe(1);
    expect(arcaneCopiesNeeded(1)).toBe(3);
    expect(arcaneCopiesNeeded(2)).toBe(6);
    expect(arcaneCopiesNeeded(3)).toBe(10);
    expect(arcaneCopiesNeeded(4)).toBe(15);
    expect(arcaneCopiesNeeded(5)).toBe(21);
  });

  it('tolère un rang négatif ou non fini', () => {
    expect(arcaneCopiesNeeded(-2)).toBe(1);
    expect(arcaneCopiesNeeded(Number.NaN)).toBe(1);
    expect(arcaneCopiesNeeded(Number.POSITIVE_INFINITY)).toBe(1);
  });

  it('calcule les copies à ajouter entre deux rangs', () => {
    expect(arcaneCopiesForRanks(0, 5)).toBe(20);
    expect(arcaneCopiesForRanks(1, 5)).toBe(18);
    expect(arcaneCopiesForRanks(0, 3)).toBe(9);
    expect(arcaneCopiesForRanks(2, 4)).toBe(9);
    expect(arcaneCopiesForRanks(5, 5)).toBe(0);
    expect(arcaneCopiesForRanks(0, 0)).toBe(0);
  });

  it('borne les rangs dans l’ordre', () => {
    expect(arcaneCopiesForRanks(3, 1)).toBe(0);
    expect(arcaneCopiesForRanks(-2, 2)).toBe(5);
    expect(arcaneCopiesForRanks(0, -1)).toBe(0);
  });
});
