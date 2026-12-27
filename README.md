# TennoAtlas

**Compagnon de bureau open source et original pour Warframe.** TennoAtlas réunit le monde en direct, les fissures du Néant, le marché communautaire, un arsenal complet, l'inventaire local, la forge, la progression et ses statistiques, et une superposition toujours au premier plan — dans une interface française rapide, sombre et soignée.

> Projet communautaire indépendant. Non affilié, approuvé ou parrainé par Digital Extremes ou Warframe Market. TennoAtlas ne lit pas la mémoire du jeu, ne s'injecte pas dans Warframe et n'automatise aucune action en jeu.

## Aperçu

![Pont de commandement de TennoAtlas](docs/screenshots/dashboard.png)

| Monde en direct | Fissures du Néant | Marché | Arsenal & Codex |
| --- | --- | --- | --- |
| ![Monde en direct](docs/screenshots/world.png) | ![Fissures du Néant](docs/screenshots/fissures.png) | ![Marché](docs/screenshots/market.png) | ![Arsenal & Codex](docs/screenshots/arsenal.png) |

| Inventaire | Forge & Fabrication | Progression & Statistiques |
| --- | --- | --- |
| ![Inventaire](docs/screenshots/inventory.png) | ![Forge & Fabrication](docs/screenshots/foundry.png) | ![Progression & Statistiques](docs/screenshots/progress.png) |

| Paramètres | Superposition |
| --- | --- |
| ![Paramètres](docs/screenshots/settings.png) | ![Superposition](docs/screenshots/overlay.png) |

Captures réalisées sur l'application locale avec les API publiques réelles (27 décembre 2026). Les captures Inventaire, Forge et Progression utilisent des données de suivi local de démonstration (possession, stock, objectifs et fabrications fictifs) ; le codex et les recettes viennent des API réelles.

## Sommaire

- [Aperçu](#aperçu)
- [Fonctionnalités](#fonctionnalités)
- [Ce que TennoAtlas ne fait pas](#ce-que-tennoatlas-ne-fait-pas)
- [Démarrage rapide — mode web](#démarrage-rapide--mode-web)
- [Application de bureau — Tauri 2](#application-de-bureau--tauri-2)
- [État des vérifications](#état-des-vérifications)
- [Architecture](#architecture)
- [API et données](#api-et-données)
- [Confidentialité et sécurité](#confidentialité-et-sécurité)
- [Équipe : 10 rôles d'experts](#équipe--10-rôles-dexperts)
- [Arborescence](#arborescence)
- [Documentation](#documentation)
- [Licence et avertissements](#licence-et-avertissements)

## Fonctionnalités

| Section | Route | Ce qu'elle apporte |
| --- | --- | --- |
| **Pont de commandement** | `#/dashboard` | Vue d'ensemble : héros personnalisé, progression locale, cycles en direct, priorités (Sortie, Chasse Archon, Arbitrage, Steel Path, Baro/Varzia), prochaines fissures, veille marché et accès rapides. |
| **Monde en direct** | `#/world` | Cycles planétaires détaillés avec progression, missions à haut risque, Archimédéas, voyageurs (Baro Ki'Teer, Varzia) et leur inventaire, invasions, alertes, Nightwave, offres du jour, actualités et cible de Simaris. |
| **Fissures du Néant** | `#/fissures` | Toutes les fissures actives triées par expiration, filtres par palier (Lith, Meso, Neo, Axi, Requiem…), Tranchant d'Acier, Tempête et recherche ; compte à rebours par seconde et annonce de recrutement copiable. |
| **Marché** | `#/market` | Recherche accent-insensible dans environ 4 000 objets Warframe Market, catégories, fiche détaillée, prix d'achat/vente conseillés, spread, carnet d'ordres en ligne, graphique 48 h, sélection du rang des mods/arcanes, messages `/w` copiables, suivi de prix. |
| **Arsenal & Codex** | `#/arsenal` | 128 Warframes et 644 armes issus de WarframeStatus avec images, statistiques, aptitudes, passive, fabrication et composants. Suivi **local** de possession et de maîtrise. |
| **Inventaire** | `#/inventory` | Équipement possédé (depuis l'Arsenal), stock local de ressources, composants et blueprints (recherche, ajout, quantités). |
| **Forge & Fabrication** | `#/foundry` | Objectifs de fabrication cumulés (24 maximum), calcul de ce qui manque face au stock déclaré, catalogue de 677 recettes WFCD filtrable et triable, fiche de recette détaillée, file de fabrications avec chronomètre local, récupération ou annulation avec restitution des composants. |
| **Progression & Statistiques** | `#/progress` | Rang de maîtrise estimé (seuils officiels jusqu'à Légendaire 6), plan pour le rang suivant, complétion du codex par catégorie, statistiques de collection, liste de ce qu'il manque avec ajout direct en objectif de forge. |
| **Paramètres** | `#/settings` | Profil local, plateforme, langue (français/anglais), intervalle de rafraîchissement, réglages de la superposition, test de santé des API, export/import JSON de la progression et réinitialisations confirmées. |

Autres éléments :

- **Rail « Monde en direct »** sur les grands écrans (≥ 1440 px, sauf Paramètres) : cycles, voyageurs, compte à rebours des resets et aperçu des fissures.
- **Superposition de bureau** : fenêtre Tauri transparente, sans décoration, toujours au premier plan, déplaçable, avec opacité réglable, mode compact, sections activables, clic à travers et raccourci global `Ctrl+Shift+O`.
- **Fermeture maîtrisée (bureau)** : la croix de la fenêtre demande s'il faut **Réduire** (l'application reste ouverte dans la barre des tâches) ou **Quitter pour de bon** (l'application et la superposition s'arrêtent).
- **Interface adaptative** : barre latérale fixe dès 1024 px, tiroir mobile accessible en dessous, navigation par hash, fil d'accessibilité « Aller au contenu principal », fermeture des modales par Échap.
- **Cache local** : TanStack Query côté interface, cache TTL en mémoire côté Rust en mode bureau.

## Ce que TennoAtlas ne fait pas

- **Aucune lecture de compte Warframe officielle.** Digital Extremes n'expose pas d'API publique d'inventaire de compte. La possession, la maîtrise, le stock (ressources, composants, blueprints), les objectifs de forge et les fabrications sont donc suivis **manuellement et localement**.
- **Pas d'accès mémoire, pas d'injection, pas d'Overwolf, pas de pilote.** Le logiciel ne communique avec le jeu que par l'affichage : la superposition est une fenêtre de bureau classique.
- **Pas d'import automatique de l'inventaire Warframe.** Le stock, les objectifs et les fabrications sont déclarés à la main.
- **Pas de sous-recettes dans la Forge.** L'API ne fournit pas les recettes des pièces (Châssis, Canon, etc.) : leurs composants sont à déclarer dans le stock. Le rang de maîtrise affiché est une estimation sur le codex (hors Carte stellaire, junctions, intrinsèques et compagnons).
- **Pas de build Windows local ici.** Les installateurs Windows (NSIS et MSI) sont compilés par GitHub Actions sur `windows-latest` et joints à chaque release (voir [Application de bureau — Tauri 2](#application-de-bureau--tauri-2)).
- **Pas d'hébergement web statique autonome.** Le mode navigateur s'appuie sur le proxy same-origin de Vite (`npm run dev` ou `npm run preview`) ; un simple serveur de fichiers sur `dist/` ne fournit pas ce proxy.
- **Pas de superposition garantie en plein écran exclusif.** Utilisez Warframe en mode fenêtré ou sans bordure.

## Démarrage rapide — mode web

Prérequis : **Node.js 24 recommandé** et npm. Vite 8 exige Node `^20.19.0 || >=22.12.0` ; Vitest 5 exige `^22.12.0 || ^24.0.0 || >=26.0.0`. L'environnement de référence utilise Node 24.22.1 et npm 11.19.1.

```bash
npm install
npm run dev
```

Ouvrez ensuite `http://localhost:3002`. Le serveur Vite écoute sur `0.0.0.0:3002` et expose un proxy same-origin vers les API autorisées :

| Préfixe local | Destination |
| --- | --- |
| `/wf-api` | `https://api.warframestat.us` |
| `/wf-market` | `https://api.warframe.market` |
| `/wf-gh` | `https://cdn.jsdelivr.net` |
| `/wf-assets` | `https://warframe.market/static/assets` (images du marché, même origine) |

La superposition s'ouvre alors dans une fenêtre popup à l'adresse `/overlay.html`.

### Scripts npm

| Commande | Effet |
| --- | --- |
| `npm run dev` | Serveur de développement Vite avec proxy API sur le port 3002. |
| `npm run build` | Vérification TypeScript (`tsc --noEmit`) puis build de production (entrées `index.html` et `overlay.html`) dans `dist/`. |
| `npm run preview` | Sert le build avec le même proxy API sur le port 3002. |
| `npm run typecheck` | Vérification TypeScript seule. |
| `npm test` | Suite Vitest (`vitest run`). |
| `npm run desktop:dev` | Application de bureau Tauri en mode développement (lance Vite via `beforeDevCommand`). |
| `npm run desktop:build` | Build de l'application de bureau et de ses paquets via Tauri. |
| `npm run tauri -- <args>` | Accès direct à la CLI Tauri. |

## Application de bureau — Tauri 2

Cible principale : **Windows 10/11** avec WebView2. Tauri 2 peut aussi cibler macOS et Linux, mais ces cibles n'ont pas été préparées ni testées ici.

Prérequis Windows :

1. **Node.js 24** et npm (pour l'interface).
2. **Rust stable** via [rustup](https://rustup.rs) — `Cargo.toml` déclare `rust-version = "1.77.2"`.
3. **Outils de build C++ de Visual Studio** (charge de travail « Développement Desktop en C++ ») et Windows SDK.
4. **WebView2 Runtime** (généralement déjà présent sur Windows 10/11 avec Microsoft Edge).

Commandes, depuis la racine du dépôt :

```powershell
npm install
npm run desktop:dev     # développement avec rechargement de l'interface
npm run desktop:build   # paquets de production (Tauri)
```

Le build de production place ses artefacts sous `src-tauri/target/release/bundle/` (chemins exacts selon la cible choisie par Tauri). Le backend Rust se trouve dans `src-tauri/` ; sa configuration de fenêtres, de CSP et de paquets est dans `src-tauri/tauri.conf.json`.

**Installateurs publiés.** Le workflow [`.github/workflows/windows-release.yml`](.github/workflows/windows-release.yml) compile TennoAtlas sur `windows-latest` à chaque publication de release (ou manuellement via `workflow_dispatch` avec le tag cible) et joint le MSI ainsi que l'installateur NSIS à la release GitHub. Pour installer TennoAtlas sans Node ni Rust, téléchargez `TennoAtlas_<version>_x64-setup.exe` (recommandé) ou `TennoAtlas_<version>_x64_en-US.msi` dans les [releases](https://github.com/sinE800/tennoatlas/releases). WebView2 est déjà présent sur Windows 10/11 récent ; sinon l'installateur télécharge le composant. Les installateurs ne sont pas signés : SmartScreen peut afficher un avertissement.

**Fermeture de la fenêtre.** En mode bureau, la croix de la fenêtre principale (ou `Alt+F4`) ouvre une demande : **Réduire** garde l'application ouverte dans la barre des tâches ; **Quitter pour de bon** arrête l'application et la superposition. En mode navigateur, la fermeture de l'onglet n'est pas interceptée.

Raccourci global en mode bureau : **`Ctrl+Shift+O`** affiche ou masque la superposition. Si un autre logiciel occupe déjà ce raccourci, TennoAtlas démarre quand même et le signale dans la console.

## État des vérifications

État au moment de la rédaction de cette documentation (27 décembre 2026) :

| Vérification | Résultat |
| --- | --- |
| `npm run build` (TypeScript + Vite, interface principale et superposition) | Réussi — `dist/` généré. |
| `npm test` | Réussi — 8 fichiers, 50 tests (superposition, fissures, tableau de bord, marché, modèle de forge, magasin inventaire/forge et progression). |
| Typage TypeScript global | Réussi. |
| Backend Rust — `cargo fmt --check` | Réussi. |
| Compilation Windows (GitHub Actions, `windows-latest`) | Réussie (run [52129721632](https://github.com/sinE800/tennoatlas/actions/runs/52129721632)) — installateurs `TennoAtlas_0.0.1_x64_en-US.msi` et `TennoAtlas_0.0.1_x64-setup.exe` joints à la release [v0.0.1](https://github.com/sinE800/tennoatlas/releases/tag/v0.0.1). |
| Exécution réelle de Tauri sur Windows (fenêtre native, WebView2, superposition transparente, raccourci global, dialogue de fermeture Réduire/Quitter) | **Non vérifiée** dans l'environnement Linux sans affichage ; l'installateur n'a pas été lancé sur un poste Windows ici. |
| Tests unitaires Rust (`cargo test`) | Non exécutés (cible croisée sans éditeur de liens). |

Les tests automatisés et les parcours navigateur complémentaires sont à exécuter à nouveau après toute modification. Voir [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) pour le détail du fonctionnement interne.

## Architecture

```text
┌──────────────────────────────────────────────────────────────────────┐
│ Interface React 19 + TypeScript + Tailwind 4 (Vite 8, port 3002)     │
│  Coque (hash routing) · 9 pages · rail Monde · superposition HTML   │
└───────────────┬──────────────────────────────────┬───────────────────┘
                │ TanStack Query + Zustand          │ invoke()
                │ apiFetch / apiRequest             │ (Tauri)
                ▼                                   ▼
   ┌──────────────────────────┐      ┌──────────────────────────────────┐
   │ Navigateur : proxy Vite  │      │ Bureau : Rust (src-tauri/)        │
   │ /wf-api /wf-market       │      │ api_fetch (liste blanche, cache   │
   │ /wf-gh /wf-assets        │      │ TTL 256 entrées / 64 Mo, 20 s)    │
   └────────────┬─────────────┘      │ fenêtres, superposition, hotkey,  │
                │                    │ fermeture (réduire / quitter)     │
                ▼                    └───────────────┬──────────────────┘
   WarframeStatus (WFCD) · Warframe Market · WFCD via jsDelivr
```

- **Interface** : React 19, TypeScript 7 strict, Vite 8, Tailwind CSS 4, TanStack Query 5, Zustand 5, lucide-react, polices variables embarquées (Space Grotesk, Inter, JetBrains Mono).
- **Bureau** : Tauri 2, Rust, `reqwest` (TLS natif), `tauri-plugin-global-shortcut`, `open`, `serde`, `base64`.
- **Stockage local** : Zustand persisté sous `tennoatlas:v1` (préférences, favoris, suivi marché, maîtrise, possession, inventaire déclaré, objectifs et fabrications). Les données locales enregistrées par l'ancienne version 0.0.1 (TennoScope) sont reprises automatiquement au premier lancement.
- **Aucun backend applicatif, aucune télémétrie, aucune base de données.**

Détails complets : [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## API et données

| Source | Usage dans TennoAtlas |
| --- | --- |
| [WarframeStatus](https://docs.warframestat.us/) (WFCD) | Worldstate par plateforme (`/{pc\|ps4\|xb1\|swi}/`), listes `/warframes` et `/weapons` avec sélection de champs `only=`, heartbeat. |
| [WFCD warframe-items](https://github.com/WFCD/warframe-items) via jsDelivr | `data/json/Resources.json` : ressources complémentaires du catalogue d'inventaire. |
| [Warframe Market](https://docs.warframe.market/) | API v2 : catalogue `/v2/items`, fiche `/v2/item/{slug}`, meilleurs ordres `/v2/orders/item/{slug}/top` ; API v1 : `/v1/items/{slug}/statistics` ; versions `/v2/versions`. |
| CDN d'images | `cdn.warframestat.us` et `warframe.market/static/assets/` pour les visuels. |

Les hôtes autorisés sont limités à `api.warframestat.us`, `api.warframe.market` et `cdn.jsdelivr.net`. Détails, en-têtes, formats et pièges : [docs/API.md](docs/API.md).

## Confidentialité et sécurité

- **Aucune collecte** : pas de compte TennoAtlas, pas d'analytics, pas de cookies publicitaires, pas de serveur intermédiaire exploité par le projet.
- **Données locales** : profil local (pseudo, plateforme, langue, intervalle), préférences de superposition, objets suivis, possession, maîtrise, inventaire déclaré, objectifs et fabrications. Export/import JSON possible depuis Paramètres (format v2).
- **Aucun secret** : toutes les API utilisées sont publiques et sans authentification ; aucun jeton n'est demandé, stocké ou exporté.
- **Périmètre réseau du bureau** : HTTPS uniquement, hôtes sur liste blanche, port 443, en-têtes filtrés (`accept`, `accept-language`, `language`, `platform`, `crossplay`), délai de 20 s (connexion 8 s), redirections suivies uniquement vers un hôte HTTPS autorisé (3 sauts maximum), réponses 2xx seules mises en cache.
- **Superposition** : simple fenêtre transparente toujours au premier plan. Elle ne modifie pas le jeu et peut être masquée en plein écran exclusif.

## Équipe : 10 rôles d'experts

TennoAtlas a été construit par dix rôles spécialisés travaillant en parallèle, chacun propriétaire d'un périmètre de fichiers distinct.

| # | Rôle | Périmètre principal |
| --- | --- | --- |
| 1 | **Monde & Temps réel** | `src/features/worldstate/` — hook worldstate, rail, page Monde, calculs de cycles, resets et voyageurs. |
| 2 | **Fissures du Néant** | `src/features/fissures/` — modèle de filtres, cartes, chronos et annonces copiables. |
| 3 | **Marché Warframe** | `src/features/market/` — client v2/v1, recherche, fiche, carnet d'ordres, graphique 48 h, veille marché. |
| 4 | **Arsenal, Inventaire, Forge & Progression** | `src/features/arsenal/`, `src/features/inventory/`, `src/features/foundry/`, `src/features/progress/` — 772 fiches, stock local, recettes, objectifs, chronomètres, rang de maîtrise estimé et statistiques de collection. |
| 5 | **Paramètres & données** | `src/features/settings/` — santé API, réglages, superposition, export/import v2. |
| 6 | **Tableau de bord** | `src/features/dashboard/` — pont de commandement, priorités, cycles, raccourcis. |
| 7 | **Interface & Coque** | `src/App.tsx`, `src/components/layout/`, `src/index.css` — navigation, barre latérale, barre supérieure, rail, responsive, accessibilité, dialogue de fermeture. |
| 8 | **Bureau & Superposition** | `src-tauri/`, `src/overlay/`, `overlay.html` — commandes Rust, cache, fenêtre native, HUD, raccourci global. |
| 9 | **QA & Intégration** | Vérifications de bout en bout, tests complémentaires, cohérence entre modules. |
| 10 | **Documentation & Release** | `README.md`, `LICENSE`, `docs/ARCHITECTURE.md`, `docs/API.md`, `docs/USER_GUIDE.md`. |

Les composants d'interface de base (`src/components/ui/`), le client HTTP (`src/lib/http.ts`), les types partagés, le stockage Zustand et le proxy Vite ont été posés comme socle commun avant le lancement des experts.

## Arborescence

```text
.
├── .github/
│   └── workflows/
│       └── windows-release.yml # Compilation Windows et envoi des installateurs à la release
├── index.html                  # Entrée de l'application principale
├── overlay.html                # Entrée de la superposition (deuxième entrée Vite)
├── package.json                # Scripts et dépendances
├── vite.config.ts              # React, Tailwind, proxy API, deux entrées de build
├── tsconfig.json
├── public/
│   └── favicon.svg
├── src/
│   ├── main.tsx                # Bootstrap React + QueryClient
│   ├── App.tsx                 # Coque, routage par hash, rail, toast, dialogue de fermeture
│   ├── index.css               # Jetons Tailwind, polices, classes partagées
│   ├── components/
│   │   ├── layout/             # Sidebar, Topbar, MobileHeader, Footer, CloseDialog, ErrorBoundary…
│   │   └── ui/                 # Button, Card, Badge, Input, Feedback, SegmentedControl…
│   ├── features/
│   │   ├── dashboard/          # Pont de commandement
│   │   ├── worldstate/         # Hook, page Monde, rail, helpers
│   │   ├── fissures/           # Page et modèle des fissures
│   │   ├── market/             # Page Marché, fiche, ordres, veille
│   │   ├── arsenal/            # Page Arsenal, cartes, fiche, modèle
│   │   ├── inventory/          # Page Inventaire (équipement, stock)
│   │   ├── foundry/            # Page Forge, fiches de recette, modèle de recettes et de jobs
│   │   ├── progress/           # Page Progression et modèle de maîtrise
│   │   └── settings/           # Profil, superposition, santé API, données, à propos
│   ├── overlay/                # HUD de superposition + tests
│   ├── hooks/                  # useNow
│   ├── lib/                    # http, desktop, types, utils
│   └── store/                  # useAppStore (Zustand + persistance)
├── src-tauri/
│   ├── Cargo.toml, Cargo.lock, build.rs
│   ├── tauri.conf.json         # Fenêtres, CSP, bundle
│   ├── capabilities/           # Permissions Tauri minimales
│   ├── icons/                  # Icônes générées
│   └── src/                    # main.rs, lib.rs, api.rs, overlay.rs
├── tests/                      # Tests Vitest complémentaires (fissures, tableau de bord, marché, forge, progression)
└── docs/
    ├── ARCHITECTURE.md
    ├── API.md
    ├── USER_GUIDE.md
    └── screenshots/            # Captures réelles de l'application
```

## Documentation

- [Guide utilisateur](docs/USER_GUIDE.md) — prise en main, chaque section, superposition, fermeture, sauvegarde, dépannage.
- [Architecture](docs/ARCHITECTURE.md) — flux de données, modules, stockage, client HTTP double, backend Rust, superposition.
- [API et données](docs/API.md) — endpoints, en-têtes, formats, clés de cache et pièges connus.

## Licence et avertissements

Le code de TennoAtlas est publié sous **licence MIT** (voir [LICENSE](LICENSE)). Les données, images, marques et services tiers restent la propriété de leurs détenteurs et sont soumis à leurs propres conditions :

- **Warframe** et tous ses contenus associés appartiennent à **Digital Extremes**. TennoAtlas n'est ni affilié, ni approuvé, ni parrainé par Digital Extremes. L'utilisation d'outils tiers se fait sous votre responsabilité ; consultez les conditions d'utilisation du jeu.
- **WFCD / WarframeStatus** et **WFCD warframe-items** sont des projets communautaires open source (licence MIT constatée sur leurs dépôts GitHub respectifs).
- **Warframe Market** fournit ses API publiques sous ses propres règles d'utilisation ; TennoAtlas respecte des intervalles de rafraîchissement raisonnables et n'envoie aucune écriture (aucun ordre, aucune authentification).

Bon jeu, Tenno.
