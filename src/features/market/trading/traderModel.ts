/**
 * Modèle de trading Warframe Market : calculs purs de marge, d'arbitrage et de score.
 * Aucun accès réseau ni DOM. Les crédits sont toujours affichés à part du profit en platine.
 */

export type TradeVerdict = 'excellent' | 'bon' | 'moyen' | 'faible' | 'perte' | 'incomplet';

export interface FlipInput {
  /** Platine payé pour une unité. */
  buyPrice: number;
  /** Platine visé à la revente pour une unité. */
  resalePrice: number;
  /** Quantité (défaut 1). */
  quantity?: number;
  /** Offre de vente la moins chère (platine). */
  bestAsk?: number | null;
  /** Offre d'achat la plus élevée (platine). */
  bestBid?: number | null;
  /** Médiane des échanges clôturés sur 48 h (platine). */
  median48h?: number | null;
  /** Nombre d'échanges clôturés sur 48 h. */
  volume48h?: number;
  /** Rang de maîtrise : nombre de trades par jour (0 ou absent = inconnu). */
  masteryRank?: number;
}

export interface FlipEvaluation {
  valid: boolean;
  buyPrice: number;
  resalePrice: number;
  quantity: number;
  cost: number;
  revenue: number;
  profit: number;
  /** profit / revenue × 100. */
  marginPercent: number | null;
  /** profit / cost × 100 (null si coût nul). */
  roiPercent: number | null;
  /** Profit par échange (2 échanges par unité : achat puis vente). */
  profitPerTrade: number;
  /** Crédits à payer en encaissant le platine : 500 × platine reçu. Séparé du profit platine. */
  creditTax: number;
  /** Prix de revente conseillé : min(bestAsk - 1, médiane arrondie), borné à buyPrice + 1. */
  suggestedSellPrice: number | null;
  /** Remise de l'achat par rapport à la médiane 48 h, en %. */
  discountVsMedianPercent: number | null;
  /** Score d'opportunité de 0 à 100. */
  score: number;
  verdict: TradeVerdict;
  warnings: string[];
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function isPositiveFinite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function verdictFromScore(score: number): TradeVerdict {
  if (score >= 75) return 'excellent';
  if (score >= 55) return 'bon';
  if (score >= 35) return 'moyen';
  return 'faible';
}

export function profitPerTrade(profit: number, quantity = 1, tradesPerUnit = 2): number {
  if (!isFiniteNumber(profit)) return 0;
  const units = isPositiveFinite(quantity) ? Math.floor(quantity) : 1;
  const perUnit = isPositiveFinite(tradesPerUnit) ? tradesPerUnit : 2;
  return round2(profit / Math.max(1, units * perUnit));
}

/** Évalue un achat-revente : profit, marge, score et conseils. */
export function evaluateFlip(input: FlipInput): FlipEvaluation {
  const quantity = isFiniteNumber(input.quantity) ? Math.floor(input.quantity) : 1;
  const buyPrice = input.buyPrice;
  const resalePrice = input.resalePrice;
  const validPrices =
    isFiniteNumber(buyPrice) && isFiniteNumber(resalePrice) && buyPrice > 0 && resalePrice > 0;
  const validQuantity = Number.isFinite(quantity) && quantity >= 1;

  if (!validPrices || !validQuantity) {
    return {
      valid: false,
      buyPrice: isFiniteNumber(buyPrice) ? Math.max(0, buyPrice) : 0,
      resalePrice: isFiniteNumber(resalePrice) ? Math.max(0, resalePrice) : 0,
      quantity: validQuantity ? quantity : 1,
      cost: 0,
      revenue: 0,
      profit: 0,
      marginPercent: null,
      roiPercent: null,
      profitPerTrade: 0,
      creditTax: 0,
      suggestedSellPrice: null,
      discountVsMedianPercent: null,
      score: 0,
      verdict: 'incomplet',
      warnings: ['Renseignez un prix d’achat et un prix de revente valides (en platine).'],
    };
  }

  const cost = buyPrice * quantity;
  const revenue = resalePrice * quantity;
  const profit = revenue - cost;
  const marginPercent = revenue > 0 ? round2((profit / revenue) * 100) : null;
  const roiPercent = cost > 0 ? round2((profit / cost) * 100) : null;
  const perTrade = profitPerTrade(profit, quantity, 2);
  const creditTax = 500 * revenue;

  const median = isPositiveFinite(input.median48h) ? input.median48h : null;
  const bestAsk = isPositiveFinite(input.bestAsk) ? input.bestAsk : null;
  const bestBid = isPositiveFinite(input.bestBid) ? input.bestBid : null;
  const volume = isFiniteNumber(input.volume48h) ? Math.max(0, input.volume48h) : null;
  const masteryRank = isFiniteNumber(input.masteryRank) ? Math.max(0, Math.round(input.masteryRank)) : 0;

  const discountVsMedianPercent =
    median !== null ? round2(((median - buyPrice) / median) * 100) : null;

  // Prix de revente conseillé : sous-coter le vendeur le plus bas, ou s'aligner sur la médiane.
  const candidates: number[] = [];
  if (bestAsk !== null) candidates.push(Math.max(1, Math.floor(bestAsk) - 1));
  if (median !== null) candidates.push(Math.max(1, Math.round(median)));
  const suggestedSellPrice =
    candidates.length > 0 ? Math.max(Math.ceil(buyPrice) + 1, Math.min(...candidates)) : null;

  const warnings: string[] = [];
  if (volume !== null && volume < 10) {
    warnings.push('Marché peu liquide : revente lente possible.');
  }
  if (median !== null && buyPrice > median) {
    warnings.push('Prix d’achat au-dessus de la médiane 48 h.');
  }
  if (profit <= 0) {
    warnings.push('Aucun profit : le prix de revente ne couvre pas l’achat.');
  }
  if (bestAsk !== null && resalePrice >= bestAsk) {
    warnings.push('Votre prix de revente n’est pas sous le vendeur le plus bas.');
  }
  if (median !== null && resalePrice > median * 1.3) {
    warnings.push('Prix de revente très optimiste face à la médiane.');
  }
  if (masteryRank > 0 && perTrade < 5) {
    warnings.push('Profit par échange faible : privilégiez une marge plus élevée.');
  }

  if (profit <= 0) {
    return {
      valid: true,
      buyPrice,
      resalePrice,
      quantity,
      cost,
      revenue,
      profit,
      marginPercent,
      roiPercent,
      profitPerTrade: perTrade,
      creditTax,
      suggestedSellPrice,
      discountVsMedianPercent,
      score: 0,
      verdict: 'perte',
      warnings,
    };
  }

  // Score : rendement (40), remise face à la médiane (25), liquidité (20), position face au vendeur (15).
  let score = 0;
  const roi = roiPercent ?? 0;
  if (roi >= 50) score += 40;
  else if (roi >= 25) score += 32;
  else if (roi >= 10) score += 22;
  else score += 10;

  if (discountVsMedianPercent !== null) {
    if (discountVsMedianPercent >= 25) score += 25;
    else if (discountVsMedianPercent >= 15) score += 20;
    else if (discountVsMedianPercent >= 5) score += 12;
    else if (discountVsMedianPercent >= 0) score += 5;
  } else {
    score += 12; // médiane inconnue : neutre
  }

  if (volume !== null) {
    if (volume >= 100) score += 20;
    else if (volume >= 30) score += 15;
    else if (volume >= 10) score += 8;
    else if (volume > 0) score += 3;
  } else {
    score += 10; // volume inconnu : neutre
  }

  if (bestAsk !== null) {
    if (resalePrice < bestAsk) score += 15;
    else if (resalePrice === bestAsk) score += 8;
  } else {
    score += 8;
  }
  if (bestBid !== null && bestBid >= resalePrice) score += 5;

  score = clampScore(score);

  return {
    valid: true,
    buyPrice,
    resalePrice,
    quantity,
    cost,
    revenue,
    profit,
    marginPercent,
    roiPercent,
    profitPerTrade: perTrade,
    creditTax,
    suggestedSellPrice,
    discountVsMedianPercent,
    score,
    verdict: verdictFromScore(score),
    warnings,
  };
}

export interface SetArbitrageInput {
  /** Meilleure offre de vente de l'ensemble (ce que l'acheteur paie). */
  setSellPrice: number | null;
  /** Meilleure offre d'achat de l'ensemble. */
  setBuyPrice?: number | null;
  parts: Array<{ name: string; sellPrice: number | null; buyPrice?: number | null }>;
}

export interface SetArbitrageResult {
  complete: boolean;
  partsCost: number | null;
  setPrice: number | null;
  margin: number | null;
  marginPercent: number | null;
  /** Pièces valides + 1 échange pour vendre l'ensemble. */
  tradesNeeded: number;
  missingParts: string[];
  verdict: TradeVerdict;
  advice: string;
}

/** Compare le prix de l'ensemble complet à la somme de ses pièces. */
export function computeSetArbitrage(input: SetArbitrageInput): SetArbitrageResult {
  const parts = Array.isArray(input.parts) ? input.parts : [];
  const validParts = parts.filter((part) => part && isPositiveFinite(part.sellPrice));
  const missingParts = parts
    .filter((part) => !part || !isPositiveFinite(part.sellPrice))
    .map((part) => (part && typeof part.name === 'string' && part.name.trim() ? part.name : 'Pièce inconnue'));
  const setPrice = isPositiveFinite(input.setSellPrice) ? input.setSellPrice : null;
  const tradesNeeded = validParts.length + 1;

  if (setPrice === null || parts.length === 0) {
    return {
      complete: false,
      partsCost: null,
      setPrice,
      margin: null,
      marginPercent: null,
      tradesNeeded,
      missingParts: parts.length === 0 ? ['Aucune pièce fournie'] : missingParts,
      verdict: 'incomplet',
      advice:
        setPrice === null
          ? 'Prix de l’ensemble indisponible : impossible de calculer la marge.'
          : 'Aucune pièce à comparer pour cet ensemble.',
    };
  }

  if (missingParts.length > 0) {
    return {
      complete: false,
      partsCost: null,
      setPrice,
      margin: null,
      marginPercent: null,
      tradesNeeded,
      missingParts,
      verdict: 'incomplet',
      advice: `Prix manquant pour : ${missingParts.join(', ')}.`,
    };
  }

  const partsCost = validParts.reduce((sum, part) => sum + (part.sellPrice as number), 0);
  const margin = setPrice - partsCost;
  const marginPercent = partsCost > 0 ? round2((margin / partsCost) * 100) : null;

  let verdict: TradeVerdict;
  if (margin <= 0) verdict = 'perte';
  else if (marginPercent !== null && marginPercent >= 25 && margin >= 10) verdict = 'excellent';
  else if (marginPercent !== null && marginPercent >= 12) verdict = 'bon';
  else verdict = 'moyen';

  let advice: string;
  if (verdict === 'perte') {
    advice =
      input.setBuyPrice && isPositiveFinite(input.setBuyPrice) && input.setBuyPrice < partsCost
        ? `L’ensemble se vend ${setPrice} p (offre d’achat ${input.setBuyPrice} p) contre ${partsCost} p de pièces : achetez l’ensemble, ne l’assemblez pas.`
        : `Les pièces coûtent ${partsCost} p pour un ensemble à ${setPrice} p : achetez l’ensemble directement.`;
  } else if (verdict === 'moyen') {
    advice = `Marge faible (${Math.max(0, margin)} p) : à faire seulement si les pièces sont déjà en stock.`;
  } else {
    advice = `Assemblez : les pièces coûtent ${partsCost} p pour un ensemble à ${setPrice} p (marge ${margin} p, ${tradesNeeded} échanges).`;
  }

  return {
    complete: true,
    partsCost,
    setPrice,
    margin,
    marginPercent,
    tradesNeeded,
    missingParts: [],
    verdict,
    advice,
  };
}

export interface RankMarginInput {
  kind: 'mod' | 'arcane';
  /** Offre de vente la moins chère au rang 0. */
  rank0Ask: number | null;
  /** Offre de vente la moins chère au rang maximal. */
  maxRankAsk: number | null;
  /** Rang maximal (5 pour un arcane, 10 pour un mod Primé…). */
  maxRank: number;
}

export interface RankMarginResult {
  /** Mod : 1. Arcane : (r + 1)(r + 2) / 2 (rang 5 → 21, rang 3 → 10). */
  copiesNeeded: number;
  copiesCost: number | null;
  maxRankPrice: number | null;
  margin: number | null;
  marginPercent: number | null;
  verdict: TradeVerdict;
  note: string;
}

/** Marge entre un objet rang 0 et le même objet au rang maximal. */
export function computeRankMargin(input: RankMarginInput): RankMarginResult {
  const maxRank = isFiniteNumber(input.maxRank) ? Math.max(0, Math.floor(input.maxRank)) : 0;
  const copiesNeeded =
    input.kind === 'arcane' ? ((maxRank + 1) * (maxRank + 2)) / 2 : 1;
  const rank0Ask = isPositiveFinite(input.rank0Ask) ? input.rank0Ask : null;
  const maxRankAsk = isPositiveFinite(input.maxRankAsk) ? input.maxRankAsk : null;
  const copiesCost = rank0Ask !== null ? rank0Ask * copiesNeeded : null;
  const margin = copiesCost !== null && maxRankAsk !== null ? maxRankAsk - copiesCost : null;
  const marginPercent =
    copiesCost !== null && copiesCost > 0 && margin !== null ? round2((margin / copiesCost) * 100) : null;

  const note =
    input.kind === 'arcane'
      ? `Il faut ${copiesNeeded} exemplaires rang 0 pour monter au rang ${maxRank}. Endo et crédits non comptés ; vérifiez la taxe d’échange en jeu.`
      : 'Endo et crédits de fusion non comptés (un mod légendaire au rang max coûte 40 920 Endo et 1 976 436 crédits). L’acheteur paie la taxe de son rang.';

  if (margin === null || marginPercent === null) {
    return {
      copiesNeeded,
      copiesCost,
      maxRankPrice: maxRankAsk,
      margin,
      marginPercent,
      verdict: 'incomplet',
      note,
    };
  }

  let verdict: TradeVerdict;
  if (margin <= 0) verdict = 'perte';
  else if (marginPercent >= 40) verdict = 'excellent';
  else if (marginPercent >= 20) verdict = 'bon';
  else if (marginPercent >= 5) verdict = 'moyen';
  else verdict = 'faible';

  return {
    copiesNeeded,
    copiesCost,
    maxRankPrice: maxRankAsk,
    margin,
    marginPercent,
    verdict,
    note,
  };
}

export interface DucatEvaluation {
  ducatsPerPlatinum: number | null;
  verdict: 'excellent' | 'correct' | 'faible' | 'incomplet';
  advice: string;
}

/** Valeur en ducats d'une pièce par rapport à son prix en platine. Repère : 10 ducats ≈ 1 p. */
export function evaluateDucats(input: { ducats?: number | null; price?: number | null }): DucatEvaluation {
  if (!isPositiveFinite(input.ducats) || !isPositiveFinite(input.price)) {
    return {
      ducatsPerPlatinum: null,
      verdict: 'incomplet',
      advice: 'Renseignez la valeur en ducats et le prix en platine.',
    };
  }
  const ratio = round2(input.ducats / input.price);
  if (ratio >= 12) {
    return {
      ducatsPerPlatinum: ratio,
      verdict: 'excellent',
      advice: 'Pièce peu chère pour les ducats : bonne affaire pour acheter chez Baro Ki’Teer.',
    };
  }
  if (ratio >= 8) {
    return {
      ducatsPerPlatinum: ratio,
      verdict: 'correct',
      advice: 'Valeur proche du repère de 10 ducats par platine.',
    };
  }
  return {
    ducatsPerPlatinum: ratio,
    verdict: 'faible',
    advice: 'Mieux vaut vendre cette pièce à un joueur que la convertir en ducats.',
  };
}

/** Prix de vente conseillé : 1 platine sous le vendeur le plus bas, jamais sous le plancher. */
export function suggestSellPrice(
  bestAsk: number | null | undefined,
  floor?: number | null,
): number | null {
  if (!isPositiveFinite(bestAsk)) return null;
  const minimum = isPositiveFinite(floor) ? Math.ceil(floor) : 1;
  return Math.max(minimum, Math.floor(bestAsk) - 1);
}

/** Prix d'achat conseillé : 1 platine au-dessus du meilleur acheteur, jamais au-dessus du plafond. */
export function suggestBuyPrice(
  bestBid: number | null | undefined,
  ceiling?: number | null,
): number | null {
  if (!isPositiveFinite(bestBid)) return null;
  const price = Math.floor(bestBid) + 1;
  const capped = isPositiveFinite(ceiling) ? Math.min(price, Math.floor(ceiling)) : price;
  return Math.max(1, capped);
}

export interface JournalSummary {
  count: number;
  openCount: number;
  soldCount: number;
  /** Somme buyPrice × quantity de toutes les entrées. */
  invested: number;
  /** Somme sellPrice × quantity des entrées vendues. */
  soldRevenue: number;
  /** Somme (sellPrice - buyPrice) × quantity des entrées vendues. */
  realizedProfit: number;
  /** Somme (sellPrice - buyPrice) × quantity de toutes les entrées. */
  projectedProfit: number;
  /** realizedProfit / investissement des entrées vendues × 100. */
  marginPercent: number | null;
  /** Meilleure vente réalisée (entrées vendues), ou null. */
  bestTrade: { name: string; profit: number } | null;
}

export interface JournalLike {
  name: string;
  buyPrice: number;
  sellPrice: number;
  quantity: number;
  status: 'open' | 'sold';
}

/** Synthèse du journal local d'achats et de reventes. */
export function summarizeJournal(entries: JournalLike[]): JournalSummary {
  const list = Array.isArray(entries) ? entries : [];
  let openCount = 0;
  let soldCount = 0;
  let invested = 0;
  let soldRevenue = 0;
  let soldInvested = 0;
  let realizedProfit = 0;
  let projectedProfit = 0;
  let bestTrade: { name: string; profit: number } | null = null;

  for (const entry of list) {
    if (!entry) continue;
    const buy = isFiniteNumber(entry.buyPrice) ? entry.buyPrice : 0;
    const sell = isFiniteNumber(entry.sellPrice) ? entry.sellPrice : 0;
    const quantity = isPositiveFinite(entry.quantity) ? Math.floor(entry.quantity) : 1;
    const cost = buy * quantity;
    const revenue = sell * quantity;
    const delta = revenue - cost;
    invested += cost;
    projectedProfit += delta;
    if (entry.status === 'sold') {
      soldCount += 1;
      soldRevenue += revenue;
      soldInvested += cost;
      realizedProfit += delta;
      if (bestTrade === null || delta > bestTrade.profit) {
        bestTrade = { name: entry.name, profit: delta };
      }
    } else {
      openCount += 1;
    }
  }

  return {
    count: list.length,
    openCount,
    soldCount,
    invested,
    soldRevenue,
    realizedProfit,
    projectedProfit,
    marginPercent: soldInvested > 0 ? round2((realizedProfit / soldInvested) * 100) : null,
    bestTrade,
  };
}

/** Faits vérifiés sur le marché Warframe, à afficher dans le guide de trading. */
export const TRADING_FACTS: Array<{ title: string; detail: string }> = [
  {
    title: 'Limite de débit : 3 requêtes par seconde',
    detail:
      'Warframe Market demande aussi un cache agressif et un User-Agent lisible. TennoAtlas limite ses scans à un petit nombre d’objets à la fois.',
  },
  {
    title: '3 annonces visibles maximum par objet',
    detail:
      'Vous pouvez garder jusqu’à trois annonces visibles pour un même objet, à des prix différents. Au-delà, les anciennes doivent être masquées ou supprimées.',
  },
  {
    title: 'Sous-cotez de 1 platine, pas plus',
    detail:
      'Se placer 1 platine sous le vendeur en ligne le moins cher suffit à passer devant. Ne descendez jamais sous votre plancher de marge.',
  },
  {
    title: 'Trades quotidiens = rang de maîtrise',
    detail:
      'Le compteur se réinitialise chaque jour à 00:00 UTC. Un échange accepte 6 objets par côté, et le platine prend une place.',
  },
  {
    title: 'Taxe en crédits : 500 crédits par platine reçu',
    detail:
      'Recevoir 100 platine coûte 50 000 crédits. L’acheteur paie aussi la taxe de l’objet reçu. Ces crédits ne réduisent pas le profit en platine mais limitent ce que vous pouvez encaisser.',
  },
  {
    title: 'Mods légendaires et Archon : 1 000 000 crédits de taxe acheteur',
    detail:
      'Un mod Primé ou Archon coûte 1 000 000 crédits à l’acheteur, quel que soit son rang. Les Rivens coûtent 8 000 crédits et les sculptures 4 000 à 12 000.',
  },
  {
    title: 'Baro Ki’Teer : toutes les deux semaines, pendant 48 heures',
    detail:
      'Baro arrive le vendredi (13 h ou 14 h UTC selon l’heure d’été) pendant 48 heures. Ses objets en stock font baisser leur prix : achetez pendant la visite, revendez après.',
  },
  {
    title: 'Repère : 10 ducats ≈ 1 platine',
    detail:
      'Les pièces Prime valent 15, 25, 45, 65 ou 100 ducats. Au-dessus de 12 ducats par platine, la pièce est intéressante à convertir ; en dessous de 8, mieux vaut la vendre.',
  },
  {
    title: 'Arcanes : 21 exemplaires pour le rang 5',
    detail:
      'Un arcane rang 5 demande 21 copies rang 0 (1 + 2 + 3 + 4 + 5 + 6). Les rangs 3 demandent 10 copies. Vérifiez toujours le prix au même rang.',
  },
  {
    title: 'Rivens : des contrats uniques, pas d’arbitrage automatique',
    detail:
      'Chaque Riven a ses statistiques propres et se négocie comme un contrat. Aucun calcul de spread ne s’applique : comparez des modèles similaires.',
  },
  {
    title: 'Les spreads ne s’exécutent pas seuls',
    detail:
      'Warframe Market affiche des annonces : chaque achat et chaque vente demande un échange séparé dans le jeu. Contactez un seul vendeur à la fois et honorez le prix annoncé.',
  },
  {
    title: 'Achetez sous la médiane, vendez près du prix affiché',
    detail:
      'La médiane 48 h mesure les échanges réels ; le vendeur le plus bas mesure l’attente. Un achat 15 à 25 % sous la médiane avec un volume solide est un bon candidat.',
  },
];

export { verdictFromScore as _verdictFromScore };
