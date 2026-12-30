import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  Database,
  Download,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui';
import { isDesktop, setOverlayClickThrough } from '@/lib/desktop';
import { formatNumber, safeErrorMessage } from '@/lib/utils';
import {
  sanitizeFoundryGoals,
  sanitizeFoundryJobs,
  sanitizeInventory,
} from '@/features/foundry/foundryModel';
import {
  sanitizeJournal,
  sanitizePriceAlerts,
  useAppStore,
  type OverlayPreferences,
  type PortableAppData,
} from '@/store/useAppStore';
import { InlineFeedback, SettingsCard } from './SettingsControls';

const EXPORT_APP_ID = 'TennoAtlas';
/** Les sauvegardes exportées par TennoScope 0.0.1 restent importables. */
const LEGACY_EXPORT_APP_IDS = ['TennoScope'];
const EXPORT_FORMAT_VERSION = 2;
const MAX_IMPORT_BYTES = 1_000_000;

interface DataFeedback {
  tone: 'ok' | 'error' | 'info';
  text: string;
}

type ResetScope = 'progress' | 'all';

function pickStringArray(value: unknown, max = 2000): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.filter((entry): entry is string => typeof entry === 'string').slice(0, max);
}

/** Valide et normalise les données importées ; tout champ inconnu ou mal typé est ignoré. */
export function sanitizePortableData(input: Record<string, unknown>): PortableAppData {
  const result: PortableAppData = {};

  if (input.platform === 'pc' || input.platform === 'ps4' || input.platform === 'xb1' || input.platform === 'swi') {
    result.platform = input.platform;
  }
  if (input.language === 'fr' || input.language === 'en') {
    result.language = input.language;
  }
  if (typeof input.displayName === 'string') {
    result.displayName = input.displayName.trim().slice(0, 32) || 'Tenno';
  }
  if (typeof input.refreshSeconds === 'number' && Number.isFinite(input.refreshSeconds)) {
    result.refreshSeconds = Math.min(900, Math.max(15, Math.round(input.refreshSeconds)));
  }

  if (input.overlay && typeof input.overlay === 'object' && !Array.isArray(input.overlay)) {
    const source = input.overlay as Record<string, unknown>;
    const overlay: Partial<OverlayPreferences> = {};
    if (typeof source.opacity === 'number' && Number.isFinite(source.opacity)) {
      overlay.opacity = Math.min(1, Math.max(0.5, source.opacity));
    }
    if (typeof source.clickThrough === 'boolean') overlay.clickThrough = source.clickThrough;
    if (typeof source.compact === 'boolean') overlay.compact = source.compact;
    if (typeof source.showCycles === 'boolean') overlay.showCycles = source.showCycles;
    if (typeof source.showFissures === 'boolean') overlay.showFissures = source.showFissures;
    if (typeof source.showTrader === 'boolean') overlay.showTrader = source.showTrader;
    result.overlay = overlay;
  }

  const favorites = pickStringArray(input.favorites);
  if (favorites) result.favorites = [...new Set(favorites)];
  const mastered = pickStringArray(input.mastered);
  if (mastered) result.mastered = [...new Set(mastered)];
  const owned = pickStringArray(input.owned);
  if (owned) result.owned = [...new Set(owned)];

  if (Array.isArray(input.tracked)) {
    const tracked = input.tracked
      .filter(
        (entry): entry is Record<string, unknown> =>
          Boolean(entry) && typeof entry === 'object' && !Array.isArray(entry),
      )
      .filter((entry) => typeof entry.slug === 'string' && typeof entry.name === 'string')
      .slice(0, 24)
      .map((entry) => ({
        slug: entry.slug as string,
        name: entry.name as string,
        icon: typeof entry.icon === 'string' ? entry.icon : undefined,
        addedAt: typeof entry.addedAt === 'number' && Number.isFinite(entry.addedAt) ? entry.addedAt : Date.now(),
      }));
    result.tracked = tracked;
  }

  const inventory = sanitizeInventory(input.inventory);
  if (inventory) result.inventory = inventory;
  const foundryGoals = sanitizeFoundryGoals(input.foundryGoals);
  if (foundryGoals) result.foundryGoals = foundryGoals;
  const foundryJobs = sanitizeFoundryJobs(input.foundryJobs);
  if (foundryJobs) result.foundryJobs = foundryJobs;
  const tradeJournal = sanitizeJournal(input.tradeJournal);
  if (tradeJournal) result.tradeJournal = tradeJournal;
  const priceAlerts = sanitizePriceAlerts(input.priceAlerts);
  if (priceAlerts) result.priceAlerts = priceAlerts;

  return result;
}

export function DataCard() {
  const importData = useAppStore((state) => state.importData);
  const setOverlayPreferences = useAppStore((state) => state.setOverlayPreferences);
  const resetProgress = useAppStore((state) => state.resetProgress);
  const resetAll = useAppStore((state) => state.resetAll);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const confirmPanelRef = useRef<HTMLDivElement>(null);
  const confirmButtonRef = useRef<HTMLButtonElement>(null);
  const confirmTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [feedback, setFeedback] = useState<DataFeedback | null>(null);
  const [confirm, setConfirm] = useState<ResetScope | null>(null);
  const [importing, setImporting] = useState(false);

  // À l'ouverture de la confirmation, le focus va sur « Confirmer » ; à la fermeture, il revient au bouton d'origine.
  useEffect(() => {
    if (!confirm) return;
    const trigger = confirmTriggerRef.current;
    const timer = window.setTimeout(() => (confirmButtonRef.current ?? confirmPanelRef.current)?.focus(), 30);
    return () => {
      window.clearTimeout(timer);
      trigger?.focus();
    };
  }, [confirm]);

  const handleExport = () => {
    const state = useAppStore.getState();
    const data: PortableAppData = {
      platform: state.platform,
      language: state.language,
      displayName: state.displayName,
      refreshSeconds: state.refreshSeconds,
      overlay: { ...state.overlay },
      favorites: [...state.favorites],
      tracked: [...state.tracked],
      mastered: [...state.mastered],
      owned: [...state.owned],
      inventory: { ...state.inventory },
      foundryGoals: state.foundryGoals.map((goal) => ({ ...goal })),
      foundryJobs: state.foundryJobs.map((job) => ({ ...job, consumed: job.consumed.map((item) => ({ ...item })) })),
      tradeJournal: state.tradeJournal.map((entry) => ({ ...entry })),
      priceAlerts: state.priceAlerts.map((alert) => ({ ...alert })),
    };
    const file = {
      app: EXPORT_APP_ID,
      formatVersion: EXPORT_FORMAT_VERSION,
      exportedAt: new Date().toISOString(),
      data,
    };

    try {
      const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `tennoatlas-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      setFeedback({
        tone: 'ok',
        text: `Sauvegarde exportée : ${formatNumber(data.mastered?.length ?? 0)} objets maîtrisés, ${formatNumber(data.owned?.length ?? 0)} possédés, ${formatNumber(Object.keys(data.inventory ?? {}).length)} stocks, ${formatNumber(data.foundryGoals?.length ?? 0)} objectifs, ${formatNumber(data.foundryJobs?.length ?? 0)} fabrications en cours, ${formatNumber(data.tradeJournal?.length ?? 0)} trades et ${formatNumber(data.priceAlerts?.length ?? 0)} alertes de prix. Aucun secret n’est inclus.`,
      });
    } catch {
      setFeedback({ tone: 'error', text: 'L’export a échoué dans cet environnement. Réessayez depuis l’application de bureau.' });
    }
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setFeedback(null);
    if (file.size > MAX_IMPORT_BYTES) {
      setFeedback({ tone: 'error', text: 'Fichier trop volumineux (1 Mo maximum). Vérifiez qu’il s’agit bien d’une sauvegarde TennoAtlas.' });
      return;
    }

    setImporting(true);
    try {
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error('Le fichier n’est pas un JSON valide.');
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Ce fichier n’est pas une sauvegarde TennoAtlas valide.');
      }
      const record = parsed as Record<string, unknown>;
      const appId = typeof record.app === 'string' ? record.app : '';
      if (appId !== EXPORT_APP_ID && !LEGACY_EXPORT_APP_IDS.includes(appId)) {
        throw new Error('Ce fichier n’est pas une sauvegarde TennoAtlas valide (application inconnue).');
      }
      if (!record.data || typeof record.data !== 'object' || Array.isArray(record.data)) {
        throw new Error('La sauvegarde ne contient pas de données exploitables.');
      }
      const portable = sanitizePortableData(record.data as Record<string, unknown>);
      if (Object.keys(portable).length === 0) {
        throw new Error('La sauvegarde ne contient aucune donnée reconnue.');
      }

      importData(portable);
      if (portable.overlay?.clickThrough !== undefined && isDesktop()) {
        const wanted = Boolean(portable.overlay.clickThrough);
        void setOverlayClickThrough(wanted).catch(() => {
          // La préférence ne doit pas rester bloquée sur un clic à travers non appliqué.
          if (wanted) setOverlayPreferences({ clickThrough: false });
        });
      }
      setConfirm(null);
      setFeedback({
        tone: 'ok',
        text: 'Sauvegarde importée : préférences et progression locale mises à jour.',
      });
    } catch (error) {
      setFeedback({ tone: 'error', text: safeErrorMessage(error) });
    } finally {
      setImporting(false);
    }
  };

  const confirmReset = () => {
    if (confirm === 'progress') {
      resetProgress();
      setFeedback({ tone: 'ok', text: 'Progression locale effacée : maîtrise, possession, inventaire, forge, favoris, suivi marché, journal de trades et alertes de prix. Les réglages restent intacts.' });
    } else if (confirm === 'all') {
      resetAll();
      if (isDesktop()) void setOverlayClickThrough(false).catch(() => undefined);
      setFeedback({
        tone: 'ok',
        text: 'Réglages et progression locale réinitialisés.',
      });
    }
    setConfirm(null);
  };

  return (
    <SettingsCard
      icon={<Database className="h-5 w-5" aria-hidden="true" />}
      title="Données & confidentialité"
      description="Vos réglages et votre progression restent sur cet appareil (localStorage). Exportez ou restaurez-les à tout moment."
    >
      <div className="grid gap-2.5">
        <Button
          variant="secondary"
          icon={<Download className="h-4 w-4" aria-hidden="true" />}
          onClick={handleExport}
          className="w-full"
        >
          Exporter mes données
        </Button>
        <Button
          variant="secondary"
          icon={<Upload className="h-4 w-4" aria-hidden="true" />}
          loading={importing}
          onClick={() => fileInputRef.current?.click()}
          className="w-full"
        >
          Importer une sauvegarde
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(event) => void handleImportFile(event)}
          aria-hidden="true"
          tabIndex={-1}
        />
      </div>

      {feedback && <InlineFeedback tone={feedback.tone}>{feedback.text}</InlineFeedback>}

      <div className="flex items-start gap-2.5 rounded-xl border border-mint-400/15 bg-mint-400/[0.04] px-3.5 py-3 text-[11px] leading-relaxed text-slate-400">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-mint-300" aria-hidden="true" />
        <span>
          Le fichier exporté contient uniquement vos préférences et votre progression locale (arsenal, inventaire, objectifs,
          fabrications en cours, journal de trades et alertes de prix). Aucun jeton ni mot de passe n’est inclus.
        </span>
      </div>

      <div className="space-y-3.5 rounded-xl border border-coral-400/15 bg-coral-400/[0.035] p-3.5">
        <div className="flex items-center gap-2">
          <RotateCcw className="h-3.5 w-3.5 text-coral-400/80" aria-hidden="true" />
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-coral-400/90">Zone de réinitialisation</p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-100">Effacer la progression locale</p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
              Maîtrise, possession, inventaire, forge (objectifs et fabrications), favoris, suivi marché, journal de trades et alertes de prix. Les réglages restent intacts.
            </p>
          </div>
          <Button
            size="sm"
            variant="danger"
            icon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={(event) => {
              confirmTriggerRef.current = event.currentTarget;
              setConfirm('progress');
            }}
            disabled={Boolean(confirm)}
            className="shrink-0"
          >
            Effacer
          </Button>
        </div>

        <div className="hairline" aria-hidden="true" />

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-100">Tout réinitialiser</p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
              Progression et réglages.
            </p>
          </div>
          <Button
            size="sm"
            variant="danger"
            icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={(event) => {
              confirmTriggerRef.current = event.currentTarget;
              setConfirm('all');
            }}
            disabled={Boolean(confirm)}
            className="shrink-0"
          >
            Réinitialiser
          </Button>
        </div>

        {confirm && (
          <div
            ref={confirmPanelRef}
            tabIndex={-1}
            role="alertdialog"
            aria-label="Confirmation de la réinitialisation"
            aria-describedby="reset-confirm-description"
            className="rounded-xl border border-coral-400/25 bg-abyss-950/55 p-3.5 outline-none"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-coral-400" aria-hidden="true" />
              <p id="reset-confirm-description" className="text-xs leading-relaxed text-slate-200">
                {confirm === 'progress'
                  ? 'Confirmer l’effacement de toute la progression locale ? Cette action est irréversible.'
                  : 'Confirmer la réinitialisation complète des réglages et de la progression ? Cette action est irréversible.'}
              </p>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>
                Annuler
              </Button>
              <Button
                ref={confirmButtonRef}
                size="sm"
                variant="danger"
                icon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={confirmReset}
              >
                Confirmer
              </Button>
            </div>
          </div>
        )}
      </div>
    </SettingsCard>
  );
}
