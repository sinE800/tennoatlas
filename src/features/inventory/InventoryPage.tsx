import { useMemo, useState, type CSSProperties } from 'react';
import {
  ArrowUpRight,
  Backpack,
  Boxes,
  CheckCircle2,
  Gem,
  GraduationCap,
  Hammer,
  Lock,
  Minus,
  Plus,
  RefreshCw,
  Search,
  SearchX,
  Trash2,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  ImageWithFallback,
  Input,
  SegmentedControl,
  Skeleton,
  StatTile,
  type SegmentOption,
} from '@/components/ui';
import { cn, formatDateTime, formatNumber, safeErrorMessage, warframeImageUrl } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import {
  WEAPON_CATEGORY_BADGES,
  frameKindLabel,
  normalizeForSearch,
  useWarframes,
  useWeapons,
  weaponTypeLabel,
} from '@/features/arsenal/arsenalModel';
import { loadRelicSnapshot } from '@/features/relics/aleca';
import {
  COMPONENT_KIND_LABELS,
  buildInventoryCatalog,
  buildRecipes,
  searchInventoryCatalog,
  useResourcesCatalog,
  type ComponentKind,
  type InventoryCatalogEntry,
} from '@/features/foundry/foundryModel';
import type { RelicTier } from '@/lib/types';

type InventoryTab = 'equipment' | 'resources' | 'relics';
type EquipKind = 'all' | 'warframe' | 'weapon';
type StockKindFilter = 'all' | ComponentKind;

const EQUIP_GRID: CSSProperties = {
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 340px), 1fr))',
};
const STOCK_GRID: CSSProperties = {
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 390px), 1fr))',
};

const KIND_ORDER: Record<ComponentKind, number> = { blueprint: 0, part: 1, resource: 2 };
const RELIC_TIERS: RelicTier[] = ['Lith', 'Meso', 'Neo', 'Axi', 'Requiem'];
const TIER_TONES: Record<RelicTier, 'ice' | 'gold' | 'violet' | 'coral' | 'mint'> = {
  Lith: 'ice',
  Meso: 'mint',
  Neo: 'gold',
  Axi: 'coral',
  Requiem: 'violet',
};

interface OwnedEntry {
  uniqueName: string;
  name: string;
  imageName?: string;
  kind: 'warframe' | 'weapon';
  subtitle: string;
  isPrime: boolean;
  masterable: boolean;
}

interface StockRow {
  key: string;
  name: string;
  kind: ComponentKind;
  imageName?: string;
  count: number;
  usedIn: number;
}

function goTo(hash: string) {
  window.location.hash = hash;
}

export default function InventoryPage() {
  const language = useAppStore((state) => state.language);
  const owned = useAppStore((state) => state.owned);
  const mastered = useAppStore((state) => state.mastered);
  const inventory = useAppStore((state) => state.inventory);
  const toggleOwned = useAppStore((state) => state.toggleOwned);
  const toggleMastered = useAppStore((state) => state.toggleMastered);
  const setInventoryCount = useAppStore((state) => state.setInventoryCount);

  const framesQuery = useWarframes(language);
  const weaponsQuery = useWeapons(language);
  const resourcesQuery = useResourcesCatalog();

  const ownedSet = useMemo(() => new Set(owned), [owned]);
  const masteredSet = useMemo(() => new Set(mastered), [mastered]);

  const [tab, setTab] = useState<InventoryTab>('equipment');
  const [equipKind, setEquipKind] = useState<EquipKind>('all');
  const [equipQuery, setEquipQuery] = useState('');
  const [stockKind, setStockKind] = useState<StockKindFilter>('all');
  const [stockQuery, setStockQuery] = useState('');
  const [addQuery, setAddQuery] = useState('');
  const [stockNotice, setStockNotice] = useState<string | null>(null);
  const [relicSnapshot] = useState(() => loadRelicSnapshot());

  const frames = framesQuery.data ?? [];
  const weapons = weaponsQuery.data ?? [];
  const equipmentLoading = framesQuery.isPending || weaponsQuery.isPending;
  const equipmentError = (framesQuery.isError && !framesQuery.data) || (weaponsQuery.isError && !weaponsQuery.data);

  const recipes = useMemo(() => buildRecipes(frames, weapons), [frames, weapons]);
  const catalog = useMemo(
    () => buildInventoryCatalog(recipes, resourcesQuery.data ?? []),
    [recipes, resourcesQuery.data],
  );
  const catalogByKey = useMemo(() => new Map(catalog.map((entry) => [entry.uniqueName, entry])), [catalog]);

  const ownedEntries = useMemo<OwnedEntry[]>(() => {
    const list: OwnedEntry[] = [];
    for (const frame of frames) {
      if (!ownedSet.has(frame.uniqueName)) continue;
      list.push({
        uniqueName: frame.uniqueName,
        name: frame.name,
        imageName: frame.imageName,
        kind: 'warframe',
        subtitle: `${frameKindLabel(frame)} · MR ${formatNumber(frame.masteryReq ?? 0)}`,
        isPrime: frame.isPrime === true,
        masterable: frame.masterable !== false,
      });
    }
    for (const weapon of weapons) {
      if (!ownedSet.has(weapon.uniqueName)) continue;
      const category = weapon.category ? (WEAPON_CATEGORY_BADGES[weapon.category] ?? weapon.category) : 'Arme';
      const type = weapon.type ? weaponTypeLabel(weapon.type) : '';
      list.push({
        uniqueName: weapon.uniqueName,
        name: weapon.name,
        imageName: weapon.imageName,
        kind: 'weapon',
        subtitle: `${category}${type && type !== category ? ` · ${type}` : ''} · MR ${formatNumber(weapon.masteryReq ?? 0)}`,
        isPrime: weapon.isPrime === true,
        masterable: weapon.masterable !== false,
      });
    }
    return list.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'warframe' ? -1 : 1;
      return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base', numeric: true });
    });
  }, [frames, weapons, ownedSet]);

  const filteredEquipment = useMemo(() => {
    const tokens = normalizeForSearch(equipQuery).split(/\s+/).filter(Boolean);
    return ownedEntries.filter((entry) => {
      if (equipKind !== 'all' && entry.kind !== equipKind) return false;
      if (tokens.length === 0) return true;
      const haystack = normalizeForSearch(`${entry.name} ${entry.subtitle}`);
      return tokens.every((token) => haystack.includes(token));
    });
  }, [ownedEntries, equipKind, equipQuery]);

  const stockRows = useMemo<StockRow[]>(
    () =>
      Object.entries(inventory)
        .map(([key, count]) => {
          const entry = catalogByKey.get(key);
          const fallbackName = key.split('/').filter(Boolean).pop() ?? key;
          return {
            key,
            name: entry?.name ?? fallbackName,
            kind: entry?.kind ?? 'resource',
            imageName: entry?.imageName,
            count,
            usedIn: entry?.usedIn ?? 0,
          };
        })
        .sort((a, b) => {
          const byKind = KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
          if (byKind !== 0) return byKind;
          return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base', numeric: true });
        }),
    [inventory, catalogByKey],
  );

  const filteredStock = useMemo(() => {
    const tokens = normalizeForSearch(stockQuery).split(/\s+/).filter(Boolean);
    return stockRows.filter((row) => {
      if (stockKind !== 'all' && row.kind !== stockKind) return false;
      if (tokens.length === 0) return true;
      const haystack = normalizeForSearch(`${row.name} ${row.key}`);
      return tokens.every((token) => haystack.includes(token));
    });
  }, [stockRows, stockKind, stockQuery]);

  const addResults = useMemo(() => searchInventoryCatalog(catalog, addQuery, 'all', 12), [catalog, addQuery]);

  const resourceRows = useMemo(() => stockRows.filter((row) => row.kind === 'resource'), [stockRows]);
  const partRows = useMemo(() => stockRows.filter((row) => row.kind !== 'resource'), [stockRows]);
  const resourceUnits = useMemo(() => resourceRows.reduce((sum, row) => sum + row.count, 0), [resourceRows]);
  const partUnits = useMemo(() => partRows.reduce((sum, row) => sum + row.count, 0), [partRows]);

  const relicStats = useMemo(() => {
    if (!relicSnapshot) return null;
    const byTier: Record<RelicTier, number> = { Lith: 0, Meso: 0, Neo: 0, Axi: 0, Requiem: 0 };
    let total = 0;
    let radiant = 0;
    for (const entry of relicSnapshot.entries) {
      total += entry.count;
      byTier[entry.tier] += entry.count;
      if (entry.refinement === 'Radiant') radiant += entry.count;
    }
    return { total, byTier, radiant, references: relicSnapshot.entries.length };
  }, [relicSnapshot]);

  const tabOptions: SegmentOption<InventoryTab>[] = [
    { value: 'equipment', label: 'Équipement', icon: <Backpack className="h-3.5 w-3.5" aria-hidden="true" />, count: ownedEntries.length },
    { value: 'resources', label: 'Ressources & pièces', icon: <Boxes className="h-3.5 w-3.5" aria-hidden="true" />, count: stockRows.length },
    { value: 'relics', label: 'Reliques', icon: <Gem className="h-3.5 w-3.5" aria-hidden="true" />, count: relicStats?.total },
  ];

  const equipOptions: SegmentOption<EquipKind>[] = [
    { value: 'all', label: 'Tout' },
    { value: 'warframe', label: 'Warframes' },
    { value: 'weapon', label: 'Armes' },
  ];

  const stockKindOptions: SegmentOption<StockKindFilter>[] = [
    { value: 'all', label: 'Tout', count: stockRows.length },
    { value: 'resource', label: 'Ressources', count: resourceRows.length },
    { value: 'part', label: 'Composants', count: stockRows.filter((row) => row.kind === 'part').length },
    { value: 'blueprint', label: 'Blueprints', count: stockRows.filter((row) => row.kind === 'blueprint').length },
  ];

  const handleAdd = (entry: InventoryCatalogEntry) => {
    const current = inventory[entry.uniqueName] ?? 0;
    const next = current + 1;
    setInventoryCount(entry.uniqueName, next);
    setAddQuery('');
    setStockNotice(
      entry.kind === 'resource'
        ? `${entry.name} ajouté au stock (${formatNumber(next)}).`
        : `${entry.name} ajouté au stock (${formatNumber(next)}). Il sera consommé lors d’une fabrication.`,
    );
  };

  return (
    <div className="space-y-5">
      <Card className="overflow-hidden p-0">
        <div className="grid lg:grid-cols-[1.08fr_1fr]">
          <div className="relative overflow-hidden p-5 sm:p-6">
            <div aria-hidden="true" className="pointer-events-none absolute -right-14 -top-16 h-56 w-56 rounded-full bg-mint-400/[0.08] blur-3xl" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-20 -left-10 h-48 w-48 rounded-full bg-ice-400/[0.07] blur-3xl" />
            <Backpack aria-hidden="true" className="pointer-events-none absolute -bottom-9 -right-7 h-48 w-48 text-white/[0.035]" />
            <div className="relative">
              <p className="label-caps text-mint-300/90">Inventaire local</p>
              <h2 className="mt-2 font-display text-[26px] font-semibold leading-[1.08] tracking-tight text-slate-50 sm:text-[30px]">
                Tout ce que vous possédez.
                <br />
                <span className="text-gradient-gold">Sans compter sur le jeu.</span>
              </h2>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-400">
                Retrouvez votre équipement possédé, déclarez vos ressources, composants et blueprints, et retrouvez les reliques
                importées. Ces données restent sur cet appareil : Warframe n’expose aucune API publique d’inventaire.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Badge tone="mint" icon={<Lock className="h-3 w-3" aria-hidden="true" />}>
                  Suivi 100 % local
                </Badge>
                <Badge tone="neutral" icon={<Boxes className="h-3 w-3" aria-hidden="true" />}>
                  {equipmentLoading ? 'Chargement du codex…' : `${formatNumber(catalog.length)} éléments au catalogue`}
                </Badge>
              </div>
            </div>
          </div>

          <div className="relative flex flex-col justify-center border-t border-white/[0.07] p-5 sm:p-6 lg:border-l lg:border-t-0">
            <div className="grid grid-cols-2 gap-2.5">
              <StatTile
                label="Équipement"
                value={formatNumber(ownedEntries.length)}
                hint={`${formatNumber(equipmentLoading ? mastered.length : ownedEntries.filter((entry) => masteredSet.has(entry.uniqueName)).length)} maîtrisé(s) dans l’inventaire`}
                icon={<Backpack className="h-4 w-4" aria-hidden="true" />}
                tone="gold"
              />
              <StatTile
                label="Ressources"
                value={formatNumber(resourceRows.length)}
                hint={`${formatNumber(resourceUnits)} unités en stock`}
                icon={<Boxes className="h-4 w-4" aria-hidden="true" />}
                tone="ice"
              />
              <StatTile
                label="Composants & blueprints"
                value={formatNumber(partRows.length)}
                hint={`${formatNumber(partUnits)} unités en stock`}
                icon={<Hammer className="h-4 w-4" aria-hidden="true" />}
                tone="violet"
              />
              <StatTile
                label="Reliques importées"
                value={formatNumber(relicStats?.total ?? 0)}
                hint={relicStats ? (relicSnapshot?.isDemo ? 'Démo · session' : 'Session AlecaFrame') : 'Aucune importée'}
                icon={<Gem className="h-4 w-4" aria-hidden="true" />}
                tone={relicStats ? 'mint' : 'neutral'}
              />
            </div>
            <p className="mt-3.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
              <Lock className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
              Équipement, ressources et composants : déclarés manuellement, enregistrés dans votre navigateur. Reliques : import
              facultatif via un jeton public AlecaFrame, conservé pour la session.
            </p>
          </div>
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl options={tabOptions} value={tab} onChange={setTab} ariaLabel="Section de l’inventaire" />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            icon={<ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => goTo('#/arsenal')}
          >
            Ouvrir l’Arsenal
          </Button>
          <Button
            size="sm"
            variant="outline"
            icon={<Hammer className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => goTo('#/foundry')}
          >
            Aller à la Forge
          </Button>
        </div>
      </div>

      {tab === 'equipment' && (
        <section aria-labelledby="inventory-equipment-heading" className="space-y-4">
          <h2 id="inventory-equipment-heading" className="sr-only">
            Équipement possédé
          </h2>
          <Card className="space-y-4 p-4 sm:p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                <Input
                  type="search"
                  value={equipQuery}
                  onChange={(event) => setEquipQuery(event.target.value)}
                  placeholder="Rechercher un Warframe ou une arme possédée…"
                  aria-label="Rechercher dans l’équipement possédé"
                  className="h-10 pl-10 pr-10 [&::-webkit-search-cancel-button]:hidden"
                  autoComplete="off"
                  spellCheck={false}
                />
                {equipQuery.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setEquipQuery('')}
                    aria-label="Effacer la recherche"
                    className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-white/[0.06] hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
              <SegmentedControl options={equipOptions} value={equipKind} onChange={setEquipKind} size="sm" ariaLabel="Filtrer l’équipement possédé" />
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500">
              Cochez « Possédé » dans l’Arsenal pour ajouter un objet ici. La maîtrise se valide directement sur chaque carte.
            </p>
          </Card>

          {equipmentLoading ? (
            <div className="grid gap-3" style={EQUIP_GRID} role="status" aria-label="Chargement de l’équipement possédé">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="panel flex items-center gap-3 p-3.5">
                  <Skeleton className="h-[76px] w-16 shrink-0 rounded-xl" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-24 rounded-full" />
                    <Skeleton className="h-5 w-2/3" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : equipmentError ? (
            <ErrorState
              title="Codex indisponible"
              message={safeErrorMessage(framesQuery.error ?? weaponsQuery.error)}
              onRetry={() => {
                if (framesQuery.isError) void framesQuery.refetch();
                if (weaponsQuery.isError) void weaponsQuery.refetch();
              }}
            />
          ) : ownedEntries.length === 0 ? (
            <EmptyState
              icon={<Backpack className="h-5 w-5" aria-hidden="true" />}
              title="Aucun équipement possédé pour le moment"
              description="Ouvrez l’Arsenal, parcourez les 772 fiches et cochez « Possédé » sur les Warframes et armes de votre compte. Ils apparaîtront ici automatiquement."
              action={
                <Button size="sm" variant="secondary" icon={<ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />} onClick={() => goTo('#/arsenal')}>
                  Parcourir l’Arsenal
                </Button>
              }
            />
          ) : filteredEquipment.length === 0 ? (
            <EmptyState
              icon={<SearchX className="h-5 w-5" aria-hidden="true" />}
              title="Aucun objet ne correspond"
              description="Essayez un autre terme ou changez le filtre Warframes / Armes."
            />
          ) : (
            <>
              <p className="px-0.5 text-xs text-slate-400" aria-live="polite">
                <span className="font-semibold text-slate-200">{formatNumber(filteredEquipment.length)}</span>{' '}
                {filteredEquipment.length > 1 ? 'objets possédés' : 'objet possédé'}
              </p>
              <div className="grid gap-3" style={EQUIP_GRID}>
                {filteredEquipment.map((entry) => {
                  const isMastered = masteredSet.has(entry.uniqueName);
                  return (
                    <Card key={entry.uniqueName} padded={false} className="flex items-center gap-3 p-3.5">
                      <div className="flex h-[84px] w-[68px] shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.025]">
                        <ImageWithFallback
                          src={warframeImageUrl(entry.imageName)}
                          alt=""
                          className="h-full w-full object-contain p-1.5"
                          fallback={<span className="font-display text-lg font-semibold text-slate-500">{entry.name.slice(0, 1)}</span>}
                          fallbackClassName="flex h-full w-full items-center justify-center"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge tone={entry.kind === 'warframe' ? 'ice' : 'gold'}>{entry.kind === 'warframe' ? 'Warframe' : 'Arme'}</Badge>
                          {entry.isPrime && <Badge tone="gold">Prime</Badge>}
                          {isMastered && (
                            <Badge tone="violet" icon={<GraduationCap className="h-3 w-3" aria-hidden="true" />}>
                              Maîtrisé
                            </Badge>
                          )}
                        </div>
                        <p className="mt-1.5 truncate font-display text-[15px] font-semibold leading-tight text-slate-50" title={entry.name}>
                          {entry.name}
                        </p>
                        <p className="mt-1 truncate text-[11px] text-slate-500">{entry.subtitle}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <Button
                            size="sm"
                            variant={isMastered ? 'ice' : 'secondary'}
                            disabled={!entry.masterable}
                            aria-pressed={isMastered}
                            icon={<GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />}
                            onClick={() => toggleMastered(entry.uniqueName)}
                            title={entry.masterable ? undefined : 'Objet non maîtrisable'}
                          >
                            {isMastered ? 'Maîtrisé' : 'Marquer maîtrisé'}
                          </Button>
                          <Button
                            size="iconSm"
                            variant="ghost"
                            onClick={() => toggleOwned(entry.uniqueName)}
                            aria-label={`Retirer ${entry.name} de l’inventaire possédé`}
                            title="Retirer de l’inventaire (l’objet reste dans l’Arsenal)"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}

      {tab === 'resources' && (
        <section aria-labelledby="inventory-resources-heading" className="space-y-4">
          <h2 id="inventory-resources-heading" className="sr-only">
            Ressources, composants et blueprints
          </h2>

          <Card className="space-y-3 p-4 sm:p-5">
            <div>
              <h3 className="font-display text-base font-semibold tracking-tight text-slate-50">Ajouter au stock</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Recherchez une ressource, un composant ou un blueprint puis ajoutez-le. Ajustez ensuite la quantité dans la liste
                ci-dessous.
              </p>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
              <Input
                type="search"
                value={addQuery}
                onChange={(event) => setAddQuery(event.target.value)}
                placeholder="Ex. Orokin Cell, Salvage, Forma, Neuroptics…"
                aria-label="Rechercher un élément à ajouter au stock"
                className="h-10 pl-10 pr-10 [&::-webkit-search-cancel-button]:hidden"
                autoComplete="off"
                spellCheck={false}
              />
              {addQuery.length > 0 && (
                <button
                  type="button"
                  onClick={() => setAddQuery('')}
                  aria-label="Effacer la recherche"
                  className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-white/[0.06] hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {addQuery.trim().length > 0 && (
              <div className="space-y-1.5" role="list" aria-label="Résultats de la recherche">
                {addResults.length === 0 ? (
                  <p className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3 text-xs text-slate-500">
                    Aucun élément trouvé. Vérifiez l’orthographe ou essayez le nom anglais (les recettes WFCD utilisent les noms
                    anglais pour les ressources).
                  </p>
                ) : (
                  addResults.map((entry) => (
                    <div
                      key={entry.uniqueName}
                      role="listitem"
                      className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/[0.06] bg-white/[0.03]">
                        <ImageWithFallback
                          src={warframeImageUrl(entry.imageName)}
                          alt=""
                          className="h-full w-full object-contain p-1"
                          fallback={<Boxes className="h-4 w-4 text-slate-500" aria-hidden="true" />}
                          fallbackClassName="flex h-full w-full items-center justify-center"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-xs font-medium text-slate-100">{entry.name}</p>
                          <Badge tone={entry.kind === 'resource' ? 'ice' : entry.kind === 'part' ? 'violet' : 'gold'}>
                            {COMPONENT_KIND_LABELS[entry.kind]}
                          </Badge>
                        </div>
                        <p className="mt-0.5 text-[10px] text-slate-500">
                          {entry.usedIn > 0 ? `Utilisé dans ${formatNumber(entry.usedIn)} recette${entry.usedIn > 1 ? 's' : ''}` : 'Ressource WFCD'}
                          {inventory[entry.uniqueName] ? ` · stock actuel ${formatNumber(inventory[entry.uniqueName])}` : ''}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={() => handleAdd(entry)}
                      >
                        Ajouter
                      </Button>
                    </div>
                  ))
                )}
              </div>
            )}
            {stockNotice && (
              <p role="status" className="flex items-center gap-2 text-[11px] text-mint-200">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {stockNotice}
              </p>
            )}
            <p className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-500">
              <Lock className="mt-px h-3.5 w-3.5 shrink-0 text-mint-400/80" aria-hidden="true" />
              Stock déclaré manuellement et conservé sur cet appareil. La Forge compare ce stock à ses recettes pour afficher ce
              qu’il vous manque.
            </p>
          </Card>

          <Card className="space-y-4 p-4 sm:p-5">
            <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
              <div className="min-w-0">
                <h3 className="font-display text-base font-semibold tracking-tight text-slate-50">Mon stock</h3>
                <p className="mt-1 text-xs text-slate-400">
                  {formatNumber(stockRows.length)} référence{stockRows.length > 1 ? 's' : ''} ·{' '}
                  {formatNumber(resourceUnits + partUnits)} unités
                </p>
              </div>
              <div className="flex flex-col gap-2.5 lg:flex-row lg:flex-wrap lg:items-center">
                <SegmentedControl options={stockKindOptions} value={stockKind} onChange={setStockKind} size="sm" ariaLabel="Filtrer le stock par type" />
                <div className="relative min-w-0 lg:w-[220px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                  <Input
                    type="search"
                    value={stockQuery}
                    onChange={(event) => setStockQuery(event.target.value)}
                    placeholder="Filtrer le stock…"
                    aria-label="Filtrer le stock"
                    className="h-9 pl-9 text-xs [&::-webkit-search-cancel-button]:hidden"
                    autoComplete="off"
                    spellCheck={false}
                  />
                </div>
              </div>
            </div>

            {stockRows.length === 0 ? (
              <EmptyState
                icon={<Boxes className="h-5 w-5" aria-hidden="true" />}
                title="Votre stock est vide"
                description="Ajoutez vos ressources et composants avec la recherche ci-dessus. Vous pouvez aussi les saisir directement depuis une fiche de fabrication, dans la Forge."
                action={
                  <Button size="sm" variant="secondary" icon={<Hammer className="h-3.5 w-3.5" aria-hidden="true" />} onClick={() => goTo('#/foundry')}>
                    Ouvrir la Forge
                  </Button>
                }
                compact
              />
            ) : filteredStock.length === 0 ? (
              <EmptyState
                icon={<SearchX className="h-5 w-5" aria-hidden="true" />}
                title="Aucun élément ne correspond"
                description="Changez le filtre de type ou le texte recherché."
                compact
              />
            ) : (
              <ul className="grid gap-2.5" style={STOCK_GRID}>
                {filteredStock.map((row) => (
                  <li key={row.key} className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.025] p-2.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/[0.06] bg-white/[0.03]">
                      <ImageWithFallback
                        src={warframeImageUrl(row.imageName)}
                        alt=""
                        className="h-full w-full object-contain p-1"
                        fallback={<Boxes className="h-4 w-4 text-slate-500" aria-hidden="true" />}
                        fallbackClassName="flex h-full w-full items-center justify-center"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-slate-100" title={row.name}>
                        {row.name}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <Badge tone={row.kind === 'resource' ? 'ice' : row.kind === 'part' ? 'violet' : 'gold'}>
                          {COMPONENT_KIND_LABELS[row.kind]}
                        </Badge>
                        {row.usedIn > 0 && <span className="text-[10px] text-slate-500">{formatNumber(row.usedIn)} recette{row.usedIn > 1 ? 's' : ''}</span>}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Diminuer le stock de ${row.name}`}
                        onClick={() => setInventoryCount(row.key, Math.max(0, row.count - 1))}
                        disabled={row.count <= 0}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-slate-300 transition hover:bg-white/[0.08] hover:text-white disabled:pointer-events-none disabled:opacity-35"
                      >
                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <input
                        type="number"
                        min={0}
                        max={1_000_000}
                        inputMode="numeric"
                        value={row.count}
                        onChange={(event) =>
                          setInventoryCount(row.key, event.target.value === '' ? 0 : Math.max(0, Math.floor(Number(event.target.value))))
                        }
                        aria-label={`Quantité en stock de ${row.name}`}
                        className="h-7 w-[72px] rounded-lg border border-white/10 bg-white/[0.04] px-1 text-center font-mono text-[11px] text-slate-100 outline-none focus:border-ice-400/50"
                      />
                      <button
                        type="button"
                        aria-label={`Augmenter le stock de ${row.name}`}
                        onClick={() => setInventoryCount(row.key, Math.min(1_000_000, row.count + 1))}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-slate-300 transition hover:bg-white/[0.08] hover:text-white"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Retirer ${row.name} du stock`}
                        onClick={() => setInventoryCount(row.key, 0)}
                        title="Retirer du stock"
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition hover:bg-coral-400/10 hover:text-coral-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {(resourcesQuery.isFetching || equipmentLoading) && (
            <p className="flex items-center gap-1.5 px-0.5 text-[11px] text-slate-500">
              <RefreshCw className="h-3 w-3 animate-spin" aria-hidden="true" />
              Chargement du catalogue de ressources…
            </p>
          )}
        </section>
      )}

      {tab === 'relics' && (
        <section aria-labelledby="inventory-relics-heading" className="space-y-4">
          <h2 id="inventory-relics-heading" className="sr-only">
            Reliques importées
          </h2>
          {!relicSnapshot || !relicStats ? (
            <EmptyState
              icon={<Gem className="h-5 w-5" aria-hidden="true" />}
              title="Aucune relique importée"
              description="Importez votre inventaire de reliques depuis la page Reliques avec un jeton public AlecaFrame (accès « relics »). Les reliques restent en session et ne sont jamais écrites dans le stockage permanent."
              action={
                <Button size="sm" variant="secondary" icon={<Gem className="h-3.5 w-3.5" aria-hidden="true" />} onClick={() => goTo('#/relics')}>
                  Importer mes reliques
                </Button>
              }
            />
          ) : (
            <Card className="space-y-4 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {relicSnapshot.isDemo ? (
                      <Badge tone="amber">Démo · données fictives</Badge>
                    ) : (
                      <Badge tone="mint" icon={<CheckCircle2 className="h-3 w-3" aria-hidden="true" />}>
                        Import AlecaFrame
                      </Badge>
                    )}
                    <Badge tone="neutral">Session uniquement</Badge>
                  </div>
                  <p className="mt-2 font-display text-2xl font-semibold leading-none tracking-tight text-slate-50">
                    {formatNumber(relicStats.total)}{' '}
                    <span className="text-sm font-medium text-slate-400">relique{relicStats.total > 1 ? 's' : ''}</span>
                  </p>
                  <p className="mt-1.5 text-xs text-slate-400">
                    {formatNumber(relicStats.references)} référence{relicStats.references > 1 ? 's' : ''} ·{' '}
                    {formatNumber(relicStats.radiant)} radieuse{relicStats.radiant > 1 ? 's' : ''} · import{' '}
                    {formatDateTime(new Date(relicSnapshot.importedAt).toISOString())}
                  </p>
                </div>
                <Button size="sm" variant="secondary" icon={<ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />} onClick={() => goTo('#/relics')}>
                  Analyser dans Reliques
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                {RELIC_TIERS.map((tier) => (
                  <div key={tier} className="panel-soft rounded-xl p-3">
                    <Badge tone={TIER_TONES[tier]}>{tier}</Badge>
                    <p className="mt-2 font-display text-lg font-semibold leading-none text-slate-50">
                      {formatNumber(relicStats.byTier[tier])}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-500">reliques</p>
                  </div>
                ))}
              </div>
              <p className={cn('text-[11px] leading-relaxed text-slate-500')}>
                La valeur en ducats, les chances de butin et le détail par raffinement sont calculés dans la page{' '}
                <button type="button" onClick={() => goTo('#/relics')} className="font-medium text-gold-300 underline decoration-gold-400/30 underline-offset-2 hover:text-gold-200">
                  Reliques
                </button>
                . L’inventaire de reliques est conservé en session et disparaît à la fermeture de l’application.
              </p>
            </Card>
          )}
        </section>
      )}
    </div>
  );
}
