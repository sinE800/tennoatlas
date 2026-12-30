import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { Language, MarketItem } from './types';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function clamp(value: number, min = 0, max = 100): number {
  return Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
}

const numberFormatter = new Intl.NumberFormat('fr-FR');
const compactFormatter = new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 });

export function formatNumber(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return numberFormatter.format(value);
}

export function formatCompact(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return compactFormatter.format(value);
}

export function formatPercent(value: number | null | undefined, digits = 0): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return `${(value * 100).toFixed(digits).replace('.', ',')} %`;
}

/** Millisecondes restantesavant une date ISO (0 si dépassée ou invalide). */
export function msUntil(iso: string | null | undefined, now: number = Date.now()): number {
  if (!iso) return 0;
  const target = new Date(iso).getTime();
  if (!Number.isFinite(target)) return 0;
  return Math.max(0, target - now);
}

/** « 2 j 04 h », « 3 h 12 min », « 08:42 », « 12 s ». */
export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms)) return '—';
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (days > 0) return `${days} j ${String(hours).padStart(2, '0')} h`;
  if (hours > 0) return `${hours} h ${String(minutes).padStart(2, '0')} min`;
  if (minutes > 0) return `${minutes} min ${String(seconds).padStart(2, '0')} s`;
  return `${seconds} s`;
}

/** Format compact pour compte à rebours : « 1:04:22 » ou « 12:08 ». */
export function formatClock(ms: number): string {
  if (!Number.isFinite(ms)) return '—';
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (days > 0) return `${days}j ${String(hours).padStart(2, '0')}h`;
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function formatRelative(iso: string | null | undefined, now: number = Date.now()): string {
  if (!iso) return '—';
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return '—';
  const diff = ts - now;
  const abs = Math.abs(diff);
  if (abs < 60_000) return diff >= 0 ? 'dans quelques secondes' : 'à l’instant';
  const minutes = Math.round(abs / 60_000);
  if (minutes < 60) return diff >= 0 ? `dans ${minutes} min` : `il y a ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return diff >= 0 ? `dans ${hours} h` : `il y a ${hours} h`;
  const days = Math.round(hours / 24);
  return diff >= 0 ? `dans ${days} j` : `il y a ${days} j`;
}

export function formatTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(date);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function pluralize(count: number, singular: string, plural?: string): string {
  return `${formatNumber(count)} ${count > 1 ? (plural ?? `${singular}s`) : singular}`;
}

/**
 * Normalise les miniatures de récompenses WFCD servies par raw.githubusercontent.com
 * (souvent bloquées par le navigateur) vers le CDN jsDelivr autorisé par TennoAtlas.
 */
export function rewardAssetUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  const match = url.match(/^https?:\/\/raw\.githubusercontent\.com\/WFCD\/([^/]+)\/([^/]+)\/(.+)$/i);
  if (match) return `https://cdn.jsdelivr.net/gh/WFCD/${match[1]}@${match[2]}/${match[3]}`;
  return url;
}

/** URL d'image du CDN WarframeStatus. */
export function warframeImageUrl(imageName?: string | null): string {
  if (!imageName) return '';
  if (/^https?:\/\//i.test(imageName)) return imageName;
  return `https://cdn.warframestat.us/img/${encodeURIComponent(imageName)}`;
}

/**
 * URL d'image du CDN Warframe Market.
 * En navigateur, l'image passe par le proxy same-origin /wf-assets (le CDN direct est bloqué
 * par certains navigateurs/proxys). En bureau Tauri, la CSP autorise https://warframe.market.
 */
export function marketAssetUrl(path?: string | null): string {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  const clean = path.replace(/^\/+/, '');
  const inTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  return inTauri ? `https://warframe.market/static/assets/${clean}` : `/wf-assets/${clean}`;
}

export function marketItemName(item: MarketItem | null | undefined, language: Language): string {
  if (!item) return '';
  return item.i18n?.[language]?.name ?? item.i18n?.fr?.name ?? item.i18n?.en?.name ?? item.slug;
}

export function marketItemIcon(item: MarketItem | null | undefined, language: Language): string {
  if (!item?.i18n) return '';
  const entry = item.i18n[language] ?? item.i18n.fr ?? item.i18n.en;
  return marketAssetUrl(entry?.thumb || entry?.icon);
}

/** Titre lisible pour un slug Warframe Market (« ash_prime_set »). */
export function humanizeSlug(slug: string): string {
  return slug
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function clampText(value: string, max = 180): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1).trimEnd()}…`;
}

export function safeErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error) return error;
  return 'Une erreur inattendue est survenue.';
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback ci-dessous.
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    try {
      area.select();
      return document.execCommand('copy');
    } finally {
      area.remove();
    }
  } catch {
    return false;
  }
}
