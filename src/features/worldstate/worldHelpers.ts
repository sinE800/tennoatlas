import type { BadgeTone } from '@/components/ui';
import type {
  Alert,
  Arbitration,
  Cycle,
  Fissure,
  Invasion,
  Language,
  NightwaveChallenge,
  Reward,
  Sortie,
  SteelPath,
  TraderItem,
  VoidTrader,
  WorldEvent,
  Worldstate,
} from '@/lib/types';
import { clamp, formatNumber } from '@/lib/utils';

/* ------------------------------------------------------------------ */
/* Dates & durées                                                      */
/* ------------------------------------------------------------------ */

/** Convertit une date ISO en ms, en rejetant les sentinelles aberrantes (1970, +275760…). */
export function parseDateMs(value?: string | null): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return null;
  const year = new Date(ms).getUTCFullYear();
  if (year < 2000 || year > 9000) return null;
  return ms;
}

/** Vrai si la date d'expiration est absente ou encore future. */
export function isStillActive(expiry: string | null | undefined, now: number): boolean {
  const end = parseDateMs(expiry);
  return end === null ? true : end > now;
}

/** Millisecondes restantes avant l'expiration ; `null` si la date est inutilisable. */
export function remainingUntil(expiry: string | null | undefined, now: number): number | null {
  const end = parseDateMs(expiry);
  return end === null ? null : Math.max(0, end - now);
}

/** « 1j 03h 25m », « 3h 25m 41s », « 12m 08s », « 42s ». */
export function formatLongDuration(ms: number): string {
  const safeMs = Number.isFinite(ms) ? Math.max(0, ms) : 0;
  const total = Math.floor(safeMs / 1000);
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (days > 0) return `${days}j ${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m`;
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
  if (minutes > 0) return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
  return `${seconds}s`;
}

/** « à l’instant », « il y a 24 s », « il y a 3 min »… à partir d’un horodatage ms. */
export function formatAgo(timestamp: number | null | undefined, now: number = Date.now()): string {
  if (!timestamp || timestamp <= 0) return 'jamais';
  const diff = Math.max(0, now - timestamp);
  if (diff < 10_000) return 'à l’instant';
  if (diff < 60_000) return `il y a ${Math.floor(diff / 1000)} s`;
  if (diff < 3_600_000) return `il y a ${Math.floor(diff / 60_000)} min`;
  if (diff < 86_400_000) return `il y a ${Math.floor(diff / 3_600_000)} h`;
  return `il y a ${Math.floor(diff / 86_400_000)} j`;
}

function capitalize(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/* ------------------------------------------------------------------ */
/* Cycles planétaires                                                  */
/* ------------------------------------------------------------------ */

export type CycleKind = 'cetus' | 'vallis' | 'cambion' | 'zariman' | 'earth' | 'duviri';

export const CYCLE_ORDER: CycleKind[] = ['cetus', 'vallis', 'cambion', 'zariman', 'earth', 'duviri'];

export const CYCLE_META: Record<CycleKind, { label: string; place: string }> = {
  cetus: { label: 'Cetus', place: 'Plaines d’Eidolon' },
  vallis: { label: 'Vallis', place: 'Vallée Orbis · Vénus' },
  cambion: { label: 'Cambion', place: 'Dérive de Cambion · Deimos' },
  zariman: { label: 'Zariman', place: 'Vaisseau Zariman' },
  earth: { label: 'Terre', place: 'Cycle jour / nuit' },
  duviri: { label: 'Duviri', place: 'Mondes de Duviri' },
};

const CYCLE_STATE_LABELS: Record<CycleKind, Record<string, string>> = {
  cetus: { day: 'Jour', night: 'Nuit' },
  earth: { day: 'Jour', night: 'Nuit' },
  vallis: { warm: 'Chaud', cold: 'Froid' },
  cambion: { fass: 'Fass', vome: 'Vome' },
  zariman: { corpus: 'Corpus', grineer: 'Grineer' },
  duviri: { joy: 'Joie', anger: 'Colère', envy: 'Envie', sorrow: 'Chagrin', fear: 'Peur' },
};

const CYCLE_HINTS: Record<string, string> = {
  'cetus:day': 'Plaines éclairées',
  'cetus:night': 'Chasse aux Eidolons',
  'vallis:warm': 'Températures douces',
  'vallis:cold': 'Températures glaciales',
  'cambion:fass': 'Ère de Fass',
  'cambion:vome': 'Ère de Vome',
  'zariman:corpus': 'Occupation Corpus',
  'zariman:grineer': 'Occupation Grineer',
  'earth:day': 'Journée en cours',
  'earth:night': 'Nuit en cours',
  'duviri:joy': 'Humeur du Roi Déchu',
  'duviri:anger': 'Humeur du Roi Déchu',
  'duviri:envy': 'Humeur du Roi Déchu',
  'duviri:sorrow': 'Humeur du Roi Déchu',
  'duviri:fear': 'Humeur du Roi Déchu',
};

export interface CycleChoiceGroup {
  category: string;
  label: string;
  choices: string[];
}

export interface CycleSnapshot {
  kind: CycleKind;
  label: string;
  place: string;
  stateKey: string;
  stateLabel: string;
  hint: string;
  startsAt: number | null;
  endsAt: number | null;
  remainingMs: number;
  progress: number;
  isComplete: boolean;
  choices: CycleChoiceGroup[];
}

export function getCycleFromWorld(world: Worldstate | undefined, kind: CycleKind): Cycle | undefined {
  if (!world) return undefined;
  switch (kind) {
    case 'cetus':
      return world.cetusCycle;
    case 'vallis':
      return world.vallisCycle;
    case 'cambion':
      return world.cambionCycle;
    case 'zariman':
      return world.zarimanCycle;
    case 'earth':
      return world.earthCycle;
    case 'duviri':
      return world.duviriCycle;
    default:
      return undefined;
  }
}

export function normalizeCycleState(kind: CycleKind, cycle: Cycle | undefined): string {
  if (!cycle) return '';
  const raw = typeof cycle.state === 'string' ? cycle.state.trim().toLowerCase() : '';
  switch (kind) {
    case 'cetus':
    case 'earth':
      if (raw === 'day' || raw === 'night') return raw;
      if (typeof cycle.isDay === 'boolean') return cycle.isDay ? 'day' : 'night';
      return raw;
    case 'vallis':
      if (raw === 'warm' || raw === 'cold') return raw;
      if (typeof cycle.isWarm === 'boolean') return cycle.isWarm ? 'warm' : 'cold';
      return raw;
    case 'zariman':
      if (raw === 'corpus' || raw === 'grineer') return raw;
      if (typeof cycle.isCorpus === 'boolean') return cycle.isCorpus ? 'corpus' : 'grineer';
      return raw;
    default:
      return raw;
  }
}

export function cycleStateLabel(kind: CycleKind, stateKey: string): string {
  if (!stateKey) return 'Indisponible';
  const labels = CYCLE_STATE_LABELS[kind];
  return Object.prototype.hasOwnProperty.call(labels, stateKey) ? labels[stateKey] : capitalize(stateKey);
}

export function buildCycle(kind: CycleKind, world: Worldstate | undefined, now: number): CycleSnapshot {
  const cycle = getCycleFromWorld(world, kind);
  const meta = CYCLE_META[kind];
  const stateKey = normalizeCycleState(kind, cycle);
  const stateLabel = cycleStateLabel(kind, stateKey);

  const startsAt = parseDateMs(cycle?.activation);
  const endsAt = parseDateMs(cycle?.expiry);
  const remainingMs = endsAt !== null ? Math.max(0, endsAt - now) : 0;
  const totalMs = startsAt !== null && endsAt !== null && endsAt > startsAt ? endsAt - startsAt : 0;
  const progress = totalMs > 0 && startsAt !== null ? clamp(((now - startsAt) / totalMs) * 100) : 0;
  const isComplete = endsAt !== null && endsAt <= now;

  const choices: CycleChoiceGroup[] = (Array.isArray(cycle?.choices) ? cycle.choices : [])
    .filter((group) => Boolean(group && typeof group === 'object'))
    .map((group) => {
      const category = typeof group.category === 'string' ? group.category : '';
      const label = category === 'normal' ? 'Normal' : category === 'hard' ? 'Difficile' : capitalize(category);
      return {
        category: category || 'choices',
        label: label || 'Choix',
        choices: (Array.isArray(group.choices) ? group.choices : []).filter(
          (choice): choice is string => typeof choice === 'string' && choice.trim().length > 0,
        ),
      };
    })
    .filter((group) => group.choices.length > 0);

  return {
    kind,
    label: meta.label,
    place: meta.place,
    stateKey,
    stateLabel,
    hint:
      (Object.prototype.hasOwnProperty.call(CYCLE_HINTS, `${kind}:${stateKey}`)
        ? CYCLE_HINTS[`${kind}:${stateKey}`]
        : undefined) ?? (cycle ? 'Cycle en cours' : 'Données indisponibles'),
    startsAt,
    endsAt,
    remainingMs,
    progress,
    isComplete,
    choices,
  };
}

export function buildCycles(world: Worldstate | undefined, now: number): CycleSnapshot[] {
  return CYCLE_ORDER.map((kind) => buildCycle(kind, world, now));
}

/* ------------------------------------------------------------------ */
/* Réinitialisations (horaires UTC officiels)                          */
/* ------------------------------------------------------------------ */

export type ResetTimerId = 'daily' | 'sortie' | 'weekly';

export interface ResetTimer {
  id: ResetTimerId;
  label: string;
  description: string;
  at: number;
  remainingMs: number;
}

const DAY_MS = 86_400_000;

function nextUtcTime(now: number, hour: number, minute = 0): number {
  const date = new Date(now);
  const candidate = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), hour, minute, 0, 0);
  return candidate > now ? candidate : candidate + DAY_MS;
}

/**
 * Les Sorties changent à 12:00 heure de l’Est (Canada) toute l’année :
 * 17:00 UTC en hiver, 16:00 UTC pendant l’heure d’été nord-américaine
 * (2e dimanche de mars 07:00 UTC → 1er dimanche de novembre 06:00 UTC).
 */
function nthSundayOfMonthUtc(year: number, monthIndex: number, nth: number): number {
  const firstDay = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
  const firstSunday = 1 + ((7 - firstDay) % 7);
  return firstSunday + (nth - 1) * 7;
}

export function isEasternDaylightTime(now: number): boolean {
  const year = new Date(now).getUTCFullYear();
  const start = Date.UTC(year, 2, nthSundayOfMonthUtc(year, 2, 2), 7, 0, 0, 0);
  const end = Date.UTC(year, 10, nthSundayOfMonthUtc(year, 10, 1), 6, 0, 0, 0);
  return now >= start && now < end;
}

function sortieHourForUtcDate(year: number, monthIndex: number, day: number): number {
  // On évalue l'heure d'été au moment de la réinitialisation (17:00 UTC) :
  // le jour du changement d'heure, 12:00 heure de l'Est tombe déjà à 16:00 UTC.
  return isEasternDaylightTime(Date.UTC(year, monthIndex, day, 17, 0, 0, 0)) ? 16 : 17;
}

function nextSortieResetUtc(now: number): number {
  const date = new Date(now);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  const candidate = Date.UTC(year, month, day, sortieHourForUtcDate(year, month, day), 0, 0, 0);
  if (candidate > now) return candidate;
  const next = new Date(Date.UTC(year, month, day + 1));
  const nextYear = next.getUTCFullYear();
  const nextMonth = next.getUTCMonth();
  const nextDay = next.getUTCDate();
  return Date.UTC(nextYear, nextMonth, nextDay, sortieHourForUtcDate(nextYear, nextMonth, nextDay), 0, 0, 0);
}

function nextWeeklyResetUtc(now: number): number {
  const date = new Date(now);
  // 1 = lundi. Le reset hebdomadaire Warframe a lieu le lundi à 00:00 UTC.
  const daysAhead = (1 - date.getUTCDay() + 7) % 7;
  let candidate = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + daysAhead, 0, 0, 0, 0);
  if (candidate <= now) candidate += 7 * DAY_MS;
  return candidate;
}

export function getResetTimers(now: number): ResetTimer[] {
  const daily = nextUtcTime(now, 0);
  const sortie = nextSortieResetUtc(now);
  const weekly = nextWeeklyResetUtc(now);
  return [
    {
      id: 'daily',
      label: 'Reset quotidien',
      description: 'Réputation, alertes et plafonds',
      at: daily,
      remainingMs: Math.max(0, daily - now),
    },
    {
      id: 'sortie',
      label: 'Sortie du jour',
      description: 'Nouvelle rotation de la Sortie',
      at: sortie,
      remainingMs: Math.max(0, sortie - now),
    },
    {
      id: 'weekly',
      label: 'Reset hebdomadaire',
      description: 'Archonte, Circuit et défis hebdomadaires',
      at: weekly,
      remainingMs: Math.max(0, weekly - now),
    },
  ];
}

/* ------------------------------------------------------------------ */
/* Fissures                                                            */
/* ------------------------------------------------------------------ */

export interface ActiveFissure {
  fissure: Fissure;
  endsAt: number;
  remainingMs: number;
}

export function getActiveFissures(world: Worldstate | undefined, now: number): ActiveFissure[] {
  const list = Array.isArray(world?.fissures) ? world.fissures : [];
  const active: ActiveFissure[] = [];
  for (const fissure of list) {
    if (!fissure || typeof fissure !== 'object') continue;
    const endsAt = parseDateMs(fissure.expiry);
    if (endsAt === null || endsAt <= now) continue;
    active.push({ fissure, endsAt, remainingMs: endsAt - now });
  }
  return active.sort((a, b) => a.endsAt - b.endsAt);
}

export function fissureTierTone(tier: string | null | undefined): BadgeTone {
  const normalized = (tier ?? '').toLowerCase();
  if (normalized.includes('lith')) return 'ice';
  if (normalized.includes('meso')) return 'mint';
  if (normalized.includes('neo')) return 'gold';
  if (normalized.includes('axi')) return 'violet';
  if (normalized.includes('requiem')) return 'coral';
  if (normalized.includes('omnia')) return 'amber';
  return 'neutral';
}

export function fissureTierLabel(tier: string | null | undefined): string {
  const value = (tier ?? '').trim();
  return value || 'Inconnu';
}

/* ------------------------------------------------------------------ */
/* Voyageurs (Baro Ki'Teer & Varzia)                                   */
/* ------------------------------------------------------------------ */

export type TraderKey = 'baro' | 'varzia';
export type TraderState = 'active' | 'upcoming' | 'ended' | 'unknown';
export type TraderCurrency = 'Ducats' | 'Aya';

export interface TraderSnapshot {
  key: TraderKey;
  name: string;
  location: string;
  state: TraderState;
  startsAt: number | null;
  endsAt: number | null;
  targetAt: number | null;
  remainingMs: number;
  inventory: TraderItem[];
  currencyLabel: TraderCurrency;
}

function buildTrader(
  key: TraderKey,
  fallbackName: string,
  currencyLabel: TraderCurrency,
  trader: VoidTrader | null | undefined,
  now: number,
): TraderSnapshot {
  const startsAt = parseDateMs(trader?.activation);
  const endsAt = parseDateMs(trader?.expiry);
  let state: TraderState = 'unknown';
  let targetAt: number | null = null;

  if (startsAt !== null && now < startsAt) {
    state = 'upcoming';
    targetAt = startsAt;
  } else if (endsAt !== null && now < endsAt) {
    state = 'active';
    targetAt = endsAt;
  } else if (startsAt !== null || endsAt !== null) {
    state = 'ended';
  }

  const inventory = Array.isArray(trader?.inventory)
    ? trader.inventory.filter((entry): entry is TraderItem => Boolean(entry && typeof entry.item === 'string' && entry.item.trim()))
    : [];

  return {
    key,
    name: trader?.character?.trim() || fallbackName,
    location: trader?.location?.trim() || 'Localisation inconnue',
    state,
    startsAt,
    endsAt,
    targetAt,
    remainingMs: targetAt !== null ? Math.max(0, targetAt - now) : 0,
    inventory,
    currencyLabel,
  };
}

export function getTraderSnapshots(world: Worldstate | undefined, now: number): TraderSnapshot[] {
  return [
    buildTrader('baro', "Baro Ki'Teer", 'Ducats', world?.voidTrader, now),
    buildTrader('varzia', 'Varzia', 'Aya', world?.vaultTrader, now),
  ];
}

export function traderStatusLabel(trader: TraderSnapshot): string {
  switch (trader.state) {
    case 'active':
      return 'En visite';
    case 'upcoming':
      return 'Arrive bientôt';
    case 'ended':
      return 'Visite terminée';
    default:
      return 'Aucune visite';
  }
}

/* ------------------------------------------------------------------ */
/* Missions : Sortie, Archonte, Arbitrage, Steel Path                  */
/* ------------------------------------------------------------------ */

export interface SortieMissionView {
  index: number;
  node?: string;
  missionType?: string;
  modifier?: string;
  modifierDescription?: string;
  faction?: string;
}

export function getSortieMissions(sortie: Sortie | null | undefined): SortieMissionView[] {
  if (!sortie) return [];
  const variants = Array.isArray(sortie.variants) ? sortie.variants : [];
  if (variants.length > 0) {
    return variants.map((variant, index) => ({
      index: index + 1,
      node: variant.node || variant.nodeKey || undefined,
      missionType: variant.missionType || variant.missionTypeKey || undefined,
      modifier: variant.modifier || undefined,
      modifierDescription: variant.modifierDescription || undefined,
    }));
  }
  const missions = Array.isArray(sortie.missions) ? sortie.missions : [];
  return missions.map((mission, index) => ({
    index: index + 1,
    node: mission.node || mission.nodeKey || undefined,
    missionType: mission.type || mission.missionType || mission.typeKey || mission.missionTypeKey || undefined,
    modifier: mission.modifier || undefined,
    modifierDescription: mission.modifierDescription || undefined,
    faction: mission.faction || undefined,
  }));
}

export function isArbitrationLive(arbitration: Arbitration | null | undefined, now: number): boolean {
  if (!arbitration || arbitration.expired === true) return false;
  if (!arbitration.node || !arbitration.node.trim()) return false;
  if ((arbitration.type ?? '').trim().toLowerCase() === 'unknown') return false;
  const startsAt = parseDateMs(arbitration.activation);
  const endsAt = parseDateMs(arbitration.expiry);
  if (startsAt === null || endsAt === null || endsAt <= now) return false;
  return true;
}

export function isSteelPathLive(steelPath: SteelPath | null | undefined, now: number): boolean {
  if (!steelPath) return false;
  const endsAt = parseDateMs(steelPath.expiry);
  return endsAt !== null && endsAt > now;
}

/* ------------------------------------------------------------------ */
/* Archimédéas                                                         */
/* ------------------------------------------------------------------ */

interface ArchimedeaRawRisk {
  key?: string;
  name?: string;
  description?: string;
  isHard?: boolean;
}

interface ArchimedeaRawMission {
  faction?: string;
  missionType?: string;
  missionTypeKey?: string;
  deviation?: { key?: string; name?: string; description?: string };
  risks?: ArchimedeaRawRisk[];
}

interface ArchimedeaRaw {
  id?: string;
  activation?: string;
  expiry?: string;
  type?: string;
  typeKey?: string;
  missions?: ArchimedeaRawMission[];
  personalModifiers?: Array<{ key?: string; name?: string; description?: string }>;
}

export interface ArchimedeaRiskView {
  name: string;
  description?: string;
  isHard: boolean;
}

export interface ArchimedeaMissionView {
  faction?: string;
  missionType: string;
  deviation?: { name?: string; description?: string };
  risks: ArchimedeaRiskView[];
}

export interface ArchimedeaModifierView {
  name: string;
  description?: string;
}

export interface ArchimedeaView {
  id?: string;
  code: string;
  expiry?: string;
  startsAt: number | null;
  endsAt: number | null;
  missions: ArchimedeaMissionView[];
  personalModifiers: ArchimedeaModifierView[];
}

export function buildArchimedeas(world: Worldstate | undefined): ArchimedeaView[] {
  const rawList = Array.isArray(world?.archimedeas) ? (world.archimedeas as unknown as ArchimedeaRaw[]) : [];
  return rawList
    .filter((raw): raw is ArchimedeaRaw => Boolean(raw && typeof raw === 'object'))
    .map((raw, index) => {
      const compactCode = (raw.typeKey || raw.type || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      const missions: ArchimedeaMissionView[] = (Array.isArray(raw.missions) ? raw.missions : [])
        .filter((mission): mission is ArchimedeaRawMission => Boolean(mission && typeof mission === 'object'))
        .map((mission) => {
        const risks = (Array.isArray(mission.risks) ? mission.risks : [])
          .filter((risk): risk is ArchimedeaRawRisk => Boolean(risk && (risk.name || risk.description)))
          .map((risk) => ({
            name: risk.name?.trim() || 'Risque',
            description: risk.description?.trim() || undefined,
            isHard: risk.isHard === true,
          }));
        return {
          faction: mission.faction?.trim() || undefined,
          missionType: mission.missionType?.trim() || mission.missionTypeKey?.trim() || 'Mission',
          deviation: mission.deviation?.name
            ? { name: mission.deviation.name.trim(), description: mission.deviation.description?.trim() || undefined }
            : undefined,
          risks,
        };
      });
      const personalModifiers: ArchimedeaModifierView[] = (Array.isArray(raw.personalModifiers) ? raw.personalModifiers : [])
        .filter((modifier) => Boolean(modifier && (modifier.name || modifier.description)))
        .map((modifier) => ({
          name: modifier.name?.trim() || 'Modificateur',
          description: modifier.description?.trim() || undefined,
        }));
      return {
        id: raw.id,
        code: compactCode || `SÉRIE ${index + 1}`,
        expiry: raw.expiry,
        startsAt: parseDateMs(raw.activation),
        endsAt: parseDateMs(raw.expiry),
        missions,
        personalModifiers,
      };
    });
}

/* ------------------------------------------------------------------ */
/* Récompenses                                                         */
/* ------------------------------------------------------------------ */

export interface RewardLine {
  name: string;
  count: number;
  kind: 'item' | 'credits';
}

export function getRewardLines(reward: Reward | null | undefined): RewardLine[] {
  if (!reward) return [];
  const lines: RewardLine[] = [];
  const seen = new Set<string>();

  for (const item of Array.isArray(reward.countedItems) ? reward.countedItems : []) {
    if (!item) continue;
    const name = (item.type || item.key || '').trim();
    const count = typeof item.count === 'number' && Number.isFinite(item.count) ? item.count : 1;
    if (!name || count <= 0) continue;
    const dedupe = `${name}:${count}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    lines.push({ name, count, kind: 'item' });
  }

  for (const raw of Array.isArray(reward.items) ? reward.items : []) {
    const name = typeof raw === 'string' ? raw.trim() : '';
    if (!name) continue;
    const dedupe = `${name}:1`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    lines.push({ name, count: 1, kind: 'item' });
  }

  if (typeof reward.credits === 'number' && Number.isFinite(reward.credits) && reward.credits > 0) {
    lines.push({ name: 'crédits', count: reward.credits, kind: 'credits' });
  }
  return lines;
}

export function formatRewardLine(line: RewardLine): string {
  if (line.kind === 'credits') return `${formatNumber(line.count)} crédits`;
  if (line.count > 1) return `${formatNumber(line.count)} × ${line.name}`;
  return line.name;
}

export function getRewardSummary(reward: Reward | null | undefined, max = 2): string {
  const lines = getRewardLines(reward);
  if (lines.length === 0) return '';
  const visible = lines.slice(0, max).map(formatRewardLine);
  if (lines.length > max) visible.push(`+${lines.length - max}`);
  return visible.join(' · ');
}

export function hasReward(reward: Reward | null | undefined): boolean {
  return getRewardLines(reward).length > 0;
}

/* ------------------------------------------------------------------ */
/* Invasions                                                           */
/* ------------------------------------------------------------------ */

export interface InvasionSideView {
  faction: string;
  reward: Reward | null;
  rewardSummary: string;
  rewardLines: RewardLine[];
}

export interface InvasionView {
  invasion: Invasion;
  node: string;
  desc: string;
  percent: number;
  attacker: InvasionSideView;
  defender: InvasionSideView;
}

function buildInvasionSide(side: { faction?: string; reward?: Reward } | undefined, fallbackFaction: string): InvasionSideView {
  const reward = side?.reward ?? null;
  return {
    faction: side?.faction?.trim() || fallbackFaction,
    reward,
    rewardSummary: getRewardSummary(reward, 2),
    rewardLines: getRewardLines(reward),
  };
}

/** Invasions en cours, les plus avancées d'abord. */
export function buildActiveInvasions(world: Worldstate | undefined): InvasionView[] {
  const list = Array.isArray(world?.invasions) ? world.invasions : [];
  const views: InvasionView[] = [];
  for (const invasion of list) {
    if (!invasion || typeof invasion !== 'object' || invasion.completed === true) continue;
    const rawCompletion = typeof invasion.completion === 'number' ? invasion.completion : 0;
    if (rawCompletion < 0 || rawCompletion >= 100) continue;
    const percent = clamp(rawCompletion, 0, 100);
    views.push({
      invasion,
      node: invasion.node?.trim() || 'Nœud inconnu',
      desc: invasion.desc?.trim() || 'Invasion en cours',
      percent,
      attacker: buildInvasionSide(invasion.attacker, 'Attaquant'),
      defender: buildInvasionSide(invasion.defender, 'Défenseur'),
    });
  }
  return views.sort((a, b) => b.percent - a.percent);
}

/* ------------------------------------------------------------------ */
/* Alertes                                                             */
/* ------------------------------------------------------------------ */

export interface AlertView {
  alert: Alert;
  title: string;
  node: string;
  missionType: string;
  faction: string;
  levels: string | null;
  reward: Reward | null;
  rewardSummary: string;
  endsAt: number | null;
  remainingMs: number | null;
}

export function buildActiveAlerts(world: Worldstate | undefined, now: number): AlertView[] {
  const list = Array.isArray(world?.alerts) ? world.alerts : [];
  const views: AlertView[] = [];
  for (const alert of list) {
    if (!alert || typeof alert !== 'object') continue;
    const endsAt = parseDateMs(alert.expiry);
    if (endsAt !== null && endsAt <= now) continue;
    const mission = alert.mission ?? {};
    const min = typeof mission.minEnemyLevel === 'number' ? mission.minEnemyLevel : null;
    const max = typeof mission.maxEnemyLevel === 'number' ? mission.maxEnemyLevel : null;
    let levels: string | null = null;
    if (min !== null && max !== null) levels = `Niv. ${formatNumber(min)}–${formatNumber(max)}`;
    else if (min !== null) levels = `Niv. ${formatNumber(min)}+`;
    else if (max !== null) levels = `Niv. ≤ ${formatNumber(max)}`;
    const reward = mission.reward ?? null;
    views.push({
      alert,
      title: mission.description?.trim() || 'Alerte',
      node: mission.node?.trim() || 'Nœud inconnu',
      missionType: mission.type?.trim() || 'Mission',
      faction: mission.faction?.trim() || 'Faction inconnue',
      levels,
      reward,
      rewardSummary: getRewardSummary(reward, 3),
      endsAt,
      remainingMs: endsAt !== null ? Math.max(0, endsAt - now) : null,
    });
  }
  return views.sort((a, b) => (a.endsAt ?? Number.POSITIVE_INFINITY) - (b.endsAt ?? Number.POSITIVE_INFINITY));
}

/* ------------------------------------------------------------------ */
/* Nightwave                                                           */
/* ------------------------------------------------------------------ */

export interface ChallengeView {
  key: string;
  title: string;
  desc: string;
  reputation: number;
  isDaily: boolean;
  isElite: boolean;
  kindLabel: string;
  tone: BadgeTone;
  endsAt: number | null;
  remainingMs: number | null;
}

export function buildActiveChallenges(world: Worldstate | undefined, now: number): ChallengeView[] {
  const challenges: NightwaveChallenge[] = Array.isArray(world?.nightwave?.activeChallenges)
    ? world.nightwave.activeChallenges
    : [];
  const mapped: ChallengeView[] = [];
  challenges.forEach((challenge, index) => {
    if (!challenge || typeof challenge !== 'object') return;
    const endsAt = parseDateMs(challenge.expiry);
    if (endsAt !== null && endsAt <= now) return;
    const isDaily = challenge.isDaily === true;
    const isElite = challenge.isElite === true;
    mapped.push({
      key: challenge.id || `nightwave-${index}`,
      title: challenge.title?.trim() || 'Défi Nightwave',
      desc: challenge.desc?.trim() || 'Description indisponible.',
      reputation: typeof challenge.reputation === 'number' && Number.isFinite(challenge.reputation) ? challenge.reputation : 0,
      isDaily,
      isElite,
      kindLabel: isElite ? 'Élite' : isDaily ? 'Quotidien' : 'Hebdo',
      tone: isElite ? 'coral' : isDaily ? 'gold' : 'violet',
      endsAt,
      remainingMs: endsAt !== null ? Math.max(0, endsAt - now) : null,
    });
  });
  const weight = (challenge: ChallengeView) => (challenge.isDaily ? 0 : challenge.isElite ? 2 : 1);
  return mapped.sort((a, b) => weight(a) - weight(b));
}

/* ------------------------------------------------------------------ */
/* Offres du jour                                                      */
/* ------------------------------------------------------------------ */

export interface DealView {
  id: string;
  item: string;
  discount: number;
  salePrice: number;
  originalPrice: number | null;
  sold: number;
  total: number;
  stockPercent: number;
  endsAt: number | null;
  remainingMs: number | null;
}

export function buildActiveDeals(world: Worldstate | undefined, now: number): DealView[] {
  const list = Array.isArray(world?.dailyDeals) ? world.dailyDeals : [];
  const views: DealView[] = [];
  list.forEach((deal, index) => {
    if (!deal || typeof deal !== 'object') return;
    const endsAt = parseDateMs(deal.expiry);
    if (endsAt !== null && endsAt <= now) return;
    const item = deal.item?.trim() || 'Offre du jour';
    const salePrice = typeof deal.salePrice === 'number' && Number.isFinite(deal.salePrice) ? deal.salePrice : 0;
    const originalPrice =
      typeof deal.originalPrice === 'number' && Number.isFinite(deal.originalPrice) && deal.originalPrice > 0
        ? deal.originalPrice
        : null;
    const discount =
      typeof deal.discount === 'number' && Number.isFinite(deal.discount)
        ? deal.discount
        : originalPrice && originalPrice > salePrice
          ? Math.round((1 - salePrice / originalPrice) * 100)
          : 0;
    const sold = typeof deal.sold === 'number' && deal.sold > 0 ? deal.sold : 0;
    const total = typeof deal.total === 'number' && deal.total > 0 ? deal.total : 0;
    views.push({
      id: deal.id || `deal-${index}`,
      item,
      discount,
      salePrice,
      originalPrice,
      sold,
      total,
      stockPercent: total > 0 ? clamp((sold / total) * 100, 0, 100) : 0,
      endsAt,
      remainingMs: endsAt !== null ? Math.max(0, endsAt - now) : null,
    });
  });
  return views.sort((a, b) => (a.endsAt ?? Number.POSITIVE_INFINITY) - (b.endsAt ?? Number.POSITIVE_INFINITY));
}

/* ------------------------------------------------------------------ */
/* Événements & actualités                                             */
/* ------------------------------------------------------------------ */

export interface EventView {
  id: string;
  title: string;
  description: string;
  node: string | null;
  faction: string | null;
  endsAt: number | null;
  remainingMs: number | null;
  progress: number | null;
}

export function buildActiveEvents(world: Worldstate | undefined, now: number): EventView[] {
  const list = Array.isArray(world?.events) ? world.events : [];
  const views: EventView[] = [];
  list.forEach((event: WorldEvent, index) => {
    if (!event || typeof event !== 'object') return;
    const endsAt = parseDateMs(event.expiry);
    if (endsAt !== null && endsAt <= now) return;
    const title = stripMarkup(event.tooltip || event.description || '') || 'Événement en cours';
    const rawDescription = stripMarkup(event.description || event.tooltip || '');
    const description = rawDescription && rawDescription !== title ? rawDescription : '';

    let progress: number | null = null;
    if (typeof event.health === 'number' && typeof event.maximumHealth === 'number' && event.maximumHealth > 0) {
      progress = clamp((event.health / event.maximumHealth) * 100, 0, 100);
    } else if (
      typeof event.currentScore === 'number' &&
      typeof event.maximumScore === 'number' &&
      event.maximumScore > 0
    ) {
      progress = clamp((event.currentScore / event.maximumScore) * 100, 0, 100);
    }

    views.push({
      id: event.id || `event-${index}`,
      title,
      description,
      node: event.node?.trim() || null,
      faction: event.faction?.trim() || null,
      endsAt,
      remainingMs: endsAt !== null ? Math.max(0, endsAt - now) : null,
      progress,
    });
  });
  return views.sort((a, b) => (a.endsAt ?? Number.POSITIVE_INFINITY) - (b.endsAt ?? Number.POSITIVE_INFINITY));
}

export type NewsCategory = 'Mise à jour' | 'Prime Access' | 'Stream' | 'Annonce';

export interface NewsView {
  id: string;
  title: string;
  link: string | null;
  dateMs: number | null;
  category: NewsCategory;
}

/** Retire les balises BBCode/HTML résiduelles des messages d'actualité. */
export function stripMarkup(text: string): string {
  return text
    .replace(/\[url=[^\]]*\]/gi, '')
    .replace(/\[\/?(?:b|i|u|url|quote|center|h[1-6]|size|color|font)[^\]]*\]/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

interface NewsRaw {
  id?: string;
  message?: string;
  link?: string;
  date?: string;
  translations?: Record<string, string>;
  priority?: boolean;
  update?: boolean;
  primeAccess?: boolean;
  stream?: boolean;
}

export function getNewsItems(world: Worldstate | undefined, language: Language, limit = 6): NewsView[] {
  const rawList = Array.isArray(world?.news) ? (world.news as unknown as NewsRaw[]) : [];
  const items = rawList
    .map((item, index) => {
      if (!item || typeof item !== 'object') return null;
      const localized = item.translations && typeof item.translations === 'object' ? item.translations[language] : undefined;
      const title = stripMarkup(localized || item.message || '');
      if (!title) return null;
      // Le drapeau `primeAccess` de l'API est parfois posé sur des PSA : on ne classe
      // en Prime Access que si le titre parle bien d'une Prime.
      const category: NewsCategory = item.update
        ? 'Mise à jour'
        : item.stream
          ? 'Stream'
          : item.primeAccess && /prime/i.test(title)
            ? 'Prime Access'
            : 'Annonce';
      const link = typeof item.link === 'string' && /^https?:\/\//i.test(item.link) ? item.link : null;
      return {
        id: item.id || `news-${index}`,
        title,
        link,
        dateMs: parseDateMs(item.date),
        category,
        priority: item.priority === true,
        originalIndex: index,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  items.sort((a, b) => {
    const aReal = a.dateMs !== null;
    const bReal = b.dateMs !== null;
    if (aReal !== bReal) return aReal ? -1 : 1;
    if (aReal && bReal && a.dateMs !== b.dateMs) return (b.dateMs ?? 0) - (a.dateMs ?? 0);
    if (a.priority !== b.priority) return a.priority ? -1 : 1;
    return a.originalIndex - b.originalIndex;
  });

  return items.slice(0, limit).map(({ id, title, link, dateMs, category }) => ({ id, title, link, dateMs, category }));
}
