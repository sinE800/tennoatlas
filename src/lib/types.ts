/**
 * Contrats de données partagés de TennoScope.
 * Les API Warframe évoluent : tous les champs optionnels doivent rester tolérants.
 */

export type Platform = 'pc' | 'ps4' | 'xb1' | 'swi';
export type Language = 'fr' | 'en';
export type TabId =
  | 'dashboard'
  | 'world'
  | 'fissures'
  | 'market'
  | 'arsenal'
  | 'relics'
  | 'inventory'
  | 'foundry'
  | 'progress'
  | 'settings';

/* ------------------------------------------------------------------ */
/* Worldstate (https://api.warframestat.us/{platform}/?language=xx)    */
/* ------------------------------------------------------------------ */

export interface Cycle {
  id?: string;
  activation?: string;
  expiry?: string;
  isDay?: boolean;
  isWarm?: boolean;
  isCorpus?: boolean;
  isCetus?: boolean;
  state?: string;
  timeLeft?: string;
  choices?: Array<{
    category?: string;
    categoryKey?: string;
    choices?: string[];
  }>;
}

export interface Fissure {
  id: string;
  activation: string;
  expiry: string;
  node: string;
  missionType: string;
  missionTypeKey?: string;
  enemy?: string;
  enemyKey?: string;
  tier: string;
  tierNum?: number;
  isStorm?: boolean;
  isHard?: boolean;
}

export interface TraderItem {
  uniqueName?: string;
  item: string;
  ducats?: number | null;
  credits?: number | null;
}

export interface VoidTrader {
  id?: string;
  activation: string;
  expiry: string;
  character?: string;
  location?: string;
  inventory?: TraderItem[];
}

export interface WorldMissionVariant {
  missionType?: string;
  missionTypeKey?: string;
  modifier?: string;
  modifierDescription?: string;
  node?: string;
  nodeKey?: string;
}

export interface WorldMission {
  node?: string;
  nodeKey?: string;
  type?: string;
  typeKey?: string;
  missionType?: string;
  missionTypeKey?: string;
  modifier?: string;
  modifierDescription?: string;
  faction?: string;
  factionKey?: string;
}

export interface Sortie {
  id?: string;
  activation: string;
  expiry: string;
  boss?: string;
  faction?: string;
  factionKey?: string;
  rewardPool?: string;
  variants?: WorldMissionVariant[];
  missions?: WorldMission[];
}

export interface ArchonHunt extends Sortie {
  variants?: WorldMissionVariant[];
  missions?: WorldMission[];
}

export interface Arbitration {
  id?: string;
  node?: string;
  nodeKey?: string;
  type?: string;
  typeKey?: string;
  enemy?: string;
  activation?: string;
  expiry?: string;
  expired?: boolean;
}

export interface SteelPathReward {
  name: string;
  cost: number;
}

export interface SteelPath {
  activation?: string;
  expiry?: string;
  remaining?: string;
  currentReward?: SteelPathReward;
  rotation?: SteelPathReward[];
  evergreens?: SteelPathReward[];
  incursions?: {
    activation?: string;
    expiry?: string;
  };
}

export interface RewardCountedItem {
  uniqueName?: string;
  type?: string;
  key?: string;
  count?: number;
}

export interface Reward {
  credits?: number;
  items?: string[];
  countedItems?: RewardCountedItem[];
  thumbnail?: string;
  color?: number;
}

export interface Alert {
  id: string;
  activation?: string;
  expiry?: string;
  mission?: {
    description?: string;
    node?: string;
    nodeKey?: string;
    type?: string;
    typeKey?: string;
    faction?: string;
    factionKey?: string;
    reward?: Reward;
    minEnemyLevel?: number;
    maxEnemyLevel?: number;
  };
}

export interface InvasionFaction {
  faction?: string;
  factionKey?: string;
  reward?: Reward;
}

export interface Invasion {
  id: string;
  activation?: string;
  node?: string;
  nodeKey?: string;
  desc?: string;
  completion?: number;
  completed?: boolean;
  attacker?: InvasionFaction;
  defender?: InvasionFaction;
}

export interface WorldEvent {
  id?: string;
  activation?: string;
  expiry?: string;
  maximumScore?: number;
  currentScore?: number;
  description?: string;
  tooltip?: string;
  node?: string;
  faction?: string;
  health?: number;
  maximumHealth?: number;
}

export interface DailyDeal {
  id?: string;
  item?: string;
  activation?: string;
  expiry?: string;
  originalPrice?: number;
  salePrice?: number;
  discount?: number;
  sold?: number;
  total?: number;
}

export interface NightwaveChallenge {
  id?: string;
  title?: string;
  desc?: string;
  activation?: string;
  expiry?: string;
  reputation?: number;
  isDaily?: boolean;
  isElite?: boolean;
  isPermanent?: boolean;
}

export interface Nightwave {
  id?: string;
  activation?: string;
  expiry?: string;
  season?: number;
  tag?: string;
  activeChallenges?: NightwaveChallenge[];
  possibleChallenges?: NightwaveChallenge[];
}

export interface SyndicateJob {
  id?: string;
  expiry?: string;
  type?: string;
  rewardPool?: string[];
  minEnemyLevel?: number;
  maxEnemyLevel?: number;
}

export interface SyndicateMission {
  id?: string;
  activation?: string;
  expiry?: string;
  syndicate?: string;
  syndicateKey?: string;
  nodes?: string[];
  jobs?: SyndicateJob[];
}

export interface ArchimedeaMission {
  faction?: string;
  factionKey?: string;
  missionType?: string;
  missionTypeKey?: string;
  deviation?: { key?: string; name?: string; description?: string };
  risks?: Array<{ key?: string; name?: string; description?: string }>;
}

export interface Archimedea {
  id?: string;
  activation?: string;
  expiry?: string;
  type?: string;
  typeKey?: string;
  missions?: ArchimedeaMission[];
}

export interface Worldstate {
  timestamp?: string;
  buildLabel?: string;
  news?: Array<{
    id?: string;
    message?: string;
    link?: string;
    imageLink?: string;
    date?: string;
    translations?: Record<string, string>;
  }>;
  events?: WorldEvent[];
  alerts?: Alert[];
  sortie?: Sortie | null;
  archonHunt?: ArchonHunt | null;
  syndicateMissions?: SyndicateMission[];
  fissures?: Fissure[];
  invasions?: Invasion[];
  voidTrader?: VoidTrader | null;
  vaultTrader?: VoidTrader | null;
  dailyDeals?: DailyDeal[];
  simaris?: { target?: string; isTargetActive?: boolean };
  earthCycle?: Cycle;
  cetusCycle?: Cycle;
  cambionCycle?: Cycle;
  zarimanCycle?: Cycle;
  vallisCycle?: Cycle;
  duviriCycle?: Cycle;
  nightwave?: Nightwave | null;
  arbitration?: Arbitration | null;
  steelPath?: SteelPath | null;
  archimedeas?: Archimedea[];
  descendia?: {
    id?: string;
    activation?: string;
    expiry?: string;
    challenges?: Array<Record<string, unknown>>;
  } | null;
  calendar?: Record<string, unknown> | null;
  [key: string]: unknown;
}

/* ------------------------------------------------------------------ */
/* Warframe Market (https://api.warframe.market/v2)                    */
/* ------------------------------------------------------------------ */

export interface MarketI18nEntry {
  name?: string;
  description?: string;
  icon?: string;
  thumb?: string;
  wikiLink?: string;
}

export interface MarketItem {
  id: string;
  slug: string;
  gameRef?: string;
  tags?: string[];
  ducats?: number | null;
  setRoot?: boolean;
  setParts?: string[];
  reqMasteryRank?: number;
  tradingTax?: number;
  tradable?: boolean;
  i18n?: Record<string, MarketI18nEntry>;
}

export interface MarketUser {
  id?: string;
  ingameName: string;
  slug?: string;
  reputation?: number;
  platform?: string;
  crossplay?: boolean;
  locale?: string;
  status?: string;
  lastSeen?: string;
  activity?: { type?: string; details?: string; startedAt?: string };
}

export interface MarketOrder {
  id: string;
  type: 'sell' | 'buy';
  platinum: number;
  quantity: number;
  perTrade?: number;
  rank?: number;
  visible?: boolean;
  createdAt?: string;
  updatedAt?: string;
  itemId?: string;
  user?: MarketUser;
}

export interface MarketTopOrders {
  sell: MarketOrder[];
  buy: MarketOrder[];
}

export interface MarketStatPoint {
  datetime?: string;
  volume?: number;
  min_price?: number;
  max_price?: number;
  open_price?: number;
  closed_price?: number;
  avg_price?: number;
  wa_price?: number;
  median?: number;
  moving_avg?: number;
  order_type?: string;
}

export interface MarketStats {
  statistics_closed?: {
    '48hours'?: MarketStatPoint[];
    '90days'?: MarketStatPoint[];
  };
  statistics_live?: {
    '48hours'?: MarketStatPoint[];
    '90days'?: MarketStatPoint[];
  };
}

export interface MarketRecentOrder extends MarketOrder {
  item?: MarketItem;
}

/* ------------------------------------------------------------------ */
/* Données statiques Warframe (api.warframestat.us)                    */
/* ------------------------------------------------------------------ */

export interface WarframeAbility {
  uniqueName?: string;
  name: string;
  description?: string;
  imageName?: string;
}

export interface ComponentDrop {
  location?: string;
  type?: string;
  chance?: number;
  rarity?: string;
  uniqueName?: string;
}

export interface CraftingComponent {
  uniqueName?: string;
  name?: string;
  description?: string;
  itemCount?: number;
  imageName?: string;
  tradable?: boolean;
  masterable?: boolean;
  ducats?: number;
  type?: string;
  category?: string;
  drops?: ComponentDrop[];
  drop?: Array<{ location?: string; chance?: number; rarity?: string }>;
  [key: string]: unknown;
}

export interface WarframeItem {
  uniqueName: string;
  name: string;
  description?: string;
  health?: number;
  shield?: number;
  armor?: number;
  stamina?: number;
  power?: number;
  sprintSpeed?: number;
  masteryReq?: number;
  passiveDescription?: string;
  abilities?: WarframeAbility[];
  imageName?: string;
  category?: string;
  type?: string;
  tradable?: boolean;
  isPrime?: boolean;
  masterable?: boolean;
  releaseDate?: string;
  introduced?: { name?: string; date?: string } | string;
  buildPrice?: number;
  buildTime?: number;
  skipBuildTimePrice?: number;
  maxLevelCap?: number;
  components?: CraftingComponent[];
  aura?: string;
  polarities?: string[];
  sex?: string;
  wikiAvailable?: boolean;
  wikiaUrl?: string;
}

export interface WeaponDamage {
  total?: number;
  impact?: number;
  puncture?: number;
  slash?: number;
  heat?: number;
  cold?: number;
  electricity?: number;
  toxin?: number;
  blast?: number;
  radiation?: number;
  gas?: number;
  magnetic?: number;
  viral?: number;
  corrosive?: number;
  void?: number;
  true?: number;
  [key: string]: number | undefined;
}

export interface WeaponItem {
  uniqueName: string;
  name: string;
  description?: string;
  type?: string;
  category?: string;
  masterable?: boolean;
  masteryReq?: number;
  damage?: WeaponDamage;
  totalDamage?: number;
  criticalChance?: number;
  criticalMultiplier?: number;
  procChance?: number;
  fireRate?: number;
  magazineSize?: number;
  reloadTime?: number;
  accuracy?: number;
  trigger?: string;
  multishot?: number;
  slot?: number;
  disposition?: number;
  omegaAttenuation?: number;
  imageName?: string;
  tradable?: boolean;
  isPrime?: boolean;
  vaulted?: boolean;
  releaseDate?: string;
  introduced?: { name?: string; date?: string } | string;
  buildPrice?: number;
  buildTime?: number;
  skipBuildTimePrice?: number;
  maxLevelCap?: number;
  components?: CraftingComponent[];
  polarities?: string[];
  tags?: string[];
  wikiaUrl?: string;
}

/* ------------------------------------------------------------------ */
/* Reliques / AlecaFrame                                               */
/* ------------------------------------------------------------------ */

export type RelicTier = 'Lith' | 'Meso' | 'Neo' | 'Axi' | 'Requiem';
export type RelicRefinement = 'Intact' | 'Exceptional' | 'Flawless' | 'Radiant';

export interface RelicInventoryEntry {
  tier: RelicTier;
  refinement: RelicRefinement;
  /** Code court, ex. « A1 », « B21 ». */
  code: string;
  /** Nom complet affichable, ex. « Axi A1 ». */
  name: string;
  count: number;
}

export interface RawRelicItem {
  uniqueName: string;
  name: string;
  imageName?: string;
  vaulted?: boolean;
  rewards?: Array<{
    chance: number;
    rarity: 'Common' | 'Uncommon' | 'Rare' | string;
    item: {
      name: string;
      uniqueName?: string;
      warframeMarket?: { id?: string; urlName?: string };
    };
  }>;
  marketInfo?: {
    ducats?: number;
    [key: string]: unknown;
  };
}
