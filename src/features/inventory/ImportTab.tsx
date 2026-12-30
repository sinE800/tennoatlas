import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ClipboardList,
  Download,
  Lock,
  RefreshCw,
  Store,
  Upload,
} from 'lucide-react';
import { Badge, Button, Card, EmptyState, SegmentedControl, type SegmentOption } from '@/components/ui';
import type { MarketCatalogItem } from '@/features/market/marketApi';
import { fetchMyMarketOrders } from '@/features/market/marketAuth';
import { formatNumber, safeErrorMessage } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { MAX_INVENTORY_COUNT } from '@/features/foundry/foundryModel';
import {
  MAX_IMPORT_TEXT_LENGTH,
  buildCsvExport,
  buildInventoryCsvRows,
  buildMarketOrderImport,
  parseInventoryFile,
  type ImportLookupEntry,
  type ImportMode,
  type ImportRow,
} from './inventoryImport';

export interface ImportTabProps {
  lookup: ImportLookupEntry[];
  marketItems: MarketCatalogItem[];
  marketLoading: boolean;
  catalogLoading: boolean;
  /** Erreur de chargement du catalogue Warframe Market, si connue. */
  catalogError?: string | null;
}

interface ImportPreview {
  source: string;
  entries: ImportRow[];
  skipped: number;
  errors: string[];
  skippedBuy?: number;
  skippedUnknown?: number;
  skippedOutOfScope?: number;
  /** Les annonces Warframe Market ne donnent qu’un minimum : remplacement interdit. */
  allowReplace: boolean;
}

interface Notice {
  tone: 'ok' | 'error' | 'info';
  text: string;
}

const MAX_FILE_BYTES = 1_000_000;
const PREVIEW_LIMIT = 30;

const PREVIEW_MODES: SegmentOption<ImportMode>[] = [
  { value: 'merge', label: 'Compléter (maximum)' },
  { value: 'replace', label: 'Remplacer' },
];

const PLURAL = (count: number, singular: string, plural: string) => (count > 1 ? plural : singular);

export default function ImportTab({
  lookup,
  marketItems,
  marketLoading,
  catalogLoading,
  catalogError,
}: ImportTabProps) {
  const inventory = useAppStore((state) => state.inventory);
  const applyInventory = useAppStore((state) => state.applyInventory);
  const marketSession = useAppStore((state) => state.marketSession);
  const language = useAppStore((state) => state.language);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [mode, setMode] = useState<ImportMode>('merge');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [readingOrders, setReadingOrders] = useState(false);
  const [readingFile, setReadingFile] = useState(false);
  const [pasteText, setPasteText] = useState('');

  const busyCatalog = catalogLoading || marketLoading;
  const token = marketSession?.token ?? '';

  // Les clés déjà présentes dans l'inventaire local restent reconnues (aller-retour CSV).
  const effectiveLookup = useMemo<ImportLookupEntry[]>(() => {
    const seen = new Set(lookup.map((entry) => entry.key));
    const extras: ImportLookupEntry[] = [];
    for (const key of Object.keys(inventory)) {
      if (!seen.has(key)) extras.push({ key, name: key });
    }
    return extras.length > 0 ? [...lookup, ...extras] : lookup;
  }, [lookup, inventory]);

  const previewRows = useMemo(() => {
    if (!preview) return [];
    return preview.entries.slice(0, PREVIEW_LIMIT).map((row) => {
      const current = inventory[row.key] ?? 0;
      const final = mode === 'merge' ? Math.max(current, row.quantity) : row.quantity;
      return { ...row, current, final };
    });
  }, [preview, inventory, mode]);

  /** Ramène le focus et le regard sur le bandeau de résultat après une action en bas de page. */
  const focusNotice = () => {
    window.setTimeout(() => {
      const node = noticeRef.current;
      if (!node) return;
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      node.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
      node.focus({ preventScroll: true });
    }, 0);
  };

  /** Ramène le focus et le regard sur l’aperçu qui vient d’apparaître. */
  const focusPreview = () => {
    window.setTimeout(() => {
      const node = previewRef.current;
      if (!node) return;
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      node.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
      node.focus({ preventScroll: true });
    }, 0);
  };

  const openPreview = (next: ImportPreview) => {
    setPreview(next);
    setMode('merge');
    setNotice(null);
    if (next.entries.length === 0) {
      setNotice({
        tone: 'info',
        text: next.errors[0] ?? 'Aucune entrée exploitable n’a été trouvée.',
      });
    } else {
      focusPreview();
    }
  };

  const analyzeText = (text: string, source: string) => {
    const result = parseInventoryFile(text, effectiveLookup);
    openPreview({
      source,
      entries: result.entries,
      skipped: result.skipped,
      errors: result.errors,
      allowReplace: true,
    });
  };

  const handleReadOrders = async () => {
    if (!token || readingOrders) return;
    setReadingOrders(true);
    setNotice(null);
    try {
      const orders = await fetchMyMarketOrders(token);
      const result = buildMarketOrderImport(orders, marketItems, effectiveLookup, language);
      openPreview({
        source: 'Annonces de vente Warframe Market',
        entries: result.entries,
        skipped: 0,
        errors: [],
        skippedBuy: result.skippedBuy,
        skippedUnknown: result.skippedUnknown,
        skippedOutOfScope: result.skippedOutOfScope,
        allowReplace: false,
      });
      if (result.entries.length === 0) {
        setNotice({
          tone: 'info',
          text: 'Aucune annonce de vente exploitable : les annonces d’achat ne garantissent aucune possession, et les objets hors périmètre sont ignorés.',
        });
        focusNotice();
      }
    } catch (error) {
      setPreview(null);
      setNotice({ tone: 'error', text: safeErrorMessage(error) });
      focusNotice();
    } finally {
      setReadingOrders(false);
    }
  };

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setNotice(null);
    if (file.size > MAX_FILE_BYTES) {
      setPreview(null);
      setNotice({ tone: 'error', text: 'Fichier trop volumineux (1 Mo maximum).' });
      return;
    }
    setReadingFile(true);
    try {
      const text = await file.text();
      analyzeText(text, `Fichier ${file.name}`);
    } catch (error) {
      setPreview(null);
      setNotice({ tone: 'error', text: safeErrorMessage(error) });
    } finally {
      setReadingFile(false);
    }
  };

  const handlePasteAnalyze = () => {
    if (!pasteText.trim()) return;
    if (pasteText.length > MAX_IMPORT_TEXT_LENGTH) {
      setPreview(null);
      setNotice({ tone: 'error', text: 'Texte trop volumineux (1 Mo maximum).' });
      focusNotice();
      return;
    }
    analyzeText(pasteText, 'Texte collé');
  };

  const handleExport = () => {
    setNotice(null);
    try {
      const rows = buildInventoryCsvRows(inventory, effectiveLookup, marketItems, language);
      if (rows.length === 0) {
        setNotice({ tone: 'info', text: 'Votre inventaire est vide : il n’y a rien à exporter.' });
        return;
      }
      const csv = buildCsvExport(rows);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `tennoatlas-inventaire-${new Date().toISOString().slice(0, 10)}.csv`;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      setNotice({
        tone: 'ok',
        text: `Inventaire exporté : ${formatNumber(rows.length)} référence${rows.length > 1 ? 's' : ''} (clé, nom, quantité). Aucun secret n’est inclus.`,
      });
    } catch {
      setNotice({ tone: 'error', text: 'L’export a échoué dans cet environnement.' });
    }
  };

  const handleApply = () => {
    if (!preview || preview.entries.length === 0) return;
    const record: Record<string, number> = {};
    for (const row of preview.entries) {
      record[row.key] = Math.min(MAX_INVENTORY_COUNT, (record[row.key] ?? 0) + row.quantity);
    }
    const effectiveMode: ImportMode = preview.allowReplace ? mode : 'merge';
    applyInventory(record, effectiveMode);
    const count = preview.entries.length;
    const after = useAppStore.getState().inventory;
    const afterCount = Object.keys(after).length;
    let text: string;
    if (effectiveMode === 'replace') {
      text = `Inventaire remplacé par ${formatNumber(afterCount)} référence${afterCount > 1 ? 's' : ''}.`;
    } else {
      const kept = preview.entries.filter((row) => (after[row.key] ?? 0) >= row.quantity).length;
      const truncated = count - kept;
      text = `Inventaire complété : ${formatNumber(kept)} référence${kept > 1 ? 's' : ''} prise${kept > 1 ? 's' : ''} en compte. La plus grande quantité est conservée.`;
      if (truncated > 0) {
        text += ` ${formatNumber(truncated)} référence${truncated > 1 ? 's' : ''} ignorée${truncated > 1 ? 's' : ''} : la limite de 5 000 entrées est atteinte.`;
      }
    }
    setNotice({ tone: 'ok', text });
    setPreview(null);
    setPasteText('');
    focusNotice();
  };

  const previewCount = preview?.entries.length ?? 0;
  const remainingPreview = preview ? Math.max(0, previewCount - previewRows.length) : 0;

  return (
    <section aria-labelledby="inventory-import-heading" className="space-y-4">
      <h2 id="inventory-import-heading" className="sr-only">
        Importer l’inventaire
      </h2>

      <Card className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="label-caps text-mint-300/90">Import local & sans bot</p>
            <h3 className="mt-1 font-display text-base font-semibold tracking-tight text-slate-50">
              Ce que TennoAtlas peut lire
            </h3>
          </div>
          <Badge tone="mint" icon={<Lock className="h-3 w-3" aria-hidden="true" />}>
            Aucun accès au jeu
          </Badge>
        </div>
        <p className="text-xs leading-relaxed text-slate-400">
          Warframe n’expose pas l’inventaire d’un compte, même quand le jeu est ouvert et le compte connecté.
          TennoAtlas n’utilise aucun outil externe : pas de lecture mémoire, pas de journal du jeu, pas
          d’identifiant Digital Extremes, pas de bot. Les sources sûres sont ci-dessous.
        </p>
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-3">
            <p className="text-xs font-medium text-slate-100">Saisie manuelle</p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              Équipement, reliques, objets Prime, mods, arcanes, ressources et devises dans les onglets.
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-3">
            <p className="text-xs font-medium text-slate-100">Fichier JSON ou CSV</p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              Sauvegarde, transfert ou import d’une liste locale. Aperçu obligatoire avant application.
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-3">
            <p className="text-xs font-medium text-slate-100">Annonces de vente Warframe Market</p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              Possession minimale estimée, jamais l’inventaire complet. Les annonces d’achat sont ignorées.
            </p>
          </div>
        </div>
        {busyCatalog && (
          <p role="status" className="flex items-center gap-2 text-[11px] text-slate-400">
            <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            Chargement du catalogue d’objets pour reconnaître les clés et les noms…
          </p>
        )}
        {catalogError && !busyCatalog && (
          <p
            role="alert"
            className="rounded-xl border border-coral-400/25 bg-coral-400/[0.06] px-3.5 py-2.5 text-[11px] leading-relaxed text-coral-200"
          >
            Catalogue Warframe Market indisponible : {catalogError} Seules les clés déjà présentes dans votre stock
            restent reconnues.
          </p>
        )}
      </Card>

      {notice && (
        <div
          ref={noticeRef}
          tabIndex={-1}
          role={notice.tone === 'error' ? 'alert' : 'status'}
          className={
            notice.tone === 'error'
              ? 'flex items-start gap-2.5 rounded-xl border border-coral-400/25 bg-coral-400/[0.06] px-4 py-3 text-xs leading-relaxed text-coral-200'
              : notice.tone === 'ok'
                ? 'flex items-start gap-2.5 rounded-xl border border-mint-400/25 bg-mint-400/[0.06] px-4 py-3 text-xs leading-relaxed text-mint-200'
                : 'flex items-start gap-2.5 rounded-xl border border-ice-400/20 bg-ice-400/[0.05] px-4 py-3 text-xs leading-relaxed text-ice-200'
          }
        >
          {notice.tone === 'error' ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : notice.tone === 'ok' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <ClipboardList className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        {/* Warframe Market */}
        <Card className="flex flex-col gap-3 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gold-400/20 bg-gold-400/[0.08] text-gold-300">
              <Store className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="font-display text-base font-semibold tracking-tight text-slate-50">
                Annonces de vente Warframe Market
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Une seule lecture de vos annonces, à votre clic. Chaque annonce de vente indique au moins la quantité
                listée : c’est une possession minimale estimée, jamais une preuve. Les annonces d’achat ne sont jamais
                importées.
              </p>
            </div>
          </div>

          {marketSession?.user?.ingameName ? (
            <>
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-2.5">
                <Badge tone="mint" dot>
                  Connecté
                </Badge>
                <span className="text-xs font-medium text-slate-100">{marketSession.user.ingameName}</span>
              </div>
              <ul className="space-y-1 text-[11px] leading-relaxed text-slate-400">
                <li>• Reliques : le raffinement est précisé sur l’annonce.</li>
                <li>• Ensembles Prime : éclatés en pièces, quantités requises comprises (ex. deux lames).</li>
                <li>• Mods et arcanes : quantité de copies, tous rangs confondus.</li>
                <li>• Rivens et objets hors périmètre : ignorés et comptés dans l’aperçu.</li>
              </ul>
              <Button
                variant="secondary"
                icon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
                loading={readingOrders}
                disabled={busyCatalog || readingOrders || !token || marketItems.length === 0}
                onClick={() => void handleReadOrders()}
                className="self-start"
              >
                Lire mes annonces de vente
              </Button>
              {marketItems.length === 0 && !busyCatalog && (
                <p className="text-[11px] leading-relaxed text-slate-400">
                  Le catalogue Warframe Market n’est pas disponible : la lecture des annonces est désactivée pour le
                  moment.
                </p>
              )}
            </>
          ) : (
            <>
              <p className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-3 text-xs leading-relaxed text-slate-400">
                Connectez-vous à Warframe Market dans l’onglet Marché pour importer vos annonces de vente.
                Les conseils et la saisie manuelle restent disponibles sans connexion.
              </p>
              <Button
                size="sm"
                variant="outline"
                icon={<ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => {
                  window.location.hash = '#/market';
                }}
                className="self-start"
              >
                Ouvrir le Marché
              </Button>
            </>
          )}
        </Card>

        {/* Fichier et texte */}
        <Card className="flex flex-col gap-3 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-ice-400/20 bg-ice-400/[0.08] text-ice-300">
              <Upload className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="font-display text-base font-semibold tracking-tight text-slate-50">
                Fichier JSON ou CSV
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Formats acceptés : CSV avec en-tête <code className="font-mono text-[10px] text-slate-300">key,name,quantity</code>{' '}
                (ou <code className="font-mono text-[10px] text-slate-300">name,quantity</code>), ou JSON{' '}
                <code className="font-mono text-[10px] text-slate-300">{'{ "inventory": { … } }'}</code> /{' '}
                <code className="font-mono text-[10px] text-slate-300">{'{ "items": [ … ] }'}</code>. 1 Mo maximum.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.csv,application/json,text/csv,text/plain"
              className="hidden"
              onChange={(event) => void handleFile(event)}
              aria-hidden="true"
              tabIndex={-1}
            />
            <Button
              variant="secondary"
              icon={<Upload className="h-4 w-4" aria-hidden="true" />}
              loading={readingFile}
              disabled={busyCatalog || readingFile}
              onClick={() => fileInputRef.current?.click()}
            >
              Choisir un fichier JSON ou CSV
            </Button>
            <Button
              variant="outline"
              icon={<Download className="h-4 w-4" aria-hidden="true" />}
              disabled={busyCatalog}
              onClick={handleExport}
            >
              Exporter mon inventaire (CSV)
            </Button>
          </div>

          <div className="space-y-2">
            <label htmlFor="inventory-import-paste" className="block text-[11px] font-medium text-slate-400">
              Ou coller un inventaire (JSON ou CSV)
            </label>
            <textarea
              id="inventory-import-paste"
              value={pasteText}
              onChange={(event) => setPasteText(event.target.value)}
              rows={4}
              spellCheck={false}
              placeholder={'key,name,quantity\ncurrency:void-traces,Traces du Néant,120'}
              className="w-full resize-y rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 font-mono text-[11px] leading-relaxed text-slate-200 placeholder:text-slate-400 transition focus:border-ice-400/60 focus:ring-2 focus:ring-ice-400/25"
            />
            <Button
              size="sm"
              variant="secondary"
              icon={<ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />}
              disabled={busyCatalog || pasteText.trim().length === 0}
              onClick={handlePasteAnalyze}
            >
              Analyser le texte
            </Button>
          </div>
          <p className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-400">
            <Lock className="mt-px h-3.5 w-3.5 shrink-0 text-mint-400/80" aria-hidden="true" />
            Vos fichiers restent sur cet appareil. Aucun jeton, mot de passe ou cookie n’est exporté.
          </p>
        </Card>
      </div>

      {preview && (
        <Card
          ref={previewRef}
          tabIndex={-1}
          role="region"
          className="space-y-4 p-4 sm:p-5"
          aria-label="Aperçu de l’import"
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0">
              <p className="label-caps text-gold-300/90">Aperçu avant application</p>
              <h3 className="mt-1 font-display text-base font-semibold tracking-tight text-slate-50 [overflow-wrap:anywhere]">
                {preview.source}
              </h3>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <Badge tone={previewCount > 0 ? 'mint' : 'neutral'}>
                  {formatNumber(previewCount)} référence{PLURAL(previewCount, '', 's')} valide{PLURAL(previewCount, '', 's')}
                </Badge>
                {preview.skipped > 0 && (
                  <Badge tone="amber">{formatNumber(preview.skipped)} ignorée{PLURAL(preview.skipped, '', 's')}</Badge>
                )}
                {typeof preview.skippedBuy === 'number' && preview.skippedBuy > 0 && (
                  <Badge tone="neutral">{formatNumber(preview.skippedBuy)} annonce{PLURAL(preview.skippedBuy, '', 's')} d’achat ignorée{PLURAL(preview.skippedBuy, '', 's')}</Badge>
                )}
                {typeof preview.skippedUnknown === 'number' && preview.skippedUnknown > 0 && (
                  <Badge tone="neutral">{formatNumber(preview.skippedUnknown)} annonce{PLURAL(preview.skippedUnknown, '', 's')} non reconnue{PLURAL(preview.skippedUnknown, '', 's')}</Badge>
                )}
                {typeof preview.skippedOutOfScope === 'number' && preview.skippedOutOfScope > 0 && (
                  <Badge tone="amber">{formatNumber(preview.skippedOutOfScope)} hors périmètre</Badge>
                )}
              </div>
            </div>
            {preview.allowReplace ? (
              <div className="space-y-2">
                <p className="text-[11px] font-medium text-slate-400">Mode d’application</p>
                <SegmentedControl
                  options={PREVIEW_MODES}
                  value={mode}
                  onChange={setMode}
                  size="sm"
                  ariaLabel="Mode d’application de l’import"
                />
              </div>
            ) : (
              <p className="max-w-[280px] text-[11px] leading-relaxed text-slate-400">
                Mode compléter uniquement : les annonces de vente ne donnent qu’une possession minimale estimée et ne
                peuvent pas remplacer tout votre inventaire.
              </p>
            )}
          </div>

          {preview.errors.length > 0 && (
            <p role="alert" className="rounded-xl border border-coral-400/20 bg-coral-400/[0.05] px-3.5 py-2.5 text-[11px] leading-relaxed text-coral-200">
              {preview.errors.join(' ')}
            </p>
          )}

          {preview.allowReplace && mode === 'replace' ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-coral-400/20 bg-coral-400/[0.05] px-3.5 py-3 text-[11px] leading-relaxed text-coral-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Mode remplacement : les références absentes de cet import seront retirées de l’inventaire local.
                L’équipement possédé, les objectifs et fabrications, le journal et la session Warframe Market ne
                sont pas modifiés.
              </span>
            </div>
          ) : (
            <p className="text-[11px] leading-relaxed text-slate-400">
              Mode complément : pour chaque référence, la plus grande quantité entre votre stock actuel et
              l’import est conservée. Rien n’est supprimé.
            </p>
          )}

          {previewCount === 0 ? (
            <EmptyState
              compact
              icon={<AlertTriangle className="h-5 w-5" aria-hidden="true" />}
              title="Aucune entrée exploitable"
              description="Vérifiez les clés ou les noms par rapport au catalogue, puis relancez l’analyse."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-white/[0.07]">
              <table className="w-full min-w-[420px] text-left text-xs">
                <thead className="border-b border-white/[0.07] bg-white/[0.025] text-[10px] uppercase tracking-[0.1em] text-slate-400">
                  <tr>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Objet</th>
                    <th scope="col" className="px-3.5 py-2.5 text-right font-medium">Actuel</th>
                    <th scope="col" className="px-3.5 py-2.5 text-right font-medium">Final</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {previewRows.map((row) => (
                    <tr key={row.key}>
                      <td className="px-3.5 py-2.5">
                        <p className="font-medium text-slate-100">{row.name}</p>
                        <p className="mt-0.5 truncate font-mono text-[10px] text-slate-400" title={row.key}>
                          {row.key}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono text-slate-400">
                        {formatNumber(row.current)}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono font-semibold text-mint-200">
                        {formatNumber(row.final)}
                        {mode === 'merge' && row.current > 0 && row.quantity < row.current && (
                          <span className="ml-1 text-[10px] font-normal text-slate-400">(inchangé)</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {remainingPreview > 0 && (
                <p className="border-t border-white/[0.06] px-3.5 py-2 text-[11px] text-slate-400">
                  {formatNumber(remainingPreview)} autre{PLURAL(remainingPreview, '', 's')} référence{PLURAL(remainingPreview, '', 's')} dans
                  l’aperçu. Elles seront aussi traitées à l’application (limite de 5 000 entrées).
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="ghost" onClick={() => setPreview(null)}>
              Annuler
            </Button>
            <Button
              variant={preview.allowReplace && mode === 'replace' ? 'danger' : 'primary'}
              icon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
              disabled={previewCount === 0 || busyCatalog}
              onClick={handleApply}
            >
              Appliquer à l’inventaire
            </Button>
          </div>
        </Card>
      )}
    </section>
  );
}
