# Architecture de TennoScope

Ce document décrit le fonctionnement réel du code présent dans le dépôt : flux de données, responsabilités des modules, stockage local, client HTTP double (navigateur / bureau), backend Rust et superposition. Pour les contrats initiaux de l'équipe, voir aussi [CONTRACTS.md](CONTRACTS.md).

## 1. Vue d'ensemble

TennoScope est une application **client uniquement**. Elle n'a ni serveur applicatif, ni base de données, ni télémétrie.

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ Interface (React 19, TypeScript 7, Vite 8, Tailwind 4, TanStack Query)    │
│                                                                          │
│  index.html → src/main.tsx → src/App.tsx (coque, hash routing)            │
│    ├── 10 pages de src/features/*                                        │
│    ├── rail droit <WorldRail /> (≥ 1440 px, sauf Paramètres)              │
│    └── composants partagés (src/components/ui, layout)                    │
│                                                                          │
│  overlay.html → src/overlay/main.tsx → OverlayApp                        │
│    (HUD de la fenêtre native Tauri ou popup navigateur)                   │
└───────────────┬───────────────────────────────────────┬──────────────────┘
                │ apiFetch / apiRequest                 │ invoke()
                │ (src/lib/http.ts)                     │ (src/lib/desktop.ts)
                ▼                                       ▼
   Navigateur / aperçu Vite                  Bureau Tauri (src-tauri/)
   Proxy same-origin :                       Rust :
     /wf-api    → api.warframestat.us          api_fetch (liste blanche + cache TTL)
     /wf-market → api.warframe.market          show/hide/toggle_overlay
     /wf-aleca  → stats.alecaframe.com         set_overlay_click_through
     /wf-gh     → cdn.jsdelivr.net             open_external
     /wf-assets → warframe.market/static/assets (images)
                │                                       │
                └───────────────────┬───────────────────┘
                                    ▼
     WarframeStatus (WFCD) · Warframe Market · API publique AlecaFrame · WFCD/jsDelivr
```

Principes :

- **Une seule porte réseau applicative** : `src/lib/http.ts`. Les composants n'appellent jamais `fetch` directement pour les API.
- **Deux transports interchangeables** sans changer le code métier : proxy Vite en navigateur, commande Tauri `api_fetch` en bureau.
- **Cache à deux niveaux** : TanStack Query dans l'interface (par clé de requête), cache TTL en mémoire dans Rust pour le bureau.
- **Aucune donnée de compte officielle** : l'Arsenal, le stock, les objectifs de forge, les fabrications, la progression estimée et la veille marché sont locaux ; seuls l'inventaire de reliques et, en option, les statistiques de compte proviennent d'API publiques AlecaFrame avec un jeton fourni par l'utilisateur.

## 2. Interface et coque

### Bootstrap

- `src/main.tsx` crée un `QueryClient` (`staleTime` 60 s, `gcTime` 30 min, `retry` 1, pas de refetch au focus) et monte `<App />` dans `#root`.
- `src/overlay/main.tsx` crée son propre `QueryClient` et monte `<OverlayApp />` dans `#overlay-root`, avec `index.css` et `overlay.css`.
- Les polices (Space Grotesk, Inter, JetBrains Mono) sont installées via `@fontsource-variable/*` et importées par `src/index.css` : aucun appel Google Fonts.

### Coque (`src/App.tsx`, `src/components/layout/`)

- **Routage par hash** : `useHashRoute` lit et écoute `window.location.hash`. Routes valides : `#/dashboard`, `#/inventory`, `#/foundry`, `#/progress`, `#/world`, `#/fissures`, `#/market`, `#/arsenal`, `#/relics`, `#/settings`. Toute valeur inconnue retombe sur le pont de commandement.
- **Table de pages** : `PAGE_COMPONENTS: Record<TabId, ComponentType>` importe les dix pages depuis leurs chemins définitifs.
- **Barre latérale** (`Sidebar.tsx`) : fixe à partir de 1024 px (`lg`), largeur 236 px. Groupes « Pilotage », « Progression » (Inventaire, Forge, Progression), « Exploration », « Système ». En dessous de 1024 px, `MobileHeader` ouvre `MobileSidebar` : tiroir avec piège de focus, fermeture par Échap ou clic sur le fond, verrouillage du défilement.
- **Barre supérieure** (`Topbar.tsx`) : titre et description de la section issus de `navigation.ts`, indicateur « Données en direct / Synchronisation… » basé sur `useIsFetching()`, chip plateforme (lien vers Paramètres), bouton de rafraîchissement global (`queryClient.invalidateQueries()`) et bouton Superposition (`toggleOverlay()`).
- **Rail droit** : `<WorldRail />` est rendu dans un `<aside>` sticky à partir de 1440 px (`min-[1440px]:block`), masqué sur Paramètres. Largeur 332 px.
- **Contenu** : largeur maximale 1720 px, marges adaptatives, `ErrorBoundary` par page (clé = onglet) avec bouton de rechargement, transition `animate-rise` entre onglets, focus remis en haut de page et titre du document mis à jour.
- **Accessibilité** : lien d'évitement « Aller au contenu principal », `aria-current="page"` sur la navigation, `aria-live` sur l'état de synchronisation, toast d'erreur si la superposition échoue, respect de `prefers-reduced-motion` dans `index.css`.

### Styles

`src/index.css` définit les jetons Tailwind 4 (`abyss-*`, `gold-*`, `ice-*`, `violet-*`, `mint-*`, `coral-*`), les familles de polices (`font-display`, `font-sans`, `font-mono`) et les classes communes : `.panel`, `.panel-soft`, `.panel-interactive`, `.label-caps`, `.text-gradient-gold`, `.text-gradient-ice`, `.scroll-thin`, `.shimmer`, `.kbd`, `.bg-grid-faint`. Les primitives de `src/components/ui/` (`Button`, `Card`, `Badge`, `Input`, `Select`, `Feedback`, `ImageWithFallback`, `SegmentedControl`, `SectionHeading`, `StatTile`) sont partagées par toutes les pages.

## 3. Modules métier

| Module | Fichiers clés | Responsabilités |
| --- | --- | --- |
| **Monde** | `src/features/worldstate/` | `useWorldstate.ts` (source unique du worldstate), `worldHelpers.ts` (cycles, resets, fissures, voyageurs, missions, Nightwave, traductions), `WorldPage.tsx`, `WorldRail.tsx`, `WorldActivityPanels.tsx`, `WorldParts.tsx`, `cycleVisuals.ts`. |
| **Fissures** | `src/features/fissures/` | `fissureModel.ts` (filtres palier/acier/tempête, recherche, tri, urgence, messages), `FissureCard.tsx`, `FissuresPage.tsx`. |
| **Marché** | `src/features/market/` | `marketApi.ts` (hooks et calculs), `MarketPage.tsx`, `MarketDetail.tsx`, `OrderList.tsx`, `Sparkline.tsx`, `MarketWatchCompact.tsx`. |
| **Arsenal** | `src/features/arsenal/` | `arsenalModel.ts` (hooks, normalisation, filtres, formats), `ArsenalPage.tsx`, `ArsenalCard.tsx`, `ArsenalDetail.tsx`, `ArsenalBits.tsx`. |
| **Inventaire** | `src/features/inventory/InventoryPage.tsx` | Onglets Équipement (depuis `owned`), Ressources & pièces (stock local, ajout/recherche/quantités, compteur `usedIn`) et Reliques (snapshot de session). |
| **Forge** | `src/features/foundry/` | `foundryModel.ts` (recettes WFCD, classification des composants, besoins cumulés, disponibilité, chronomètre, filtres, assainissement), `FoundryPage.tsx`, `FoundryDetail.tsx`, `FoundryBits.tsx`. |
| **Progression** | `src/features/progress/` | `progressModel.ts` (seuils de maîtrise, points par objet, plan du rang suivant, complétion, cibles), `alecaStats.ts` (client Stats publique, normalisation, synthèse des échanges), `AlecaStatsCard.tsx`, `ProgressPage.tsx`. |
| **Reliques** | `src/features/relics/` | `aleca.ts` (import, décodage binaire, démo, snapshot), `alecaToken.ts` (sessionStorage), `relicModel.ts` (catalogue WFCD, valorisation ducats, résumé), `useRelicData.ts`, `RelicsPage.tsx`, `RelicConnectPanel.tsx`, `RelicCard.tsx`, `RelicDetailModal.tsx`, `relics.test.ts`. |
| **Paramètres** | `src/features/settings/` | `SettingsPage.tsx` (profil, à propos), `OverlaySettingsCard.tsx`, `ApiHealthCard.tsx`, `DataCard.tsx` (export/import v2/reset), `SettingsControls.tsx`. |
| **Tableau de bord** | `src/features/dashboard/` | `DashboardPage.tsx`, `dashboardModel.ts` (cycles, priorités, fissures, traductions). |
| **Superposition** | `src/overlay/` | `OverlayApp.tsx`, `overlayModel.ts`, `overlay.css`, `main.tsx`, tests. |

### Forge, inventaire et progression

- **Recettes** : `buildRecipes()` fusionne les Warframes et armes WFCD qui exposent des `components[]` (677 recettes en données live : 125 Warframes et 552 armes ; le codex complet compte 128 Warframes et 644 armes). Chaque composant est classé `blueprint` (nom « Blueprint »), `part` (catégorie `Components`, par exemple les pièces d'armes Prime ou une arme utilisée comme ingrédient) ou `resource`.
- **Besoins** : `requiredForComponents()` multiplie les composants par la quantité, sauf le blueprint (compté une fois, jamais consommé) ; `recipeStatus()` compare une recette au stock ; `aggregateGoalRequirements()` et `summarizeGoals()` cumulent les objectifs et listent les manques triés par quantité manquante.
- **Fabrications** : `startFoundryJobs()` vérifie le stock, déduit les composants hors blueprint et crée un job par unité (10 unités max par lancement, 24 jobs max) avec `startedAt`, `completesAt` et `consumed` (sans blueprint). `claimFoundryJob()` n'accepte qu'un job échu (`now >= completesAt`), ajoute l'objet à `owned` et décrémente l'objectif. `cancelFoundryJob()` restitue uniquement `consumed`. `jobState()` calcule le restant et le pourcentage à partir de l'horloge locale.
- **Catalogue d'inventaire** : `buildInventoryCatalog()` fusionne les composants de toutes les recettes avec `Resources.json` (WFCD, ~257 entrées, ~300 Ko, clé `['foundry', 'resources']`) pour obtenir noms, images, descriptions et compteur `usedIn`.
- **Maîtrise** : `progressModel.ts` applique les seuils `2500 × n²` jusqu'à MR 30 puis `+147 500` par rang légendaire (Légendaire 6 = 3 135 000). Chaque objet maîtrisable vaut `200 × 30 = 6 000` (Warframe) ou `100 × maxLevelCap` (arme : 3 000 par défaut, 4 000 si `maxLevelCap = 40`). `planNextRank()` propose les objets non maîtrisés accessibles au rang courant, triés par points décroissants.
- **Statistiques AlecaFrame** : `alecaStats.ts` appelle `GET /api/stats/public?token=…`, décode texte/base64/JSON, normalise `generalDataPoints`, `trades`, `publicParts` (masque des sections partagées), `usernameWhenPublic` et `lastUpdate`, puis `summarizeTrades()` calcule ventes, achats, volume de platine et objets les plus échangés (platine et crédits exclus des objets). `AlecaStatsCard.tsx` gère le formulaire, le jeton de session et le rendu (compteurs, deltas, courbes SVG, échanges). Le jeton « Stats » est indépendant du jeton « relics » de l'écran Reliques.

### Source unique du worldstate

`useWorldstate()` lit `platform`, `language` et `refreshSeconds` dans `useAppStore` puis exécute une requête TanStack Query :

- clé : `['worldstate', platform, language]` ;
- URL : `https://api.warframestat.us/{platform}/?language={language}` ;
- `ttlSeconds: 45` côté transport, `staleTime: 30_000`, `refetchInterval` calculé par `nextRefreshDelay()` : intervalle `max(15, refreshSeconds) × 1000`, raccourci à l'expiration d'un cycle planétaire (et toutes les 8 s pendant 3 min maximum si l'API renvoie encore un cycle expiré), refetch en arrière-plan et au focus, `placeholderData: keepPreviousData`, `retry: 1`.

Le pont de commandement, la page Monde, le rail et la superposition consomment ce même hook. Quand la plateforme, la langue ou le cache changent, l'interface se met à jour sans recomposer les règles métier.

## 4. État local et persistance

### Zustand + localStorage

`src/store/useAppStore.ts` est persisté sous la clé **`tennoscope:v1`** (`localStorage`, version 1). Champs persistés :

| Champ | Type | Rôle |
| --- | --- | --- |
| `platform` | `'pc' \| 'ps4' \| 'xb1' \| 'swi'` | Plateforme worldstate. |
| `language` | `'fr' \| 'en'` | Langue des données API (l'interface reste en français). |
| `displayName` | `string` (32 car. max) | Pseudo affiché localement. |
| `refreshSeconds` | `number` (15–900) | Intervalle de rafraîchissement ; le worldstate impose un minimum de 15 s. |
| `overlay` | `{ opacity, clickThrough, compact, showCycles, showFissures, showTrader }` | Préférences de superposition ; opacité bornée à 0,5–1. |
| `favorites` | `string[]` | Slugs favoris du marché. |
| `tracked` | `{ slug, name, icon?, addedAt }[]` (24 max) | Veille marché. |
| `mastered`, `owned` | `string[]` | `uniqueName` des objets maîtrisés / possédés dans l'Arsenal. |
| `inventory` | `Record<string, number>` (2000 entrées max, 1–1 000 000) | Stock local : clé = `uniqueName` du composant, de la ressource ou du blueprint, valeur = quantité (les entrées ≤ 0 sont supprimées). |
| `foundryGoals` | `{ id, uniqueName, kind, name, imageName?, quantity, addedAt }[]` (24 max) | Objectifs de fabrication ; quantité bornée 1–99 ; un seul objectif par `uniqueName`. |
| `foundryJobs` | `{ id, uniqueName, kind, name, imageName?, startedAt, completesAt, buildTimeSeconds, consumed[] }[]` (24 max) | Fabrications locales ; `consumed` liste les composants réellement débités (hors blueprint). |

Actions principales : `setPlatform`, `setLanguage`, `setDisplayName`, `setRefreshSeconds`, `setOverlayPreferences`, `toggleFavorite`, `toggleTracked`, `removeTracked`, `toggleMastered`, `toggleOwned`, `setInventoryCount`, `adjustInventory`, `addFoundryGoal`, `removeFoundryGoal`, `setFoundryGoalQuantity`, `startFoundryJobs`, `claimFoundryJob`, `cancelFoundryJob`, `resetProgress`, `resetAll`, `importData`.

- `merge` réapplique les valeurs par défaut de `overlay` et les actions courantes : les actions ne sont jamais persistées ; les nouveaux champs passent par `sanitizeInventory`, `sanitizeFoundryGoals` et `sanitizeFoundryJobs` (les sauvegardes sans ces champs gardent les valeurs par défaut).
- `toggleTracked` ajoute/retire un objet de `tracked` et synchronise `favorites`. `removeTracked` retire des deux.
- `setInventoryCount` et `adjustInventory` bornent chaque quantité et retirent la clé quand elle tombe à zéro. `startFoundryJobs` renvoie `{ ok: false, reason: 'missing' | 'limit' | 'invalid' }` sans modifier l'état en cas de refus.
- `importData` valide et normalise les champs (plateforme et langue autorisées, chaînes bornées, tableaux dédupliqués côté Paramètres, `tracked` limité à 24 entrées, inventaire/objectifs/fabrications assainis par les helpers de `foundryModel.ts`).

### Export / import

`src/features/settings/DataCard.tsx` construit un fichier :

```json
{
  "app": "TennoScope",
  "formatVersion": 2,
  "exportedAt": "2026-12-27T…",
  "data": {
    "platform": "pc", "language": "fr", "displayName": "Tenno", "refreshSeconds": 60,
    "overlay": {}, "favorites": [], "tracked": [], "mastered": [], "owned": [],
    "inventory": { "/Lotus/Types/Items/MiscItems/OrokinCell": 6 },
    "foundryGoals": [], "foundryJobs": []
  }
}
```

À l'import : taille maximale 1 Mo, `app` doit valoir `TennoScope`, `data` doit être un objet, assainissement via `sanitizePortableData`, puis `importData`. **Aucun jeton n'est exporté ni importé.** Après import, `overlay.clickThrough` est appliqué à la fenêtre native si elle existe. Le format v1 (sans `inventory`, `foundryGoals`, `foundryJobs`) reste importable : les champs absents sont ignorés et les valeurs par défaut du store sont conservées.

### sessionStorage et secrets

- `tennoscope.aleca.relicToken` : jeton public AlecaFrame « relics ».
- `tennoscope.aleca.statsToken` : jeton public AlecaFrame « Stats », utilisé par la carte Statistiques AlecaFrame de la page Progression (et testé par la santé API s'il est présent).
- `tennoscope.aleca.relicSnapshot` : inventaire de reliques importé (entrées, date d'import, indicateur démo), pour retrouver l'analyse pendant la session.

Règles : rien de tout cela n'est écrit dans `localStorage` ; l'option « Se souvenir pour cette session » (cochée par défaut) écrit jeton et snapshot en session, la décochant on efface immédiatement. Sans cette option, jeton et inventaire restent en mémoire du composant React. Les erreurs réseau ne relaient jamais l'URL contenant le jeton.

## 5. Client HTTP double (`src/lib/http.ts`)

Types clés :

```ts
interface RawApiResponse {
  status: number;       // statut HTTP relayé tel quel
  body: string;         // texte brut (JSON/texte/XML) OU base64 (binaire)
  contentType: string;
  base64: boolean;
  fromCache: boolean;   // true uniquement via le cache Rust
}
```

- `apiRequest(url, { headers, ttlSeconds })` renvoie la réponse brute.
- `apiFetch<T>(url, …)` décode le corps, lève une `ApiError` lisible si `status >= 400` et parse le JSON (ou renvoie le texte).
- `unwrapV2(payload)` déballe l'enveloppe Warframe Market `{ apiVersion, data, error }`.
- `rawToBytes` / `rawToText` servent aux réponses binaires ou enveloppées (reliques).
- La liste blanche `API_UPSTREAMS` est la même dans l'interface et dans Rust. Un hôte hors liste déclenche une `ApiError` avant tout appel réseau.

### Mode navigateur — proxy Vite

Dans `vite.config.ts`, le plugin `tennoscope-api-proxy` installe le même middleware sur `configureServer` (dev) et `configurePreviewServer` (preview). Règles :

- correspondance sur `/wf-api`, `/wf-market`, `/wf-aleca`, `/wf-gh` (API et données) et `/wf-assets` (images du marché servies same-origin) ;
- réécriture vers l'hôte cible, `GET` uniquement, redirections suivies (`redirect: "follow"`) ;
- en-têtes retransmis limités à une liste blanche : `accept`, `accept-language`, `language`, `platform`, `crossplay`, plus un `User-Agent` lisible `TennoScope/0.1 (compagnon communautaire Warframe)`. Les en-têtes du proxy ou du tunnel entrant (`cf-ray`, `cdn-loop`, `x-forwarded-*`, cookies, hôte, origine, référent) ne sont **jamais** relayés, sinon les API amont (Cloudflare) répondent 403 ;
- réponse renvoyée telle quelle avec `Cache-Control: no-store` (ou `public, max-age=86400` pour `/wf-assets`) et `X-TennoScope-Proxy: 1` ;
- échec réseau → HTTP 502 JSON `{ error: "proxy_unreachable", message }`.

Le proxy n'a pas de cache applicatif : le cache est celui de TanStack Query. En mode web, l'interface lit la réponse via `fetch` same-origin puis la convertit au format `RawApiResponse` (texte ou base64). Les images du marché sont demandées par `<img src="/wf-assets/…">` en navigateur ; en bureau Tauri, `marketAssetUrl()` renvoie l'URL directe `https://warframe.market/static/assets/…` autorisée par la CSP.

### Mode bureau — commande Tauri `api_fetch`

`src/lib/http.ts` détecte Tauri (`__TAURI_INTERNALS__`) et appelle `invoke('api_fetch', { url, headers, ttlSeconds })`. L'implémentation Rust se trouve dans `src-tauri/src/api.rs` :

| Contrôle | Valeur |
| --- | --- |
| Hôtes autorisés | `api.warframestat.us`, `api.warframe.market`, `stats.alecaframe.com`, `cdn.jsdelivr.net` |
| Schéma / port | HTTPS uniquement, port 443 ou implicite ; identifiants intégrés refusés |
| En-têtes acceptés | `accept`, `accept-language`, `language`, `platform`, `crossplay` (les autres sont ignorés) |
| User-Agent | `TennoScope/0.1 (compagnon communautaire Warframe)` |
| Délais | 20 s au total, 8 s pour la connexion |
| Redirections | `Policy::custom` — jusqu'à 3 sauts, uniquement vers HTTPS + hôte autorisé + port 443 ; sinon arrêt et statut 3xx relayé |
| Corps | texte si `text/*`, JSON, XML, JavaScript ou formulaire ; sinon base64 |
| Cache | TTL par défaut 60 s, TTL max 86 400 s ; clé = hachage 64 bits de l'URL + en-têtes triés ; 256 entrées / 64 Mo max / 24 Mo par réponse ; seules les réponses 2xx sont mises en cache ; `fromCache: true` en cas de succès |
| Erreurs réseau | Message générique (timeout, connexion, corps illisible) sans URL ni jeton |

Le statut HTTP (y compris 4xx/5xx) est renvoyé à l'interface, qui décide du message. `ttlSeconds: 0` désactive la lecture et l'écriture du cache (utilisé par les tests de santé).

> **Redirections des plateformes** : WarframeStatus répond `301` vers `/pc/` pour `ps4`, `xb1` et `swi`. Le proxy Vite et le client Rust suivent cette redirection (le client Rust la contrôle à chaque saut : HTTPS, hôte de la liste blanche, port 443). Les données worldstate de ces plateformes sont donc identiques à celles de PC. Voir [API.md](API.md#pièges-connus).

## 6. Backend Rust et configuration Tauri

### Fichiers

- `src-tauri/src/main.rs` : point d'entrée binaire.
- `src-tauri/src/lib.rs` : construction de l'application Tauri, enregistrement du plugin de raccourci global, gestionnaire d'événements et liste des commandes.
- `src-tauri/src/api.rs` : état HTTP (`ApiState` : client `reqwest` + cache `Mutex<HashMap<…>>`), `api_fetch`, tests unitaires de validation d'URL, de filtrage d'en-têtes et de détection des types textuels.
- `src-tauri/src/overlay.rs` : résolution de la fenêtre `overlay`, bascule, affichage, masquage, clic à travers, ouverture de liens externes.
- `src-tauri/tauri.conf.json` : deux fenêtres, CSP, bundle, icônes.
- `src-tauri/capabilities/default.json` : permissions `core:default` et `core:window:allow-start-dragging` pour `main` et `overlay`.

### Commandes exposées

| Commande | Paramètres | Effet |
| --- | --- | --- |
| `api_fetch` | `url`, `headers?`, `ttlSeconds?` | Requête GET via le client Rust, avec liste blanche et cache ; renvoie `RawApiResponse` (camelCase). |
| `show_overlay` | — | Affiche la fenêtre `overlay`, la remet always-on-top. |
| `hide_overlay` | — | Masque la fenêtre `overlay`. Ne réinitialise pas le clic à travers. |
| `toggle_overlay` | — | Affiche ou masque selon la visibilité courante. |
| `set_overlay_click_through` | `enabled: boolean` | `set_ignore_cursor_events(enabled)` sur la fenêtre `overlay` ; l'état persiste quand la fenêtre est masquée. |
| `open_external` | `url` | Ouvre un lien HTTP/HTTPS dans le navigateur système via `open::that_detached`. |

Le raccourci global `Ctrl+Shift+O` est enregistré via `tauri-plugin-global-shortcut`. En cas d'échec d'enregistrement (raccourci déjà pris), l'application continue et écrit un message dans la console. Côté interface, `src/lib/desktop.ts` encapsule les appels `invoke` et propose des équivalents navigateur : popup `/overlay.html` pour afficher la superposition, `window.open` pour les liens externes, et fonctions sans effet pour le clic à travers.

### Fenêtres et CSP

`tauri.conf.json` définit :

- **`main`** : 1440 × 920, minimum 1040 × 700, centrée, redimensionnable, décorations système, fond `#050910`.
- **`overlay`** : 396 × 700, minimum 330 × 380, non maximisable/minimisable, sans décoration, transparente, `alwaysOnTop`, `skipTaskbar`, sans ombre, `focus: false`, cachée au démarrage, charge `overlay.html`.
- **CSP** : scripts limités à `'self'` (hors `devCsp` HMR), styles `'self' 'unsafe-inline'` (Tailwind et styles inline React), polices `'self' data:`, images autorisées depuis `cdn.warframestat.us`, `warframe.market`, `asset:`, `http://asset.localhost`, `data:` et `blob:`, connexions limitées à `'self'`, `ipc:` et `http://ipc.localhost` (les appels API passent par `invoke`, pas par `fetch`).

### Build

- `beforeDevCommand: "npm run dev"`, `devUrl: "http://localhost:3002"`.
- `beforeBuildCommand: "npm run build"`, `frontendDist: "../dist"`.
- Vite construit deux entrées : `index.html` et `overlay.html` (chunks séparés pour la superposition).
- Profil Rust `release` : `opt-level = "s"`, `lto = true`, `codegen-units = 1`, `strip = true`, `panic = "abort"`.

## 7. Superposition

`src/overlay/OverlayApp.tsx` partage le store Zustand et le hook `useWorldstate` avec l'application principale. Elle fonctionne dans deux contextes :

- **Bureau** (`isDesktop()` vrai) : panneau translucide sur fond transparent ; en-tête déplaçable via l'attribut `data-tauri-drag-region` ; commandes natives pour afficher/masquer et activer le clic à travers.
- **Navigateur** : panneau sombre présenté dans une popup `/overlay.html` ; les boutons natifs (clic à travers, fermeture via `hideOverlay`) sont adaptés ou désactivés.

Contenu :

- **En-tête** : emblème, nom, badge d'état (`Direct`, `Connexion`, `Partiel`, `Hors ligne`), plateforme et langue, boutons verrou (clic à travers), actualiser, fermer.
- **Cycles planétaires** : Cetus, Vallis, Cambion, Zariman, Duviri — état traduit, jauge de progression, compte à rebours (les choix Duviri sont affichés en mode non compact).
- **Fissures du Néant** : fissures actives triées par fermeture imminente, limite 4 (3 en mode compact), badges de palier, Tranchant d'Acier, Tempête, chrono et urgence sous 5 minutes.
- **Voyageurs** : Baro Ki'Teer et Varzia, uniquement s'ils sont en visite ou en approche, avec statut et compte à rebours.
- **Pied** : état de synchronisation (`overlaySyncLabel`) et rappel `Ctrl+Maj+O` en bureau.

Préférences appliquées depuis `useAppStore.overlay` : `opacity` (0,5–1) influence les dégradés de fond sans altérer la lisibilité du texte, `compact`, `showCycles`, `showFissures`, `showTrader`, `clickThrough`. Un effet applique `setOverlayClickThrough(clickThrough)` à la fenêtre native à chaque changement (la page overlay est chargée dès le démarrage, même masquée). En cas d'erreur de requête avec des données déjà présentes, la superposition affiche les dernières données connues et un bandeau « Mise à jour impossible ». Sans données, elle affiche un état d'erreur avec bouton Réessayer.

## 8. Tests et vérifications

Tests automatisés présents :

| Fichier | Couverture |
| --- | --- |
| `src/features/relics/relics.test.ts` | Décodage de l'inventaire AlecaFrame (binaire, base64, chaîne JSON, objet, binaire encodé), erreurs, fusion, exemple de démonstration, valorisation/méta. |
| `src/overlay/overlayModel.test.ts` | Cycles, fissures, voyageurs, chronos, libellés de synchronisation. |
| `src/overlay/overlayRender.test.tsx` | Rendu serveur (`react-dom/server`) de la superposition avec données factices. |
| `tests/fissureModel.test.ts` | Filtres, tri, urgence et messages d'annonce des fissures. |
| `tests/dashboardModel.test.ts` | Cycles, priorités, fissures et traductions du tableau de bord. |
| `tests/marketModel.test.ts` | Recherche, catégories, prix et construction des messages `/w` du marché. |
| `tests/foundryModel.test.ts` | Recettes et classification des composants, besoins cumulés, blueprint non consommé, disponibilité, objectifs, chronomètre, filtres, assainissement, catalogue d'inventaire. |
| `tests/forgeStore.test.ts` | Store : stock borné, lancement/récupération/annulation de fabrications, plafond de 24 jobs, objectifs, import assaini, réinitialisation. |
| `tests/progressModel.test.ts` | Seuils de maîtrise (jusqu'à Légendaire 6), points par objet, plan du rang suivant, complétion, statistiques de collection. |
| `tests/alecaStats.test.ts` | Décodage/normalisation des statistiques publiques, masque `publicParts`, synthèse des échanges, erreurs (jeton invalide HTTP 500, 429, réseau), client avec transport simulé. |
| `src-tauri/src/api.rs` (`#[cfg(test)]`) | Validation d'URL, filtrage d'en-têtes, détection des types textuels. Non exécutés faute de liaison croisée. |

Commandes : `npm test` (10 fichiers, 71 tests au 27 décembre 2026), `npm run typecheck`, `npm run build`. L'exécution réelle de Tauri, le rendu natif de la superposition et la compilation d'un installateur Windows ne sont pas réalisables dans l'environnement de développement Linux sans affichage ni chaîne d'outils MSVC ; ils restent à valider sur une machine Windows.

## 9. Limites et points d'attention

- **Pas de routeur de serveur** : le mode web nécessite Vite (`dev` ou `preview`) pour le proxy ; un hébergement statique de `dist/` ne fonctionne pas tel quel.
- **Pas de mise en cache hors ligne** : les données ne sont pas persistées sur disque ; une coupure réseau laisse les données déjà chargées en mémoire (React Query) mais pas après rechargement complet.
- **AlecaFrame** : l'API de reliques dépend d'un service tiers et d'un jeton que l'utilisateur doit créer ; le format binaire est décodé défensivement mais aucun jeton réel n'a pu être validé pendant le développement.
- **Worldstate** : les libellés de missions, factions ou nœuds fournis en anglais par l'API restent parfois en anglais ; les traductions locales couvrent les cas les plus courants.
- **Inventaire, forge et progression locaux** : aucune API publique d'inventaire de compte n'existe ; quantités, objectifs et fabrications sont déclarés par l'utilisateur et ne sont jamais lus dans le jeu. Les sous-recettes des pièces ne sont pas fournies par WFCD ; le rang de maîtrise affiché est une estimation sur le codex (hors Carte stellaire, junctions, intrinsèques et compagnons).
- **Statistiques AlecaFrame** : dépendent d'un jeton public « Stats » créé par l'utilisateur et des sections qu'il accepte de partager ; le décodage et le rendu sont testés sur des charges synthétiques et le jeton invalide, mais aucun jeton réel n'a été validé pendant le développement.
- **Marché** : les prix proviennent des 5 meilleures offres en ligne (vente/achat) et des statistiques clôturées 48 h de l'API v1 ; ils ne représentent pas tous les échanges hors ligne et peuvent varier selon le rang, la plateforme et crossplay.
