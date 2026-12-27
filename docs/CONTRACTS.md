# TennoScope — contrats d'équipe

Ce document est la source de vérité pour les 10 experts qui construisent TennoScope en parallèle.
L'application est **originale** : elle s'inspire des usages d'un compagnon Warframe (AlecaFrame, etc.)
sans copier de code, d'images ou de ressources propriétaires.

## 1. Pile technique

- **Interface** : React 19, TypeScript 7 strict, Vite 8, Tailwind CSS 4, TanStack Query 5, Zustand 5, lucide-react.
- **Bureau** : Tauri 2 + Rust (fenêtre principale + fenêtre `overlay` transparente, toujours au premier plan).
- **Mode navigateur / aperçu** : Vite sert un proxy same-origin (`/wf-api`, `/wf-market`, `/wf-aleca`, `/wf-gh`).
- **Langue de l'interface** : français. Les identifiants de code restent en anglais.
- **Aucune dépendance supplémentaire** : ne pas modifier `package.json`, `tsconfig.json`, `vite.config.ts`, `src/lib/*`, `src/store/*`, `src/components/ui/*` (sauf propriétaire explicitement désigné).
- **Imports** : alias `@/` → `src/`. Icônes : `lucide-react` uniquement. UI de base : `@/components/ui`.

## 2. Fichiers partagés (déjà prêts, ne pas modifier)

| Fichier | Rôle |
| --- | --- |
| `src/lib/types.ts` | Types partagés : `Worldstate`, `MarketItem`, `MarketOrder`, `WarframeItem`, `WeaponItem`, reliques… |
| `src/lib/http.ts` | `apiFetch<T>(url, {headers, ttlSeconds})`, `apiRequest`, `rawToBytes`, `rawToText`, `unwrapV2`, `ApiError`, `API_UPSTREAMS` |
| `src/lib/utils.ts` | `cn`, `formatNumber`, `formatDuration`, `formatClock`, `formatRelative`, `formatDateTime`, `msUntil`, `normalizeText`, `warframeImageUrl`, `marketAssetUrl`, `marketItemName`, `marketItemIcon`, `humanizeSlug`, `copyToClipboard`, `safeErrorMessage` |
| `src/lib/desktop.ts` | `isDesktop`, `showOverlay`, `hideOverlay`, `toggleOverlay`, `setOverlayClickThrough`, `openExternal` |
| `src/hooks/useNow.ts` | Horloge réactive `useNow(intervalMs = 1000)` |
| `src/store/useAppStore.ts` | Zustand persisté : `platform`, `language`, `displayName`, `refreshSeconds`, `overlay`, `favorites`, `tracked`, `mastered`, `owned`, actions et `importData` |
| `src/components/ui/*` | `Button`, `Card`, `Badge`, `Input`, `Select`, `Skeleton`, `LoadingState`, `ErrorState`, `EmptyState`, `ProgressBar`, `ImageWithFallback`, `SegmentedControl`, `SectionHeading`, `StatTile` |
| `src/index.css` | Jetons Tailwind (`abyss-*`, `gold-*`, `ice-*`, `violet-*`, `mint-*`, `coral-*`), polices (`font-display`, `font-sans`, `font-mono`), classes `.panel`, `.panel-soft`, `.panel-interactive`, `.label-caps`, `.text-gradient-gold`, `.text-gradient-ice`, `.scroll-thin`, `.shimmer`, `.kbd`, `.bg-grid-faint` |

### Thème visuel

- Fond nuit profond, panneaux en verre bleu-noir, accents **or** (principal), **cyan glacé** (données live), violet, menthe, corail.
- Titres : `font-display` (Space Grotesk). Corps : `font-sans` (Inter). Chiffres / chronos : `font-mono`.
- Arrondis généreux (`rounded-xl`, `rounded-2xl`), bordures blanches à 7–10 %, ombres profondes.
- Micro-interactions discrètes (transitions 150–250 ms). Pas d'animation lourde.
- Toujours gérer : chargement (squelettes), erreur (message + bouton réessayer), vide (état vide utile).
- Accessibilité : boutons avec `aria-label` si icône seule, `aria-pressed` pour les bascules, focus visible (déjà stylé globalement).
- Responsive : mobile ≥ 360 px, tablette, desktop. La barre latérale et le rail sont gérés par la coque.

## 3. Client HTTP et API

```ts
import { apiFetch, apiRequest, rawToBytes, rawToText, unwrapV2 } from '@/lib/http';

// JSON typé, cache Rust TTL 60 s par défaut
const data = await apiFetch<Worldstate>('https://api.warframestat.us/pc/?language=fr', { ttlSeconds: 45 });

// Réponse binaire ou base64 (AlecaFrame) : le proxy et Rust renvoient { status, body, contentType, base64, fromCache }
const raw = await apiRequest('https://stats.alecaframe.com/api/stats/public/getRelicInventory?publicToken=…', { ttlSeconds: 30 });
```

Hôtes autorisés uniquement :

| Hôte | Préfixe proxy navigateur | Usage |
| --- | --- | --- |
| `https://api.warframestat.us` | `/wf-api` | Worldstate, warframes, armes, actualités |
| `https://api.warframe.market` | `/wf-market` | Marché v2 + statistiques v1 |
| `https://stats.alecaframe.com` | `/wf-aleca` | API publique AlecaFrame (jeton utilisateur) |
| `https://cdn.jsdelivr.net` | `/wf-gh` | Données statiques WFCD (`/gh/WFCD/warframe-items@master/data/json/Relics.json`) |

Images : `warframeImageUrl(imageName)` (CDN WarframeStatus) et `marketAssetUrl(icon/thumb)` (CDN Warframe Market), chargées directement par le navigateur, via `<ImageWithFallback>`.

### Endpoints vérifiés le 26/12/2026

- **Worldstate** : `GET https://api.warframestat.us/{pc|ps4|xb1|swi}/?language=fr` → `Worldstate` (~200 Ko). Contient `earthCycle`, `cetusCycle`, `vallisCycle`, `cambionCycle`, `zarimanCycle`, `duviriCycle`, `fissures` (41 actives), `voidTrader` (Baro), `vaultTrader` (Varzia), `sortie`, `archonHunt`, `arbitration`, `steelPath`, `archimedeas`, `descendia`, `alerts`, `invasions`, `events`, `dailyDeals`, `nightwave`, `news`, `simaris`, `syndicateMissions`.
- **Warframes** : `GET https://api.warframestat.us/warframes/?language=fr&only=uniqueName,name,description,health,shield,armor,power,sprintSpeed,masteryReq,passiveDescription,abilities,imageName,category,type,tradable,isPrime,masterable,releaseDate,introduced,components,aura,polarities` → 128 objets. `abilities[].imageName` existe.
- **Armes** : `GET https://api.warframestat.us/weapons/?language=fr&only=name,uniqueName,type,category,masteryReq,damage,criticalChance,criticalMultiplier,procChance,fireRate,magazineSize,reloadTime,accuracy,trigger,description,imageName,tradable,disposition,isPrime,vaulted,masterable,buildPrice,buildTime,components,polarities,introduced,releaseDate` → 644 objets (~520 Ko). `damage` est un objet avec `total` (parfois `totalDamage`).
- **Warframe Market — catalogue** : `GET https://api.warframe.market/v2/items` avec en-têtes `Language: fr`, `Accept: application/json` → `{ apiVersion, data: MarketItem[], error }` (4 005 objets, ~1,7 Mo). Clé React Query recommandée : `['market','items', language]`, `ttlSeconds: 3600`.
- **Warframe Market — objet** : `GET https://api.warframe.market/v2/item/{slug}` (en-tête `Language: fr`) → `{ data: MarketItem }` avec `setParts`, `ducats`, `tradingTax`, `reqMasteryRank`, `tradable`, `i18n`.
- **Warframe Market — meilleurs ordres** : `GET https://api.warframe.market/v2/orders/item/{slug}/top` (en-têtes `Language: fr`, `Accept: application/json`) → `{ data: { sell: MarketOrder[], buy: MarketOrder[] } }`. Jusqu'à 5 offres de vente (les moins chères) et 5 offres d'achat (les plus élevées) de joueurs en ligne. `MarketOrder.user.ingameName`, `.platinum`, `.quantity`, `.user.status`.
- **Warframe Market — statistiques** : `GET https://api.warframe.market/v1/items/{slug}/statistics` → `{ payload: { statistics_closed: { '48hours': MarketStatPoint[], '90days': […] }, statistics_live: { '48hours': […], '90days': […] } } }`. Chaque point : `datetime`, `volume`, `min_price`, `max_price`, `avg_price`, `median`, `wa_price`, `moving_avg`.
- **Warframe Market — ordres récents** : `GET https://api.warframe.market/v2/orders/recent` → `{ data: MarketOrder[] }` (max 500, 4 h).
- **AlecaFrame — reliques** : `GET https://stats.alecaframe.com/api/stats/public/getRelicInventory?publicToken={token}`. Jeton public créé dans AlecaFrame → Stats → Create Public Link → cocher « relics ». Réponse : texte base64 (parfois enveloppée dans une chaîne JSON) OU binaire. Après décodage : `uint32 LE` nombre d'entrées, puis 9 octets par entrée : `uint8 type` (0 Lith, 1 Meso, 2 Neo, 3 Axi, 4 Requiem), `uint8 refinement` (0 Intact, 1 Exceptional, 2 Flawless, 3 Radiant ; 4→Exceptional, 5→Flawless, 6→Radiant), `char[3]` code ASCII, `uint32 LE` quantité. Jeton invalide → HTTP 500 `application/problem+json` avec `detail: "Invalid token"`.
- **WFCD — reliques** : `GET https://cdn.jsdelivr.net/gh/WFCD/warframe-items@master/data/json/Relics.json` (~9,2 Mo, 3 368 variantes). Chaque entrée a un nom du type `Axi A1 Intact`, `Exceptional`, `Flawless`, `Radiant`, et `rewards: [{ chance, rarity, item: { name, uniqueName, warframeMarket: { id, urlName } } }]`, `vaulted`, `imageName`, `marketInfo.urlName`. Les valeurs en ducats des récompenses viennent du catalogue Market (`slug → ducats`).
- **Santé** : `GET https://api.warframestat.us/heartbeat` → `{ message: "Success", code: 200 }` ; `GET https://api.warframe.market/v2/versions`.
- **Redirection marché** : `https://warframe.market/items/{slug}`. Docs AlecaFrame : `https://docs.alecaframe.com/api.html`.

## 4. Contrat des pages et de la coque

- Navigation par hash : `#/dashboard`, `#/world`, `#/fissures`, `#/market`, `#/arsenal`, `#/relics`, `#/settings`.
- **La coque (`src/App.tsx`)** fournit : barre latérale, barre supérieure (titre de section, contrôles globaux), conteneur principal, rail droit `<WorldRail />` sur grand écran, pied de page, gestion du hash et du menu mobile.
- **Chaque page** est exportée par défaut et rend uniquement le contenu (pas de `<h1>` de page, pas de barre latérale, pas de padding horizontal global). Elle commence généralement par `space-y-6`. La coque s'occupe du titre de section et des marges.
- **Rail droit** : `WorldRail` (export nommé ET défaut) est rendu par la coque. Il est autonome (il appelle `useWorldstate` lui-même).
- **Overlay** : `overlay.html` charge `/src/overlay/main.tsx`. En navigateur, `showOverlay()` ouvre `/overlay.html` dans une popup.

### Contrats de fichiers

| Propriétaire | Fichiers | Exports obligatoires |
| --- | --- | --- |
| Monde & Temps réel | `src/features/worldstate/**` | `useWorldstate.ts` → `useWorldstate(): { data, isLoading, isFetching, error, refetch, lastUpdated, isStale }` ; `WorldPage.tsx` → défaut ; `WorldRail.tsx` → nommé `WorldRail` + défaut |
| Fissures | `src/features/fissures/**` | `FissuresPage.tsx` → défaut |
| Marché | `src/features/market/**` | `MarketPage.tsx` → défaut ; `MarketWatchCompact.tsx` → nommé `MarketWatchCompact({ className?, limit? })` |
| Arsenal | `src/features/arsenal/**` | `ArsenalPage.tsx` → défaut |
| Reliques & AlecaFrame | `src/features/relics/**`, `src/features/settings/**` | `RelicsPage.tsx` → défaut ; `SettingsPage.tsx` → défaut ; jeton relique en `sessionStorage` via module partagé du dossier relics |
| Tableau de bord | `src/features/dashboard/**` | `DashboardPage.tsx` → défaut ; importe `MarketWatchCompact` depuis `@/features/market/MarketWatchCompact` |
| Interface & Coque | `src/App.tsx`, `src/components/layout/**`, `src/index.css`, `src/main.tsx` | `App` défaut |
| Bureau & Superposition | `src-tauri/**`, `src/overlay/**`, `overlay.html`, `src/lib/desktop.ts`, scripts bureau | `overlay.html` + entrée `src/overlay/main.tsx` ; commandes Tauri ci-dessous |
| QA & Intégration | `tests/**`, `scripts/**` | tests et scripts de vérification |
| Docs & Release | `README.md`, `docs/**` (sauf ce fichier), `LICENSE` | documentation |

### Contre-typage Query recommandé

- Worldstate : `['worldstate', platform, language]`, `refetchInterval: refreshSeconds * 1000`, `staleTime: 30_000`, `placeholderData: keepPreviousData`.
- Marché : `['market','items', language]`, `['market','item', slug, language]`, `['market','top', slug]`, `['market','stats', slug]`.
- Arsenal : `['arsenal','warframes', language]`, `['arsenal','weapons', language]`.
- Reliques : `['relics','raw']` (données WFCD), `['relics','inventory', token]` désactivé par défaut, import manuel.

### Stockage local et secrets

- Zustand persiste dans `localStorage` sous `tennoscope:v1` : préférences, favoris, suivi marché, maîtrise/possession. **Ne jamais persister de jeton.**
- Les jetons publics AlecaFrame vivent en `sessionStorage` uniquement (`tennoscope.aleca.relicToken`, `tennoscope.aleca.statsToken`), avec bouton « Se souvenir pour cette session » ou effacement à la fermeture. Ne jamais journaliser un jeton.
- L'import/export local passe par `useAppStore.importData` et exclut tout secret.

## 5. Contrat bureau (Tauri 2 + Rust)

- `api_fetch(url: string, headers?: Record<string,string>, ttlSeconds?: number)` → `RawApiResponse` en camelCase : `{ status, body, contentType, base64, fromCache }`.
  - Hôtes autorisés : `api.warframestat.us`, `api.warframe.market`, `stats.alecaframe.com`, `cdn.jsdelivr.net` (HTTPS uniquement). Tout autre hôte → erreur.
  - Timeout ~20 s, User-Agent `TennoScope/0.1`, cache TTL en mémoire (clé = URL + en-têtes pertinents, plafonné, purge des entrées expirées).
  - Corps : texte brut si le `Content-Type` est JSON/texte/XML, sinon base64. Statut HTTP relayé tel quel (ne pas transformer une 4xx/5xx en erreur Rust, sauf échec réseau).
- Commandes : `show_overlay`, `hide_overlay`, `toggle_overlay`, `set_overlay_click_through(enabled: bool)`, `open_external(url: string)`.
- Fenêtre `overlay` : transparente, sans décoration, alwaysOnTop, skipTaskbar, cachée au démarrage, charge `overlay.html`. Raccourci global `Ctrl+Shift+O` pour basculer la superposition (si le plugin est retenu).
- `tauri.conf.json` : `devUrl` `http://localhost:3002`, `frontendDist` `../dist`, CSP autorisant les images des CDN et l'IPC, `beforeDevCommand: "npm run dev"`, `beforeBuildCommand: "npm run build"`.
- Ne pas lancer `tauri dev` (pas d'affichage graphique dans la VM). Le code doit rester compilable Windows.

## 6. Règles de collaboration

1. Ne modifier que ses fichiers. Ne pas toucher aux fichiers d'un autre expert.
2. Pas de `git commit`, pas d'installation de paquets, pas de suppression de fichiers hors de son périmètre.
3. Vérifier le typage de ses fichiers : `npx tsc --noEmit 2>&1 | grep 'src/features/<dossier>'` (les erreurs des autres modules en cours peuvent apparaître, les ignorer).
4. Données réelles uniquement (pas de données inventées présentées comme vraies). Les exemples de démonstration doivent être étiquetés clairement.
5. Signaler dans le rapport final : fichiers créés, exports, dépendances croisées, limites connues, résultat des vérifications.
