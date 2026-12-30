# Architecture de TennoAtlas

Ce document décrit le fonctionnement réel du code présent dans le dépôt : flux de données, responsabilités des modules, stockage local, client HTTP double (navigateur / bureau), backend Rust et superposition.

## 1. Vue d'ensemble

TennoAtlas est une application **client uniquement**. Elle n'a ni serveur applicatif, ni base de données, ni télémétrie.

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ Interface (React 19, TypeScript 7, Vite 8, Tailwind 4, TanStack Query)    │
│                                                                          │
│  index.html → src/main.tsx → src/App.tsx (coque, hash routing)            │
│    ├── 9 pages de src/features/*                                         │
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
     /wf-gh     → cdn.jsdelivr.net             set_overlay_click_through
     /wf-assets → warframe.market/static/assets (images)
                                               open_external
                                               minimize_main / quit_app (fermeture)
                │                                       │
                └───────────────────┬───────────────────┘
                                    ▼
              WarframeStatus (WFCD) · Warframe Market · WFCD/jsDelivr
```

Principes :

- **Une seule porte réseau applicative** : `src/lib/http.ts`. Les composants n'appellent jamais `fetch` directement pour les API.
- **Deux transports interchangeables** sans changer le code métier : proxy Vite en navigateur, commande Tauri `api_fetch` en bureau.
- **Cache à deux niveaux** : TanStack Query dans l'interface (par clé de requête), cache TTL en mémoire dans Rust pour le bureau.
- **Aucune donnée de compte officielle** : l'Arsenal, le stock, les objectifs de forge, les fabrications, la progression estimée et la veille marché sont locaux et déclarés par l'utilisateur.

## 2. Interface et coque

### Bootstrap

- `src/main.tsx` crée un `QueryClient` (`staleTime` 60 s, `gcTime` 30 min, `retry` 1, pas de refetch au focus, `networkMode: 'always'` pour afficher l'état d'erreur hors ligne au lieu d'un squelette infini) et monte `<App />` dans `#root`.
- `src/overlay/main.tsx` crée son propre `QueryClient` et monte `<OverlayApp />` dans `#overlay-root`, avec `index.css` et `overlay.css`.
- Les polices (Space Grotesk, Inter, JetBrains Mono) sont installées via `@fontsource-variable/*` et importées par `src/index.css` : aucun appel Google Fonts.

### Coque (`src/App.tsx`, `src/components/layout/`)

- **Routage par hash** : `useHashRoute` lit et écoute `window.location.hash`. Routes valides : `#/dashboard`, `#/inventory`, `#/foundry`, `#/progress`, `#/world`, `#/fissures`, `#/market`, `#/arsenal`, `#/settings`. Toute valeur inconnue retombe sur le pont de commandement.
- **Table de pages** : `PAGE_COMPONENTS: Record<TabId, ComponentType>` importe les neuf pages depuis leurs chemins définitifs.
- **Barre latérale** (`Sidebar.tsx`) : fixe à partir de 1024 px (`lg`), largeur 236 px. Groupes « Pilotage », « Progression » (Inventaire, Forge, Progression), « Exploration », « Système ». En dessous de 1024 px, `MobileHeader` ouvre `MobileSidebar` : tiroir avec piège de focus, fermeture par Échap ou clic sur le fond, verrouillage du défilement.
- **Barre supérieure** (`Topbar.tsx`) : titre et description de la section issus de `navigation.ts`, indicateur « Données en direct / Synchronisation… » basé sur `useIsFetching()`, chip plateforme (lien vers Paramètres), bouton de rafraîchissement global (`queryClient.invalidateQueries()`) et bouton Superposition (`toggleOverlay()`).
- **Rail droit** : `<WorldRail />` est rendu dans un `<aside>` sticky à partir de 1440 px (`min-[1440px]:block`), masqué sur Paramètres. Largeur 332 px.
- **Contenu** : largeur maximale 1720 px, marges adaptatives, `ErrorBoundary` par page (clé = onglet) avec bouton de rechargement, transition `animate-rise` entre onglets, focus remis en haut de page et titre du document mis à jour.
- **Accessibilité** : lien d'évitement « Aller au contenu principal », `aria-current="page"` sur la navigation, `aria-live` sur l'état de synchronisation, toast d'erreur si la superposition échoue, respect de `prefers-reduced-motion` dans `index.css`.
- **Fermeture (bureau)** : `listenForCloseRequest()` intercepte `onCloseRequested` sur la fenêtre principale et ouvre `CloseDialog` (« Réduire » ou « Quitter pour de bon »). « Réduire » appelle la commande Rust `minimize_main` ; « Quitter pour de bon » appelle `quit_app` (`app.exit(0)`), ce qui arrête aussi la superposition.

### Styles

`src/index.css` définit les jetons Tailwind 4 (`abyss-*`, `gold-*`, `ice-*`, `violet-*`, `mint-*`, `coral-*`), les familles de polices (`font-display`, `font-sans`, `font-mono`) et les classes communes : `.panel`, `.panel-soft`, `.panel-interactive`, `.label-caps`, `.text-gradient-gold`, `.text-gradient-ice`, `.scroll-thin`, `.shimmer`, `.kbd`, `.bg-grid-faint`. Les primitives de `src/components/ui/` (`Button`, `Card`, `Badge`, `Input`, `Select`, `Feedback`, `ImageWithFallback`, `SegmentedControl`, `SectionHeading`, `StatTile`) sont partagées par toutes les pages.

## 3. Modules métier

| Module | Fichiers clés | Responsabilités |
| --- | --- | --- |
| **Monde** | `src/features/worldstate/` | `useWorldstate.ts` (source unique du worldstate), `worldHelpers.ts` (cycles, resets, fissures, voyageurs, missions, Nightwave, traductions), `WorldPage.tsx`, `WorldRail.tsx`, `WorldActivityPanels.tsx`, `WorldParts.tsx`, `cycleVisuals.ts`. |
| **Fissures** | `src/features/fissures/` | `fissureModel.ts` (filtres palier/acier/tempête, recherche, tri, urgence, messages), `FissureCard.tsx`, `FissuresPage.tsx`. |
| **Marché** | `src/features/market/` | `marketApi.ts` (hooks et calculs), `MarketPage.tsx`, `MarketDetail.tsx`, `OrderList.tsx`, `Sparkline.tsx`, `MarketWatchCompact.tsx`, `MarketAccountCard.tsx`, `OrderTicket.tsx`, `TradeInsights.tsx`, `marketAuth.ts`, `trading/` (`traderModel.ts`, `ducatModel.ts`, `plannerModel.ts`, `autoTraderModel.ts`, `autoTraderRunner.ts`, `AutoTrader.tsx`, `Ducanator.tsx`, `DucatDeals.tsx`, `PriceAlerts.tsx`, `PlatinumPlanner.tsx`, `RankupCalculator.tsx`, `BaroPlanner.tsx`, `MarketPulse.tsx`, `OpportunityScanner.tsx`, `ProfitCalculator.tsx`, `TradeJournal.tsx`, `TradingCoach.tsx`), `PriceAlertButton.tsx`. |
| **Arsenal** | `src/features/arsenal/` | `arsenalModel.ts` (hooks, normalisation, filtres, formats), `ArsenalPage.tsx`, `ArsenalCard.tsx`, `ArsenalDetail.tsx`, `ArsenalBits.tsx`. |
| **Inventaire** | `src/features/inventory/` | `InventoryPage.tsx` (6 onglets, synthèse, filtrage des clés gérées hors ressources), `inventoryModel.ts` (reliques, planificateur, Prime, mods/arcanes, devises, synthèse), `inventoryImport.ts` (JSON/CSV, export, annonces de vente Warframe Market), `primeSetParts.ts` (166 ensembles → pièces), `RelicsTab.tsx`, `PrimeTab.tsx`, `ModsArcanesTab.tsx`, `CurrencyCard.tsx`, `ImportTab.tsx`. |
| **Forge** | `src/features/foundry/` | `foundryModel.ts` (recettes WFCD, classification des composants, besoins cumulés, disponibilité, chronomètre, filtres, assainissement), `FoundryPage.tsx`, `FoundryDetail.tsx`, `FoundryBits.tsx`. |
| **Progression** | `src/features/progress/` | `progressModel.ts` (seuils de maîtrise, points par objet, plan du rang suivant, complétion, cibles), `ProgressPage.tsx`. |
| **Paramètres** | `src/features/settings/` | `SettingsPage.tsx` (profil, à propos), `OverlaySettingsCard.tsx`, `ApiHealthCard.tsx`, `DataCard.tsx` (export/import v2/reset), `SettingsControls.tsx`. |
| **Tableau de bord** | `src/features/dashboard/` | `DashboardPage.tsx`, `dashboardModel.ts` (cycles, priorités, fissures, traductions). |
| **Superposition** | `src/overlay/` | `OverlayApp.tsx`, `overlayModel.ts`, `overlay.css`, `main.tsx`, tests. |

### Gestionnaire d'annonces (marché)

- **Règles** : Warframe Market limite l'API à 3 requêtes par seconde, exige un `User-Agent` identifiable (imposé par les proxys Vite et Rust) et classe l'automatisation de trading comme une zone grise révocable. Le gestionnaire n'effectue donc **aucune écriture automatique ni périodique**.
- **`autoTraderModel.ts`** : `buildAutoOffer()` calcule, pour un objet au rang max, les prix concurrents en excluant les propres ordres (identifiant et pseudo), la cible d'achat (meilleur acheteur + 1 p) et la cible de vente (min du vendeur le plus bas − 1 p et de la médiane 48 h, bornée 1–900 000 p). `rankAutoOffers()` / `collectAutoActions()` limitent le plan à 3 annonces visibles par objet, bloquent les annonces masquées, ne touchent jamais un autre rang et produisent les actions `create` / `update` / `unchanged` / `blocked` ; les créations portent `rank` (objet classé) et `perTrade: 1` (objet vendu par lots), les modifications seulement `{ platinum }`. `summarizeAutoActions()` produit le récapitulatif et les libellés.
- **`autoTraderRunner.ts`** : `runAutoPlan()` exécute les actions une par une, avec `AUTO_WRITE_DELAY_MS = 700` entre deux écritures (1,43 req/s), sans parallélisme ni relance. Un `AbortSignal` arrête le lot ; toute erreur 401, 429 ou 509 l'interrompt immédiatement et les actions restantes sont marquées non traitées. Une erreur isolée est enregistrée puis le lot continue.
- **`AutoTrader.tsx`** : pool de 8 objets au maximum (vedettes, veille, ensembles Prime populaires, repli alphabétique) partageant les clés `marketKeys.top` et `marketKeys.stats` avec le scanner. L'activation initiale est échelonnée d'une requête toutes les 500 ms ; **Actualiser** et **Auto (lecture seule)** (toutes les 120 s, onglet visible) relisent d'abord `GET /v2/orders/my` puis les 8 objets un par un toutes les 600 ms. Le bouton **Mettre à jour N annonces** ouvre une confirmation explicite ; rien n'est envoyé avant **Confirmer l'envoi**. L'interface montre la progression, permet d'arrêter, affiche le bilan et invalide les annonces du compte à la fin.

### Forge, inventaire et progression

- **Recettes** : `buildRecipes()` fusionne les Warframes et armes WFCD qui exposent des `components[]` (677 recettes en données live : 125 Warframes et 552 armes ; le codex complet compte 128 Warframes et 644 armes). Chaque composant est classé `blueprint` (nom « Blueprint »), `part` (catégorie `Components`, par exemple les pièces d'armes Prime ou une arme utilisée comme ingrédient) ou `resource`.
- **Besoins** : `requiredForComponents()` multiplie tous les composants par la quantité, blueprint compris (un blueprint par exemplaire fabriqué) ; `recipeStatus()` compare une recette au stock ; `aggregateGoalRequirements()` et `summarizeGoals()` cumulent les objectifs et listent les manques triés par quantité manquante.
- **Fabrications** : `startFoundryJobs()` vérifie le stock, déduit tous les composants (blueprint compris) et crée un job par unité (10 unités max par lancement, 24 jobs max) avec `startedAt`, `completesAt` et `consumed`. `claimFoundryJob()` n'accepte qu'un job échu (`now >= completesAt`), ajoute l'objet à `owned` et décrémente l'objectif. `cancelFoundryJob()` restitue tout `consumed`, blueprint compris. `jobState()` calcule le restant et le pourcentage à partir de l'horloge locale.
- **Catalogue d'inventaire** : `buildInventoryCatalog()` fusionne les composants de toutes les recettes avec `Resources.json` (WFCD, ~257 entrées, ~300 Ko, clé `['foundry', 'resources']`) pour obtenir noms, images, descriptions et compteur `usedIn`.
- **Maîtrise** : `progressModel.ts` applique les seuils `2500 × n²` jusqu'à MR 30 puis `+147 500` par rang légendaire (Légendaire 6 = 3 135 000). Chaque objet maîtrisable vaut `200 × 30 = 6 000` (Warframe) ou `100 × maxLevelCap` (arme : 3 000 par défaut, 4 000 si `maxLevelCap = 40`). `planNextRank()` propose les objets non maîtrisés accessibles au rang courant, triés par points décroissants.

### Inventaire enrichi

- **Sources sûres uniquement** : saisie locale, fichier JSON/CSV, export CSV et annonces de vente Warframe Market. Aucun accès au jeu, à sa mémoire, à `EE.log`, aux identifiants Digital Extremes ou à un outil tiers ; l'absence d'API publique d'inventaire est expliquée dans l'onglet Import.
- **Clés de stockage** : `uniqueName` WFCD pour l'équipement et les ressources, `relic:<slug>:<raffinement>` pour les reliques, `gameRef` (ou `wfm:<slug>`) pour les objets Prime et mods/arcanes, `currency:<id>` pour les 8 devises (`platinum`, `credits`, `ducats`, `aya`, `regal-aya`, `void-traces`, `endo`, `kuva`). Les composants de Warframe Prime (`…Blueprint` avec tags `component` + `prime`) sont canonisés en `…Component`, la clé attendue par la Forge ; le blueprint principal reste inchangé. Les anciennes clés `…Blueprint` déjà stockées sont migrées automatiquement (`migrateLegacyPrimeKeys`, table `primeKeyMigration.ts`, 159 clés) au rechargement, à l'import de sauvegarde, à `applyInventory` et à la résolution des fichiers importés. Toutes vivent dans `inventory: Record<string, number>`.
- **`inventoryModel.ts`** : `buildRelicCatalog()` fusionne `data/relics.json` de WFCD (~2,6 Mo, branche `gh-pages`) avec le catalogue Warframe Market (noms, icônes, voûtées) pour 840 reliques ; la rareté est déduite des tables de chance par raffinement et les récompenses sont triées Commun → Peu commun → Rare ; Requiem Eterna n'a qu'un état (Intacte), non raffinable. `useRelicCatalog()` utilise la clé `['inventory', 'relic-catalog', language, marketItems.length, marketUpdatedAt]`, TTL 86 400 s et `staleTime`/`gcTime` 24 h ; en cas d'échec de rafraîchissement avec des reliques en cache, un avertissement est affiché. Le planificateur expose `relicInventoryKey()`, `parseRelicInventoryKey()`, `expectedDucats()`, `refineCost()` (25/50/100 traces), `voidTracesCap()` (100 + 50 × MR), `chanceWithSquad()` (1 − (1 − p)^joueurs), `runsForAtLeastChance()` (90 %), `summarizeRelics()` et `directRelicStock()` (copies réellement présentes). `resolvePrimeSetPartSlugs()` partage le mapping `primeSetParts.ts` (166 ensembles, 28 avec pièces multiples, 654 pièces requises ; repli par préfixe) entre l'onglet Prime et l'import ; `buildPrimePartCatalog()` et `buildPrimeSets()` produisent 605 pièces et 166 ensembles avec les quantités requises (par exemple 2 lames et 2 manches pour Dual Kamas Prime) ; `buildModArcaneCatalog()` exclut les rivens, les faux objets de pool `_augment_mod` et le pack Steam, et classe les mods Peculiar comme mods. Un collateur `Intl.Collator` partagé (`compareNames`) trie les noms. `summarizeInventory()` sépare équipement, reliques, Prime, mods/arcanes, ressources et devises.
- **`inventoryImport.ts`** : `parseInventoryFile()` accepte CSV (`key,name,quantity` ou `name,quantity`) et JSON (`{ inventory: { … } }` ou `{ items: [ … ] }`), avec un plafond de 5 000 entrées (aligné sur `MAX_INVENTORY_ENTRIES`), 2 000 000 000 par quantité (`MAX_INVENTORY_COUNT`), 1 Mo de texte (`MAX_IMPORT_TEXT_LENGTH`) et le rejet des clés interdites. `buildCsvExport()` et `buildInventoryCsvRows(inventory, lookup, marketItems, language)` préparent l'export CSV trié en français ; les cellules commençant par `=`, `+`, `-`, `@`, tabulation ou retour chariot sont préfixées par `'` (protection contre les formules tableur) et ce préfixe est retiré à l'import. `buildMarketOrderImport(orders, marketItems, lookup, language)` transforme `GET /v2/orders/my` en possession minimale estimée : seules les annonces `sell` au type explicite et à quantité valide comptent ; le raffinement d'une relique vient du subtype de l'annonce ; les ensembles Prime sont éclatés via `resolvePrimeSetPartSlugs()` avec leurs multiplicités ; les mods et arcanes comptent les copies ; les annonces `buy`, les rivens et objets hors périmètre (`skippedOutOfScope`), les objets inconnus ou hors lookup et les reliques sans raffinement sont ignorés et comptés ; le plafond de 5 000 entrées s'applique aussi (`skippedUnknown`). Un aperçu obligatoire précède l'application ; `applyInventory(entries, 'merge' | 'replace')` applique le maximum par clé ou remplace tout le stock. Les annonces Warframe Market imposent le mode compléter.
- **Interface** : `RelicsTab.tsx` (stock, filtres par palier et voûtées, fiche, chances solo/escouade, traces, MR simulé, copie mobile où la fiche précède l'ajout), `PrimeTab.tsx` (ensembles triés par complétion, pièces, quantités requises), `ModsArcanesTab.tsx`, `CurrencyCard.tsx` (8 devises dont Aya Royal), `ImportTab.tsx` (fichier, texte, export, annonces de vente, aperçu, focus ramené sur le résultat). `InventoryPage.tsx` charge le catalogue Market et les reliques, mémorise l'onglet en session, filtre les clés gérées ailleurs de la liste des ressources, affiche 5 tuiles de synthèse et une carte de premier lancement. Le choix de l'onglet est conservé dans `sessionStorage` (`tennoatlas:inventory-tab`).

### Source unique du worldstate

`useWorldstate()` lit `platform`, `language` et `refreshSeconds` dans `useAppStore` puis exécute une requête TanStack Query :

- clé : `['worldstate', platform, language]` ;
- URL : `https://api.warframestat.us/{platform}/?language={language}` ;
- `ttlSeconds: 45` côté transport, `staleTime: 30_000`, `refetchInterval` calculé par `nextRefreshDelay()` : intervalle `max(15, refreshSeconds) × 1000`, raccourci à l'expiration d'un cycle planétaire (et toutes les 8 s pendant 3 min maximum si l'API renvoie encore un cycle expiré), refetch en arrière-plan et au focus, `placeholderData: keepPreviousData`, `retry: 1`.

Le pont de commandement, la page Monde, le rail et la superposition consomment ce même hook. Quand la plateforme, la langue ou le cache changent, l'interface se met à jour sans recomposer les règles métier.

## 4. État local et persistance

### Zustand + localStorage

`src/store/useAppStore.ts` est persisté sous la clé **`tennoatlas:v1`** (`localStorage`, version 1). Au premier lancement, une migration unique copie les données de l'ancienne clé `tennoscope:v1` vers `tennoatlas:v1`, puis supprime l'ancienne clé. Champs persistés :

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
| `inventory` | `Record<string, number>` (5 000 entrées max, 1–2 000 000 000) | Stock local : clé = `uniqueName` WFCD, `relic:<slug>:<raffinage>`, `gameRef`/`wfm:<slug>` ou `currency:<id>` ; valeur = quantité (les entrées ≤ 0 sont supprimées). Une nouvelle clé au-delà de 5 000 entrées est refusée, y compris en saisie manuelle ; les clés `__proto__`, `prototype` et `constructor` sont rejetées. |
| `foundryGoals` | `{ id, uniqueName, kind, name, imageName?, quantity, addedAt }[]` (24 max) | Objectifs de fabrication ; quantité bornée 1–99 ; un seul objectif par `uniqueName`. |
| `foundryJobs` | `{ id, uniqueName, kind, name, imageName?, startedAt, completesAt, buildTimeSeconds, consumed[] }[]` (24 max) | Fabrications locales ; `consumed` liste les composants réellement débités (blueprint compris, un par exemplaire). |
| `marketSession` | `{ token, user, savedAt } \| null` | Session Warframe Market (jeton JWT et profil uniquement, jamais le mot de passe) ; exclue de l'export JSON. |
| `tradeJournal` | `{ id, name, slug?, buyPrice, sellPrice, quantity, status, createdAt, soldAt? }[]` (200 max) | Journal local des achats et reventes. |
| `priceAlerts` | `{ id, slug, name, icon?, direction, target, rank?, createdAt }[]` (24 max) | Alertes de prix locales ; une seule alerte par objet, sens et rang (la nouvelle remplace la précédente). |

Actions principales : `setPlatform`, `setLanguage`, `setDisplayName`, `setRefreshSeconds`, `setOverlayPreferences`, `toggleFavorite`, `toggleTracked`, `removeTracked`, `toggleMastered`, `toggleOwned`, `setInventoryCount`, `adjustInventory`, `applyInventory`, `addFoundryGoal`, `removeFoundryGoal`, `setFoundryGoalQuantity`, `startFoundryJobs`, `claimFoundryJob`, `cancelFoundryJob`, `setMarketSession`, `addJournalEntry`, `markJournalEntrySold`, `removeJournalEntry`, `addPriceAlert`, `removePriceAlert`, `resetProgress`, `resetAll`, `importData`.

- `merge` ne recopie que les champs de données validés un par un (plateforme, langue, nom, intervalle 15–900 s, `overlay` assaini, listes dédupliquées, inventaire, objectifs, fabrications, journal, alertes, session) : une clé arbitraire ou une action injectée dans le stockage local ne peut jamais écraser les actions du store.
- `toggleTracked` ajoute/retire un objet de `tracked` et synchronise `favorites` ; au-delà de 24 objets suivis, le plus ancien est évincé et retiré des favoris. `removeTracked` retire des deux.
- `addFoundryGoal` et `addPriceAlert` retournent un booléen : `false` pour un nouvel élément au-delà de 24 (aucune éviction silencieuse), `true` pour une mise à jour ou un cumul d'un élément existant.
- `setInventoryCount` et `adjustInventory` bornent chaque quantité (2 000 000 000 max), retirent la clé quand elle tombe à zéro, refusent les clés interdites et les nouvelles clés au plafond de 5 000 entrées. `applyInventory(entries, mode)` assainit l'import : en mode `merge`, il conserve le maximum entre stock courant et import ; en mode `replace`, il remplace tout l'inventaire. `startFoundryJobs` renvoie `{ ok: false, reason: 'missing' | 'limit' | 'invalid' }` sans modifier l'état en cas de refus.
- Au rechargement (`merge`), un jeton JWT expiré (champ `exp`) n'est pas restauré.
- `importData` valide et normalise tous les champs (plateforme et langue autorisées, chaînes bornées et dédupliquées, `refreshSeconds` borné 15–900, `overlay` assaini, `tracked` limité à 24 entrées, inventaire/objectifs/fabrications assainis par les helpers de `foundryModel.ts`, `tradeJournal` et `priceAlerts` par `sanitizeJournal` et `sanitizePriceAlerts`).

### Export / import

`src/features/settings/DataCard.tsx` construit un fichier :

```json
{
  "app": "TennoAtlas",
  "formatVersion": 2,
  "exportedAt": "2026-12-27T…",
  "data": {
    "platform": "pc", "language": "fr", "displayName": "Tenno", "refreshSeconds": 60,
    "overlay": {}, "favorites": [], "tracked": [], "mastered": [], "owned": [],
    "inventory": { "/Lotus/Types/Items/MiscItems/OrokinCell": 6 },
    "foundryGoals": [], "foundryJobs": [],
    "tradeJournal": [], "priceAlerts": []
  }
}
```

À l'import : taille maximale 1 Mo, `app` doit valoir `TennoAtlas` (les fichiers `TennoScope` 0.0.1 restent acceptés), `data` doit être un objet, assainissement via `sanitizePortableData`, puis `importData`. **Aucun jeton n'est exporté ni importé.** Le journal de trades et les alertes de prix sont inclus dans l'export et restaurés à l'import (avec assainissement). Après import, `overlay.clickThrough` est appliqué à la fenêtre native si elle existe. Le format v1 (sans `inventory`, `foundryGoals`, `foundryJobs`, `tradeJournal`, `priceAlerts`) reste importable : les champs absents sont ignorés et les valeurs par défaut du store sont conservées. `resetProgress` efface aussi `tradeJournal` et `priceAlerts`.

### Secrets

Les API publiques (WarframeStatus, catalogue et prix Warframe Market, WFCD) restent sans authentification. La connexion Warframe Market, optionnelle, stocke uniquement le jeton JWT et le profil dans `marketSession` (Zustand, `localStorage`) ; le mot de passe n'est jamais stocké, journalisé ni exporté. Le jeton est exclu de l'export JSON et effacé à la déconnexion (`setMarketSession(null)`). Le stockage des annonces (`tradeJournal`) reste local.

## 5. Client HTTP double (`src/lib/http.ts`)

Types clés :

```ts
interface RawApiResponse {
  status: number;       // statut HTTP relayé tel quel
  body: string;         // texte brut (JSON/texte/XML) OU base64 (binaire)
  contentType: string;
  base64: boolean;
  fromCache: boolean;   // true uniquement via le cache Rust
  headers?: Record<string, string>; // authorization, retry-after, content-type (clés minuscules)
}
```

- `apiRequest(url, { method, headers, body, ttlSeconds })` renvoie la réponse brute. `method` vaut `GET` par défaut ; `body` (JSON sérialisé) n'est envoyé que pour les méthodes autres que GET. Chaque requête utilise `AbortSignal.timeout(20_000)` et un délai dépassé donne un message français clair.
- `apiFetch<T>(url, …)` décode le corps, lève une `ApiError` lisible si `status >= 400` et parse le JSON (ou renvoie le texte).
- `unwrapV2(payload)` déballe l'enveloppe Warframe Market `{ apiVersion, data, error }` ; une charge nulle ou sans `data` lève « Réponse Warframe Market invalide. » ou « … sans données ». `fetchMarketCatalog()` rejette un catalogue vide.
- `rawToBytes` / `rawToText` servent aux réponses binaires ou enveloppées.
- La liste blanche `API_UPSTREAMS` est la même dans l'interface et dans Rust. Un hôte hors liste déclenche une `ApiError` avant tout appel réseau.

### Mode navigateur — proxy Vite

Dans `vite.config.ts`, le plugin `tennoatlas-api-proxy` installe le même middleware sur `configureServer` (dev) et `configurePreviewServer` (preview). Règles :

- correspondance sur `/wf-api`, `/wf-market`, `/wf-gh` (API et données) et `/wf-assets` (images du marché servies same-origin) ;
- chemins validés (`buildUpstreamUrl`) : segments `.`/`..`, encodages `%2e`/`%2f`/`%5c`, octets nuls et antislashes refusés (`400`), l'URL finale doit rester sous le préfixe de l'hôte cible ; réécriture vers l'hôte cible, méthodes `GET`, `POST`, `PUT`, `PATCH`, `DELETE` (`OPTIONS` → 204), corps limité à 64 Ko ; les méthodes autres que GET sont refusées (`405`) hors `/wf-market`, comme en Rust ;
- redirections manuelles (`fetchWithSafeRedirects`) : 3 sauts maximum, même origine HTTPS uniquement (le jeton `Authorization` ne part jamais vers un autre hôte), un 301/302/303 sur une écriture repasse en GET sans corps, délai total 20 s ;
- réponse lue avec une borne de 32 Mo (`readLimitedBody`), `X-Content-Type-Options: nosniff` sur toutes les réponses du proxy, et `/wf-assets` n'accepte que des images (`image/png`, `jpeg`, `webp`, `gif`, `avif`, `ico`), sinon `502 invalid_asset_type` ;
- en-têtes retransmis limités à une liste blanche : `accept`, `accept-language`, `language`, `platform`, `crossplay`, `authorization` (4 096 caractères max, transmis uniquement vers `/wf-market`), `content-type` (JSON uniquement), plus un `User-Agent` lisible `TennoAtlas/0.0.2 (compagnon communautaire Warframe)` imposé. Les en-têtes du proxy ou du tunnel entrant (`cf-ray`, `cdn-loop`, `x-forwarded-*`, cookies, hôte, origine, référent) ne sont **jamais** relayés, sinon les API amont (Cloudflare) répondent 403 ;
- réponse renvoyée telle quelle avec `Cache-Control: no-store` (ou `public, max-age=86400` pour `/wf-assets`) et `X-TennoAtlas-Proxy: 1` ; seuls les en-têtes de réponse `authorization`, `retry-after` et `x-ratelimit-remaining` sont recopiés ;
- échec réseau → HTTP 502 JSON `{ error: "proxy_unreachable", message }`.

Le proxy n'a pas de cache applicatif : le cache est celui de TanStack Query. En mode web, l'interface lit la réponse via `fetch` same-origin puis la convertit au format `RawApiResponse` (texte ou base64). Les images du marché sont demandées par `<img src="/wf-assets/…">` en navigateur ; en bureau Tauri, `marketAssetUrl()` renvoie l'URL directe `https://warframe.market/static/assets/…` autorisée par la CSP.

### Mode bureau — commande Tauri `api_fetch`

`src/lib/http.ts` détecte Tauri (`__TAURI_INTERNALS__`) et appelle `invoke('api_fetch', { url, headers, ttlSeconds, method, body })` (`method` et `body` sont optionnels, défaut GET). L'implémentation Rust se trouve dans `src-tauri/src/api.rs` :

| Contrôle | Valeur |
| --- | --- |
| Hôtes autorisés | `api.warframestat.us`, `api.warframe.market`, `cdn.jsdelivr.net` |
| Schéma / port | HTTPS uniquement, port 443 ou implicite ; identifiants intégrés refusés |
| En-têtes acceptés | `accept`, `accept-language`, `language`, `platform`, `crossplay`, `authorization` (4 096 caractères max), `content-type` (JSON uniquement) ; les autres sont ignorés. `authorization` n'est transmis qu'à `api.warframe.market` (supprimé pour tout autre hôte) |
| Méthodes | `GET`, `POST`, `PUT`, `PATCH`, `DELETE` ; les méthodes autres que GET sont réservées à `api.warframe.market` |
| Corps de requête | 65 536 octets max, jamais envoyé avec GET ; `Content-Type: application/json` ajouté si absent |
| Taille de réponse | 32 Mo max (en-tête `Content-Length` et lecture par morceaux) ; au-delà, erreur « Réponse du service distant trop volumineuse. » |
| Réponses | En-têtes relayés : `authorization`, `retry-after`, `content-type` (clés minuscules) |
| User-Agent | `TennoAtlas/0.0.2 (compagnon communautaire Warframe)` |
| Délais | 20 s au total, 8 s pour la connexion |
| Redirections | `Policy::custom` — jusqu'à 3 sauts, uniquement vers HTTPS + hôte autorisé + port 443 ; sinon arrêt et statut 3xx relayé |
| Corps | texte si `text/*`, JSON, XML, JavaScript ou formulaire ; sinon base64 |
| Cache | TTL par défaut 60 s, TTL max 86 400 s ; clé = hachage 64 bits de l'URL + en-têtes triés ; 256 entrées / 64 Mo max / 24 Mo par réponse ; seules les réponses 2xx des GET **non authentifiés** sont mises en cache ; jamais de cache pour les non-GET ni les requêtes avec `authorization` ; `fromCache: true` en cas de succès |
| Erreurs réseau | Message générique (timeout, connexion, corps illisible) sans URL ni paramètres sensibles |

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
| `api_fetch` | `url`, `headers?`, `ttlSeconds?`, `method?`, `body?` | Requête HTTP via le client Rust (GET par défaut ; écritures réservées à `api.warframe.market`), avec liste blanche, cache désactivé pour les non-GET et les requêtes authentifiées ; renvoie `RawApiResponse` (camelCase). |
| `show_overlay` | — | Affiche la fenêtre `overlay`, la remet always-on-top. |
| `hide_overlay` | — | Masque la fenêtre `overlay`. Ne réinitialise pas le clic à travers. |
| `toggle_overlay` | — | Affiche ou masque selon la visibilité courante. |
| `set_overlay_click_through` | `enabled: boolean` | `set_ignore_cursor_events(enabled)` sur la fenêtre `overlay` ; l'état persiste quand la fenêtre est masquée. |
| `open_external` | `url` | Ouvre un lien HTTP/HTTPS dans le navigateur système via `open::that_detached`. |
| `minimize_main` | — | Réduit la fenêtre principale dans la barre des tâches. |
| `quit_app` | — | Quitte l'application pour de bon (`app.exit(0)`), superposition comprise. |

Le raccourci global `Ctrl+Maj+O` est enregistré via `tauri-plugin-global-shortcut`. En cas d'échec d'enregistrement (raccourci déjà pris), l'application continue et écrit un message dans la console. Côté interface, `src/lib/desktop.ts` encapsule les appels `invoke` et propose des équivalents navigateur : popup `/overlay.html` pour afficher la superposition, `window.open` pour les liens externes, et fonctions sans effet pour le clic à travers. En mode bureau, `listenForCloseRequest()` intercepte la demande de fermeture de la fenêtre principale (`onCloseRequested`) et ouvre `CloseDialog` ; « Réduire » appelle `minimize_main`, « Quitter pour de bon » appelle `quit_app`. En navigateur, la fermeture de l'onglet n'est pas interceptée.

### Fenêtres et CSP

`tauri.conf.json` définit :

- **`main`** : 1440 × 920, minimum 1040 × 700, centrée, redimensionnable, décorations système, fond `#050910`.
- **`overlay`** : 396 × 700, minimum 330 × 380, non maximisable/minimisable, sans décoration, transparente, `alwaysOnTop`, `skipTaskbar`, sans ombre, `focus: false`, cachée au démarrage, charge `overlay.html`.
- **CSP** : scripts limités à `'self'` (hors `devCsp` HMR), styles `'self' 'unsafe-inline'` (Tailwind et styles inline React), polices `'self' data:`, images autorisées depuis `cdn.warframestat.us`, `warframe.market`, `cdn.jsdelivr.net`, `asset:`, `http://asset.localhost`, `data:` et `blob:`, connexions limitées à `'self'`, `ipc:` et `http://ipc.localhost` (les appels API passent par `invoke`, pas par `fetch`).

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

Préférences appliquées depuis `useAppStore.overlay` : `opacity` (0,5–1) influence les dégradés de fond sans altérer la lisibilité du texte, `compact`, `showCycles`, `showFissures`, `showTrader`, `clickThrough`. Un effet applique `setOverlayClickThrough(clickThrough)` à la fenêtre native à chaque changement (la page overlay est chargée dès le démarrage, même masquée) ; en cas d'échec, la bascule est annulée. Le clic à travers est remis à `false` à chaque lancement de l'application. Une demande de fermeture de la fenêtre `overlay` (croix ou `Alt+F4`) la masque au lieu de la détruire (écouteurs JS et Rust). En cas d'erreur de requête avec des données déjà présentes, la superposition affiche les dernières données connues et un bandeau « Mise à jour impossible ». Sans données, elle affiche un état d'erreur avec bouton Réessayer.

## 8. Tests et vérifications

Tests automatisés présents :

| Fichier | Couverture |
| --- | --- |
| `src/overlay/overlayModel.test.ts` | Cycles, fissures, voyageurs, chronos, libellés de synchronisation. |
| `src/overlay/overlayRender.test.tsx` | Rendu serveur (`react-dom/server`) de la superposition avec données factices. |
| `tests/fissureModel.test.ts` | Filtres, tri, urgence et messages d'annonce des fissures. |
| `tests/dashboardModel.test.ts` | Cycles, priorités, fissures et traductions du tableau de bord. |
| `tests/marketModel.test.ts` | Recherche, catégories, prix et construction des messages `/w` du marché ; filtre des statistiques 48 h par `mod_rank`. |
| `tests/traderModel.test.ts` | Profit achat-revente, arbitrage d'ensemble, marge de rang, ducats, prix conseillés et journal. |
| `tests/marketAuth.test.ts` | Connexion Warframe Market (jeton d'en-tête, erreurs), profil, annonces (type explicite obligatoire, quantité valide, enveloppes `data.orders`/legacy, réponse illisible, création, suppression, clôture, statut 509 conservé, bornes de modification 900 000 / 9 999 et patch vide refusé). |
| `tests/autoTraderModel.test.ts` | Cibles d'achat/vente, exclusion des propres ordres, marge positive, plafond de 3 annonces visibles, annonces masquées bloquées, rang strict, plans de création/modification, portée et tri. |
| `tests/autoTraderRunner.test.ts` | Exécution séquentielle, délai de 700 ms, création/modification, annulation, erreur isolée, arrêt sans relance sur 401, 429 et 509, progression et bilan. |
| `tests/ducatModel.test.ts` | Ratio ducats/platine et verdicts, conversion, objectif ducats, classement des bonnes affaires ducats (exclusions, dédup, tri), pression d'achat du radar par objet et par rang. |
| `tests/plannerModel.test.ts` | Simulation jour par jour de l'objectif platine (plafond d'échanges, capital réinvesti, crédits requis), coûts Endo/crédits des mods par rareté, copies d'arcanes. |
| `tests/foundryModel.test.ts` | Recettes et classification des composants, besoins cumulés (blueprint × quantité), disponibilité, objectifs, chronomètre, filtres, assainissement (identifiants dédupliqués, clés interdites), catalogue d'inventaire. |
| `tests/forgeStore.test.ts` | Store : stock borné (2 000 000 000), plafond de 5 000 entrées en saisie manuelle, clés interdites, lancement/récupération/annulation de fabrications (blueprint consommé puis restitué), plafond de 24 jobs, objectifs (refus du 25e, cumul), import assaini (journal, alertes, overlay, listes), refus de la 25e alerte, éviction propre de la 25e surveillance, stockage local altéré (dont clés d'actions injectées), réinitialisation. |
| `tests/progressModel.test.ts` | Seuils de maîtrise (jusqu'à Légendaire 6), points par objet, plan du rang suivant, complétion, statistiques de collection (totaux maîtrisables). |
| `tests/worldHelpers.test.ts` | Reset de la Sortie en hiver, en été et les jours de changement d'heure canadiens ; tolérance aux choix et missions malformés. |
| `tests/arsenalModel.test.ts` | Déclencheurs FR/EN normalisés, total de dégâts explicite prioritaire, composant Zaw à total 0, type Tau, dédoublonnage des armes homonymes, filtre « Maîtrisés » limité aux objets maîtrisables. |
| `tests/inventoryModel.test.ts` | Catalogue de reliques (840), rareté déduite des tables de chance, clés canoniques `…Component`, clés et raffinements, valeur en ducats, coûts en traces, plafond MR, chances par escouade et essais pour 90 %, ensembles et pièces Prime (166/605) dont multiplicités (Dual Kamas), clés héritées de `Object`, mods et arcanes (rivens et faux objets exclus, mods Peculiar), 8 devises, synthèse (29 tests). |
| `tests/inventoryImport.test.ts` | Import CSV/JSON, aperçu et bornes (5 000 entrées, 2 000 000 000 par quantité, 1 Mo de texte), clés interdites, migration d'une ancienne clé Prime, protection contre les formules CSV et aller-retour, tri et langue d'export, regroupement des reliques par `subtype`, éclatement des ensembles Prime avec multiplicités et clé canonique, annonces d'achat, rivens/hors périmètre (`skippedOutOfScope`) et objets inconnus ignorés, quantités invalides rejetées, `applyInventory` (compléter/remplacer) et plafond du store (30 tests). |
| `src-tauri/src/api.rs` (`#[cfg(test)]`) | 8 tests : validation d'URL, méthodes d'écriture réservées à Warframe Market, filtrage d'en-têtes, détection des types textuels. Non exécutés faute de liaison croisée. |

Commandes : `npm test` (18 fichiers, 259 tests au 28 décembre 2026), `npm run typecheck`, `npm run build`, `cargo fmt --check` depuis `src-tauri/` (réussi ; `cargo` est installé dans `~/.cargo/bin`). La compilation des installateurs Windows est assurée par GitHub Actions (`.github/workflows/windows-release.yml`) ; l'exécution réelle de Tauri sur Windows reste à valider sur une machine Windows.

## 9. Limites et points d'attention

- **Pas de routeur de serveur** : le mode web nécessite Vite (`dev` ou `preview`) pour le proxy ; un hébergement statique de `dist/` ne fonctionne pas tel quel.
- **Pas de mise en cache hors ligne** : les données ne sont pas persistées sur disque ; une coupure réseau laisse les données déjà chargées en mémoire (React Query) mais pas après rechargement complet.
- **Worldstate** : les libellés de missions, factions ou nœuds fournis en anglais par l'API restent parfois en anglais ; les traductions locales couvrent les cas les plus courants.
- **Inventaire, forge et progression locaux** : aucune API publique d'inventaire de compte n'existe, même jeu ouvert avec le compte connecté ; quantités, reliques, objets Prime, mods, arcanes, ressources, devises, objectifs et fabrications sont locaux et ne sont jamais lus dans le jeu. Les sources sont la saisie, un fichier JSON/CSV (1 Mo, 5 000 entrées) et les annonces de **vente** Warframe Market (possession minimale estimée, annonces d'achat ignorées, rangs des mods non suivis). Les ensembles Prime sont éclatés en pièces ; la composition de 166 ensembles est statique et les nouveautés utilisent un repli par préfixe. Les reliques (840), récompenses, chances et valeurs en ducats sont indicatives (WFCD + Warframe Market). Les sous-recettes des pièces ne sont pas fournies par WFCD ; le rang de maîtrise affiché est une estimation sur le codex (hors Carte stellaire, junctions, intrinsèques et compagnons).
- **Marché** : les prix proviennent des 5 meilleures offres en ligne (vente/achat) et des statistiques clôturées 48 h de l'API v1 ; les bonnes affaires ducats et le radar du marché utilisent les annonces récentes (4 h, 500 max, joueurs en ligne). Ils ne représentent pas tous les échanges hors ligne et peuvent varier selon le rang, la plateforme et crossplay. Pour les mods et arcanes, la fiche, le scanner et la veille lisent le rang max par défaut (la fiche permet de changer de rang ; médiane et courbe 48 h sont filtrées sur `mod_rank` côté client car l'API v1 ignore `?rank=`) et le radar sépare chaque rang. Les alertes de prix sont locales et vérifiées seulement quand l'application est ouverte (aucune notification système), avec activation échelonnée et actualisation séquentielle toutes les 120 s. Le scanner et le gestionnaire d'annonces limitent leurs requêtes (une toutes les 500 ms au scan, 600 ms à l'actualisation) et ne lisent que 8 objets. Le gestionnaire d'annonces reste un outil d'aide : il ne modifie vos propres annonces qu'après clic et confirmation explicite, une écriture toutes les 700 ms, sans écriture automatique ni périodique ; les règles Warframe Market sur l'automatisation étant une zone grise, TennoAtlas n'exécute aucun bot de trading. Les analyses (scanner, arbitrage d'ensemble, marge de rang, ducats, planificateur platine, montée en rang) sont indicatives : Warframe Market n'exécute aucun ordre et chaque échange se fait manuellement dans Warframe. La connexion utilise l'API v1 héritée (`/v1/auth/signin`) et le jeton est stocké localement (jamais le mot de passe, jamais dans l'export JSON).
