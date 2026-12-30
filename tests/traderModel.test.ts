import { describe, expect, it } from 'vitest';
import {
  TRADING_FACTS,
  computeRankMargin,
  computeSetArbitrage,
  evaluateDucats,
  evaluateFlip,
  profitPerTrade,
  suggestBuyPrice,
  suggestSellPrice,
  summarizeJournal,
  type JournalLike,
} from '@/features/market/trading/traderModel';

describe('evaluateFlip', () => {
  it('calcule un achat-revente rentable et le classe excellent', () => {
    const result = evaluateFlip({
      buyPrice: 30,
      resalePrice: 45,
      quantity: 2,
      bestAsk: 46,
      bestBid: 40,
      median48h: 44,
      volume48h: 120,
      masteryRank: 20,
    });
    expect(result.valid).toBe(true);
    expect(result.cost).toBe(60);
    expect(result.revenue).toBe(90);
    expect(result.profit).toBe(30);
    expect(result.marginPercent).toBeCloseTo(33.33, 1);
    expect(result.roiPercent).toBeCloseTo(50, 1);
    expect(result.profitPerTrade).toBe(7.5);
    expect(result.creditTax).toBe(45_000);
    expect(result.discountVsMedianPercent).toBeCloseTo(31.82, 1);
    expect(result.suggestedSellPrice).toBe(44);
    expect(result.score).toBeGreaterThanOrEqual(75);
    expect(result.verdict).toBe('excellent');
    expect(result.warnings).toEqual([]);
  });

  it('signale une perte et un score nul', () => {
    const result = evaluateFlip({ buyPrice: 50, resalePrice: 40, quantity: 1 });
    expect(result.valid).toBe(true);
    expect(result.profit).toBe(-10);
    expect(result.verdict).toBe('perte');
    expect(result.score).toBe(0);
    expect(result.warnings).toContain('Aucun profit : le prix de revente ne couvre pas l’achat.');
  });

  it('refuse les prix non finis, nuls ou négatifs et les quantités invalides', () => {
    for (const input of [
      { buyPrice: 0, resalePrice: 10 },
      { buyPrice: -5, resalePrice: 10 },
      { buyPrice: 10, resalePrice: 0 },
      { buyPrice: Number.NaN, resalePrice: 10 },
      { buyPrice: 10, resalePrice: Number.POSITIVE_INFINITY },
      { buyPrice: 10, resalePrice: 20, quantity: 0 },
    ]) {
      const result = evaluateFlip(input);
      expect(result.valid).toBe(false);
      expect(result.score).toBe(0);
      expect(result.verdict).toBe('incomplet');
      expect(result.suggestedSellPrice).toBeNull();
    }
  });

  it('avertit pour un marché peu liquide et un achat au-dessus de la médiane', () => {
    const result = evaluateFlip({
      buyPrice: 100,
      resalePrice: 105,
      bestAsk: 105,
      median48h: 90,
      volume48h: 3,
      masteryRank: 10,
    });
    expect(result.warnings).toEqual(
      expect.arrayContaining([
        'Marché peu liquide : revente lente possible.',
        'Prix d’achat au-dessus de la médiane 48 h.',
        'Votre prix de revente n’est pas sous le vendeur le plus bas.',
      ]),
    );
    expect(result.verdict).toBe('faible');
  });

  it('avertit pour un prix de revente très optimiste et un profit par échange faible', () => {
    const result = evaluateFlip({
      buyPrice: 10,
      resalePrice: 18,
      bestAsk: 25,
      median48h: 13,
      volume48h: 60,
      masteryRank: 5,
    });
    expect(result.warnings).toContain('Prix de revente très optimiste face à la médiane.');
    expect(result.warnings).toContain('Profit par échange faible : privilégiez une marge plus élevée.');
  });

  it('donne un verdict intermédiaire pour une marge moyenne', () => {
    const result = evaluateFlip({
      buyPrice: 40,
      resalePrice: 46,
      bestAsk: 47,
      median48h: 44,
      volume48h: 20,
    });
    expect(['moyen', 'bon']).toContain(result.verdict);
    expect(result.score).toBeGreaterThanOrEqual(35);
    expect(result.score).toBeLessThan(75);
  });

  it('calcule le prix conseillé depuis la médiane quand le meilleur vendeur est absent', () => {
    const result = evaluateFlip({ buyPrice: 10, resalePrice: 20, median48h: 24.6 });
    expect(result.suggestedSellPrice).toBe(25);
    const withAsk = evaluateFlip({ buyPrice: 10, resalePrice: 30, median48h: 24.6, bestAsk: 12 });
    expect(withAsk.suggestedSellPrice).toBe(11);
    const clamped = evaluateFlip({ buyPrice: 20, resalePrice: 25, median48h: 18 });
    expect(clamped.suggestedSellPrice).toBe(21);
  });

  it('tolère des données de marché absentes', () => {
    const result = evaluateFlip({ buyPrice: 15, resalePrice: 25 });
    expect(result.valid).toBe(true);
    expect(result.discountVsMedianPercent).toBeNull();
    expect(result.suggestedSellPrice).toBeNull();
    expect(result.score).toBeGreaterThan(0);
    expect(result.verdict).not.toBe('perte');
  });
});

describe('computeSetArbitrage', () => {
  const parts = [
    { name: 'Neuroptics', sellPrice: 10 },
    { name: 'Chassis', sellPrice: 15 },
    { name: 'Systems', sellPrice: 20 },
    { name: 'Blueprints', sellPrice: 5 },
  ];

  it('trouve une marge excellente en assemblant les pièces', () => {
    const result = computeSetArbitrage({ setSellPrice: 90, parts });
    expect(result.complete).toBe(true);
    expect(result.partsCost).toBe(50);
    expect(result.margin).toBe(40);
    expect(result.marginPercent).toBe(80);
    expect(result.tradesNeeded).toBe(5);
    expect(result.verdict).toBe('excellent');
    expect(result.advice).toMatch(/Assemblez/);
  });

  it('classe une marge moyenne et une perte', () => {
    const moyen = computeSetArbitrage({ setSellPrice: 54, parts });
    expect(moyen.verdict).toBe('moyen');
    const perte = computeSetArbitrage({ setSellPrice: 40, setBuyPrice: 38, parts });
    expect(perte.verdict).toBe('perte');
    expect(perte.margin).toBe(-10);
    expect(perte.advice).toMatch(/achetez l’ensemble/i);
  });

  it('signale les pièces manquantes sans inventer de marge', () => {
    const result = computeSetArbitrage({
      setSellPrice: 90,
      parts: [
        { name: 'Neuroptics', sellPrice: 10 },
        { name: 'Chassis', sellPrice: null },
      ],
    });
    expect(result.complete).toBe(false);
    expect(result.verdict).toBe('incomplet');
    expect(result.missingParts).toEqual(['Chassis']);
    expect(result.partsCost).toBeNull();
    expect(result.margin).toBeNull();
    expect(result.tradesNeeded).toBe(2);
  });

  it('reste incomplet sans ensemble ou sans pièces', () => {
    expect(computeSetArbitrage({ setSellPrice: null, parts }).verdict).toBe('incomplet');
    expect(computeSetArbitrage({ setSellPrice: 0, parts }).verdict).toBe('incomplet');
    const empty = computeSetArbitrage({ setSellPrice: 90, parts: [] });
    expect(empty.verdict).toBe('incomplet');
    expect(empty.complete).toBe(false);
  });
});

describe('computeRankMargin', () => {
  it('calcule 21 copies pour un arcane rang 5', () => {
    const result = computeRankMargin({ kind: 'arcane', rank0Ask: 15, maxRankAsk: 390, maxRank: 5 });
    expect(result.copiesNeeded).toBe(21);
    expect(result.copiesCost).toBe(315);
    expect(result.margin).toBe(75);
    expect(result.marginPercent).toBeCloseTo(23.81, 1);
    expect(result.verdict).toBe('bon');
    expect(result.note).toMatch(/21 exemplaires/);
  });

  it('calcule 10 copies pour un arcane rang 3', () => {
    const result = computeRankMargin({ kind: 'arcane', rank0Ask: 4, maxRankAsk: 50, maxRank: 3 });
    expect(result.copiesNeeded).toBe(10);
    expect(result.margin).toBe(10);
    expect(result.marginPercent).toBe(25);
    expect(result.verdict).toBe('bon');
  });

  it('traite un mod comme une seule copie et rappelle les coûts non comptés', () => {
    const result = computeRankMargin({ kind: 'mod', rank0Ask: 48, maxRankAsk: 110, maxRank: 10 });
    expect(result.copiesNeeded).toBe(1);
    expect(result.copiesCost).toBe(48);
    expect(result.margin).toBe(62);
    expect(result.verdict).toBe('excellent');
    expect(result.note).toMatch(/Endo/);
  });

  it('renvoie incomplet si un prix manque et perte si la marge est négative', () => {
    expect(
      computeRankMargin({ kind: 'arcane', rank0Ask: null, maxRankAsk: 300, maxRank: 5 }).verdict,
    ).toBe('incomplet');
    expect(
      computeRankMargin({ kind: 'mod', rank0Ask: 60, maxRankAsk: 50, maxRank: 10 }).verdict,
    ).toBe('perte');
  });
});

describe('evaluateDucats', () => {
  it('classe selon le repère de 10 ducats par platine', () => {
    expect(evaluateDucats({ ducats: 100, price: 6 })).toMatchObject({
      ducatsPerPlatinum: 16.67,
      verdict: 'excellent',
    });
    expect(evaluateDucats({ ducats: 45, price: 5 }).verdict).toBe('correct');
    expect(evaluateDucats({ ducats: 15, price: 5 }).verdict).toBe('faible');
  });

  it('reste incomplet sans données valides', () => {
    expect(evaluateDucats({ ducats: null, price: 5 })).toMatchObject({
      ducatsPerPlatinum: null,
      verdict: 'incomplet',
    });
    expect(evaluateDucats({ ducats: 45, price: 0 }).verdict).toBe('incomplet');
    expect(evaluateDucats({}).verdict).toBe('incomplet');
  });
});

describe('prix conseillés et profit par échange', () => {
  it('sous-cote de 1 platine sans passer sous le plancher', () => {
    expect(suggestSellPrice(45)).toBe(44);
    expect(suggestSellPrice(45, 50)).toBe(50);
    expect(suggestSellPrice(1, 1)).toBe(1);
    expect(suggestSellPrice(null)).toBeNull();
    expect(suggestSellPrice(0)).toBeNull();
  });

  it('surenchérit de 1 platine sans dépasser le plafond', () => {
    expect(suggestBuyPrice(40)).toBe(41);
    expect(suggestBuyPrice(40, 40)).toBe(40);
    expect(suggestBuyPrice(0.5)).toBe(1);
    expect(suggestBuyPrice(undefined)).toBeNull();
  });

  it('calcule le profit par échange', () => {
    expect(profitPerTrade(30, 2, 2)).toBe(7.5);
    expect(profitPerTrade(10)).toBe(5);
    expect(profitPerTrade(Number.NaN)).toBe(0);
  });
});

describe('summarizeJournal', () => {
  const entries: JournalLike[] = [
    { name: 'Wisp Prime Set', buyPrice: 40, sellPrice: 55, quantity: 2, status: 'sold' },
    { name: 'Arcane Energize', buyPrice: 100, sellPrice: 130, quantity: 1, status: 'open' },
    { name: 'Primed Continuity', buyPrice: 50, sellPrice: 45, quantity: 1, status: 'sold' },
  ];

  it('sépare investi, réalisé et projeté', () => {
    const summary = summarizeJournal(entries);
    expect(summary.count).toBe(3);
    expect(summary.openCount).toBe(1);
    expect(summary.soldCount).toBe(2);
    expect(summary.invested).toBe(40 * 2 + 100 + 50);
    expect(summary.soldRevenue).toBe(55 * 2 + 45);
    expect(summary.realizedProfit).toBe((55 - 40) * 2 + (45 - 50));
    expect(summary.projectedProfit).toBe((55 - 40) * 2 + (130 - 100) + (45 - 50));
    expect(summary.marginPercent).toBeCloseTo((25 / 130) * 100, 1);
    expect(summary.bestTrade).toEqual({ name: 'Wisp Prime Set', profit: 30 });
  });

  it('gère un journal vide', () => {
    const summary = summarizeJournal([]);
    expect(summary).toEqual({
      count: 0,
      openCount: 0,
      soldCount: 0,
      invested: 0,
      soldRevenue: 0,
      realizedProfit: 0,
      projectedProfit: 0,
      marginPercent: null,
      bestTrade: null,
    });
  });
});

describe('TRADING_FACTS', () => {
  it('fournit des faits variés et utiles', () => {
    expect(TRADING_FACTS.length).toBeGreaterThanOrEqual(8);
    expect(TRADING_FACTS.length).toBeLessThanOrEqual(12);
    for (const fact of TRADING_FACTS) {
      expect(fact.title.length).toBeGreaterThan(5);
      expect(fact.detail.length).toBeGreaterThan(20);
    }
  });
});
