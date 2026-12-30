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

| Paramètres | Superposition | Trading & profits |
| --- | --- | --- |
| ![Paramètres](docs/screenshots/settings.png) | ![Superposition](docs/screenshots/overlay.png) | ![Trading & profits](docs/screenshots/trading.png) |

Captures réalisées sur l'application locale avec les API publiques réelles (27 décembre 2026). Les captures Inventaire, Forge et Progression utilisent des données de suivi local de démonstration (possession, stock, reliques, pièces Prime, devises, objectifs et fabrications fictifs) ; les catalogues, le codex et les recettes viennent des API réelles.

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
| **Marché** | `#/market` | Recherche accent-insensible dans environ 4 000 objets Warframe Market, catégories, fiche détaillée, prix d'achat/vente conseillés, spread, carnet d'ordres en ligne, graphique 48 h, sélection du rang des mods/arcanes (offres, médiane 48 h, courbe et alertes filtrées sur le rang choisi), messages `/w` copiables, suivi de prix. **Connexion Warframe Market** (profil, mes annonces, publication, clôture, suppression). Vue **Trading & profits** : **gestionnaire d'annonces sans bot** (8 objets analysés, meilleures cibles achat/vente au rang max, marge, ROI et score ; sens Achat + vente / Achat / Vente, tri et cases par objet ; bouton **Auto (lecture seule)** toutes les 2 min ; écritures de vos propres annonces uniquement après clic et confirmation explicite, une par une toutes les 0,7 s, plafond de 3 annonces visibles respecté), **Ducanator** (ratio platine/ducats dans les deux sens, seuil réglable, objectif ducats, repères des pièces Prime), **bonnes affaires ducats** en direct (annonces des 4 dernières heures classées par ducats par platine), **alertes de prix** locales (créées depuis une fiche, vérifiées application ouverte), **planificateur d'objectif platine** (simulation jour par jour selon le rang de maîtrise), **calculateur de montée en rang** (rang visé, Endo, crédits, copies d'arcanes), **planificateur Baro Ki'Teer** (prochaine visite, compte à rebours, stock et équivalent platine), **radar du marché** (deux classements des 4 dernières heures : demande forte à vendre, offre forte à acheter ; mods et arcanes classés par rang), scanner d'opportunités (8 objets, achat direct ou ordre d'achat, une requête toutes les 500 ms), calculateur achat-revente (profit, marge, ROI, profit/échange, taxe crédits, prix conseillé, score), journal de trades local, guide de trading, analyses d'arbitrage d'ensemble, de marge de rang et de valeur en ducats. |
| **Arsenal & Codex** | `#/arsenal` | 128 Warframes et 644 armes issus de WarframeStatus avec images, statistiques, aptitudes, passive, fabrication et composants. Suivi **local** de possession et de maîtrise. |
| **Inventaire** | `#/inventory` | Six onglets : **Équipement** (depuis l'Arsenal), **Reliques** (stock par raffinement Intacte/Exceptionnelle/Sans défaut/Radieuse, 840 reliques WFCD + Warframe Market, valeur en ducats, voûtées, fiche et planificateur : récompenses, chances par joueur, essais pour 90 %, coût en traces et plafond selon le rang de maîtrise), **Prime** (605 pièces et 166 ensembles, complétion avec multiplicités, valeur ducats), **Mods & arcanes** (copies possédées, recherche), **Ressources & pièces** (stock local, compteur de recettes, 8 devises dont Aya Royal), **Import** (fichier ou texte JSON/CSV avec aperçu et modes compléter/remplacer, export CSV, import des annonces de vente Warframe Market en complément uniquement). |
| **Forge & Fabrication** | `#/foundry` | Objectifs de fabrication cumulés (24 maximum), calcul de ce qui manque face au stock déclaré, catalogue de 677 recettes WFCD filtrable et triable, fiche de recette détaillée, file de fabrications avec chronomètre local, récupération ou annulation avec restitution des composants. |
| **Progression & Statistiques** | `#/progress` | Rang de maîtrise estimé (seuils officiels jusqu'à Légendaire 6), plan pour le rang suivant, complétion du codex par catégorie, statistiques de collection, liste de ce qu'il manque avec ajout direct en objectif de forge. |
| **Paramètres** | `#/settings` | Profil local, plateforme, langue (français/anglais), intervalle de rafraîchissement, réglages de la superposition, test de santé des API, export/import JSON de la progression et réinitialisations confirmées. |

Autres éléments :

- **Rail « Monde en direct »** sur les grands écrans (≥ 1440 px, sauf Paramètres) : cycles, voyageurs, compte à rebours des resets et aperçu des fissures.
- **Superposition de bureau** : fenêtre Tauri transparente, sans décoration, toujours au premier plan, déplaçable, avec opacité réglable, mode compact, sections activables, clic à travers et raccourci global `Ctrl+Maj+O`.
- **Fermeture maîtrisée (bureau)** : la croix de la fenêtre demande s'il faut **Réduire** (l'application reste ouverte dans la barre des tâches) ou **Quitter pour de bon** (l'application et la superposition s'arrêtent).
- **Interface adaptative** : barre latérale fixe dès 1024 px, tiroir mobile accessible en dessous, navigation par hash, fil d'accessibilité « Aller au contenu principal », fermeture des modales par Échap.
- **Cache local** : TanStack Query côté interface, cache TTL en mémoire côté Rust en mode bureau.

## Ce que TennoAtlas ne fait pas

- **Aucune lecture de compte Warframe officielle, même jeu ouvert et compte connecté.** Digital Extremes n'expose aucune API publique d'inventaire de compte. La possession, la maîtrise, le stock, les reliques, les objets Prime, les mods, les arcanes, les ressources et les devises sont suivis **localement** : saisie manuelle, fichier JSON/CSV, annonces de vente Warframe Market. Les objectifs de forge et les fabrications restent locaux.
- **Pas d'accès mémoire, pas d'injection, pas de pilote, pas de journal du jeu, pas d'outil tiers.** TennoAtlas ne lit ni le processus de Warframe, ni `EE.log`, ni les identifiants Digital Extremes, et ne communique avec le jeu que par l'affichage : la superposition est une fenêtre de bureau classique.
- **Pas d'inventaire complet depuis Warframe Market.** Seules vos annonces de **vente** donnent une possession minimale estimée ; les annonces d'achat sont ignorées, les rangs des mods ne sont pas suivis et les ensembles Prime sont éclatés en pièces.
- **Pas d'automatisation d'échanges ni de messages.** La connexion Warframe Market sert uniquement à afficher votre profil, publier et gérer vos annonces. Le gestionnaire d'annonces prépare les meilleures cibles achat-revente et ne modifie vos propres annonces qu'après un clic et une confirmation explicite, une par une et espacées de 0,7 s ; son mode automatique ne fait que relire les prix (aucune écriture en boucle, aucun bot). Aucun message `/w` n'est envoyé, aucun achat ni vente n'est automatisé, et aucun gain n'est garanti.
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

Raccourci global en mode bureau : **`Ctrl+Maj+O`** affiche ou masque la superposition. Si un autre logiciel occupe déjà ce raccourci, TennoAtlas démarre quand même et le signale dans la console.

## État des vérifications

État au moment de la rédaction de cette documentation (27 décembre 2026) :

| Vérification | Résultat |
| --- | --- |
| `npm run build` (TypeScript + Vite, interface principale et superposition) | Réussi — `dist/` généré. |
| `npm test` | Réussi — 18 fichiers, 259 tests (superposition, fissures, monde et reset de la Sortie, tableau de bord, arsenal, marché, trading, ducats, planificateur platine/rang, connexion Warframe Market, modèle de forge, magasin inventaire/forge, progression, gestionnaire d'annonces, exécution séquentielle des écritures, modèle d'inventaire enrichi et import local/Warframe Market). |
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
- **Stockage local** : Zustand persisté sous `tennoatlas:v1` (préférences, favoris, suivi marché, maîtrise, possession, inventaire déclaré, objectifs et fabrications, journal de trades, alertes de prix, session Warframe Market avec jeton uniquement). Les données locales enregistrées par l'ancienne version 0.0.1 (TennoScope) sont reprises automatiquement au premier lancement.
- **Aucun backend applicatif, aucune télémétrie, aucune base de données.**

Détails complets : [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## API et données

| Source | Usage dans TennoAtlas |
| --- | --- |
| [WarframeStatus](https://docs.warframestat.us/) (WFCD) | Worldstate par plateforme (`/{pc\|ps4\|xb1\|swi}/`), listes `/warframes` et `/weapons` avec sélection de champs `only=`, heartbeat. |
| [WFCD warframe-items](https://github.com/WFCD/warframe-items) via jsDelivr | `data/json/Resources.json` : ressources complémentaires du catalogue d'inventaire. |
| [WFCD warframe-drop-data](https://github.com/WFCD/warframe-drop-data) via jsDelivr | `data/relics.json` (branche `gh-pages`, ~2,6 Mo) : 840 reliques, récompenses, raretés et chances de drop. |
| [Warframe Market](https://docs.warframe.market/) | API v2 : catalogue `/v2/items`, fiche `/v2/item/{slug}` (composition `setParts` des ensembles Prime), meilleurs ordres `/v2/orders/item/{slug}/top`, annonces récentes `/v2/orders/recent`, compte `/v2/me`, annonces `/v2/orders/my` (dont import des annonces de vente dans l'inventaire) et `/v2/order` (création, modification, suppression, clôture) ; API v1 : `/v1/items/{slug}/statistics`, `/v1/auth/signin`, `/v1/auth/signout` ; versions `/v2/versions`. |
| CDN d'images | `cdn.warframestat.us` et `warframe.market/static/assets/` pour les visuels. |

Les hôtes autorisés sont limités à `api.warframestat.us`, `api.warframe.market` et `cdn.jsdelivr.net`. Détails, en-têtes, formats et pièges : [docs/API.md](docs/API.md).

## Confidentialité et sécurité

- **Aucune collecte** : pas de compte TennoAtlas, pas d'analytics, pas de cookies publicitaires, pas de serveur intermédiaire exploité par le projet.
- **Données locales** : profil local (pseudo, plateforme, langue, intervalle), préférences de superposition, objets suivis, possession, maîtrise, inventaire déclaré, objectifs et fabrications, journal de trades, alertes de prix. Export/import JSON possible depuis Paramètres (format v2).
- **Connexion Warframe Market (optionnelle)** : l'email et le mot de passe sont envoyés uniquement à `api.warframe.market` pour la connexion, jamais stockés ni journalisés. Seul le jeton de session est gardé localement avec le profil, et il est exclu de l'export JSON. La déconnexion l'efface. La connexion utilise l'API v1 héritée, seul flux ouvert aux applications tierces ; elle peut expirer ou être modifiée par Warframe Market. Les API publiques de prix restent sans authentification.
- **Écritures limitées** : uniquement la connexion et les annonces du compte Warframe Market, à la demande de l'utilisateur. Le gestionnaire d'annonces n'envoie rien sans clic puis confirmation, cale une écriture toutes les 0,7 s et s'arrête sans relance sur 401, 429 ou 509. Aucune écriture vers WarframeStatus ou jsDelivr.
- **Périmètre réseau du bureau** : HTTPS uniquement, hôtes sur liste blanche, port 443, en-têtes filtrés (`accept`, `accept-language`, `language`, `platform`, `crossplay`, `authorization`, `content-type` JSON), méthodes d'écriture réservées à `api.warframe.market`, corps limité à 64 Ko, délai de 20 s (connexion 8 s), redirections suivies uniquement vers un hôte HTTPS autorisé (3 sauts maximum), réponses 2xx des GET non authentifiés seules mises en cache.
- **Superposition** : simple fenêtre transparente toujours au premier plan. Elle ne modifie pas le jeu et peut être masquée en plein écran exclusif.

## Équipe : 10 rôles d'experts

TennoAtlas a été construit par dix rôles spécialisés travaillant en parallèle, chacun propriétaire d'un périmètre de fichiers distinct.

| # | Rôle | Périmètre principal |
| --- | --- | --- |
| 1 | **Monde & Temps réel** | `src/features/worldstate/` — hook worldstate, rail, page Monde, calculs de cycles, resets et voyageurs. |
| 2 | **Fissures du Néant** | `src/features/fissures/` — modèle de filtres, cartes, chronos et annonces copiables. |
| 3 | **Marché Warframe** | `src/features/market/` — client v2/v1, recherche, fiche, carnet d'ordres, graphique 48 h, veille marché, compte et annonces, gestionnaire d'annonces sans bot. |
| 4 | **Arsenal, Inventaire, Forge & Progression** | `src/features/arsenal/`, `src/features/inventory/`, `src/features/foundry/`, `src/features/progress/` — 772 fiches, stock local, recettes, objectifs, chronomètres, rang de maîtrise estimé et statistiques de collection. |
| 5 | **Paramètres & données** | `src/features/settings/` — santé API, réglages, superposition, export/import v2. |
| 6 | **Tableau de bord** | `src/features/dashboard/` — pont de commandement, priorités, cycles, raccourcis. |
| 7 | **Interface & Coque** | `src/App.tsx`, `src/components/layout/`, `src/index.css` — navigation, barre latérale, barre supérieure, rail, responsive, accessibilité, dialogue de fermeture. |
| 8 | **Bureau & Superposition** | `src-tauri/`, `src/overlay/`, `overlay.html` — commandes Rust, cache, fenêtre native, HUD, raccourci global. |
| 9 | **QA & Intégration** | Vérifications de bout en bout, tests complémentaires, cohérence entre modules. |
| 10 | **Documentation & Release** | `README.md`, `LICENSE`, `docs/ARCHITECTURE.md`, `docs/API.md`, `docs/USER_GUIDE.md`. |

Les composants d'interface de base (`src/components/ui/`), le client HTTP (`src/lib/http.ts`), les types partagés, le stockage Zustand et le proxy Vite ont été posés comme socle commun avant le lancement des experts.

### Équipe trading : 13 experts du marché (27 décembre 2026)

Pour la mise à niveau de l'onglet Marché, treize agents experts ont travaillé en parallèle, chacun sur un périmètre distinct :

| # | Expert | Apport |
| --- | --- | --- |
| 1 | **API connexion** | Vérification du flux `/v1/auth/signin` (jeton dans l'en-tête), `/v2/me`, portée et limites du jeton. |
| 2 | **API annonces** | Contrats v2 : `/v2/orders/my`, `/v2/order`, `PATCH`, `DELETE`, clôture, champs `itemId`, `type`, `rank`, `perTrade`. |
| 3 | **API scan et limites** | Endpoints d'ordres et de statistiques, limite 3 req/s, `429`/`509`, échelonnement du scanner. |
| 4 | **Stratégies de trading** | Achat-revente sous la médiane, arbitrage d'ensembles, montée en rang, Baro/ducats, sous-cote de 1 p, profit par échange. |
| 5 | **Économie Warframe** | Liquidité des catégories, repère 10 ducats ≈ 1 p, taxes en crédits, 21 exemplaires pour un arcane rang 5, calendrier Baro. |
| 6 | **Sécurité et outils tiers** | API v1 dépréciée, aucun mot de passe stocké, jeton local exclu de l'export, écritures limitées à Warframe Market. |
| 7 | **Modèle de trading** | `trading/traderModel.ts` : `evaluateFlip`, `computeSetArbitrage`, `computeRankMargin`, `evaluateDucats`, prix conseillés, synthèse du journal, faits vérifiés (24 tests). |
| 8 | **Connexion Warframe Market** | `marketAuth.ts` : connexion, profil, annonces, erreurs françaises, identifiant d'appareil (17 tests). |
| 9 | **Réseau HTTP** | `http.ts`, proxy Vite et `api.rs` : méthodes d'écriture, corps JSON, `Authorization`, en-têtes de réponse, aucun cache pour l'authentifié (3 tests Rust ajoutés). |
| 10 | **Interface compte** | `MarketAccountCard.tsx` : connexion repliable, profil, mes annonces, clôture, suppression, session expirée. |
| 11 | **Calculateur, journal et guide** | `ProfitCalculator.tsx`, `TradeJournal.tsx`, `TradingCoach.tsx`. |
| 12 | **Scanner et analyses** | `OpportunityScanner.tsx` (8 objets, une requête toutes les 500 ms), `TradeInsights.tsx` (ensemble, rang, ducats). |
| 13 | **Publication d'annonce** | `OrderTicket.tsx` : vente/achat, prix conseillé, rang, lot, total et taxe, invalidation des annonces. |

### Équipe enrichissement : 12 experts du marché (27 décembre 2026)

Pour le Ducanator et les outils d'enrichissement de l'onglet Marché, six experts ont d'abord vérifié les règles et les API, puis six agents ont implémenté et testé les modules :

| # | Expert | Apport |
| --- | --- | --- |
| 1 | **Règles ducats et Baro** | Valeurs 15/25/45/65/100 ducats lues dans l'API, calendrier Baro (48 h toutes les deux semaines), acheter pendant la visite et revendre après. |
| 2 | **API ordres récents** | Contrat de `GET /v2/orders/recent` (500 ordres max, 4 h, joueurs en ligne), absence de slug (jointure par `itemId`), `?limit=` ignoré. |
| 3 | **Économie des rangs** | Endo et crédits des mods (base × (2^r − 1), bases 10/20/30/40 et 483/966/1 449/1 932), Primé rang 10 = 40 920 Endo et 1 976 436 crédits, 21 copies pour un arcane rang 5, aucun coût Endo/crédits pour un arcane. |
| 4 | **Plan platine** | Échanges par jour = rang de maîtrise (reset 00:00 UTC), 6 objets par côté, 2 échanges par achat-revente, simulation avec capital réinvesti et plafond journalier. |
| 5 | **Règles des alertes** | Déclenchement sur les meilleurs ordres en ligne (`/v2/orders/item/{slug}/top`), alerte locale vérifiée seulement quand l'application est ouverte. |
| 6 | **Pièces Prime et Baro** | Repère 10 ducats par platine mais ratios réels de 3 à 22 d/p selon les annonces, mods Primés Baro à 280–400 ducats. |
| 7 | **Modèle ducats** | `trading/ducatModel.ts` : `evaluateDucatRatio`, `convertDucats`, `planDucatGoal`, `rankDucatDeals`, `buildMarketPulse` (34 tests). |
| 8 | **Ducanator** | `trading/Ducanator.tsx` : convertisseur bidirectionnel, seuil réglable 5–20, objectif ducats, repères 15/25/45/65/100. |
| 9 | **Bonnes affaires ducats** | `trading/DucatDeals.tsx` : ventes en ligne des 4 h classées par ducats par platine, lot, message `/w` copiable. |
| 10 | **Alertes de prix — interface** | `PriceAlertButton.tsx` (fiche objet) et `trading/PriceAlerts.tsx` (suivi, cible atteinte, suppression). |
| 11 | **Objectif platine et montée en rang** | `trading/plannerModel.ts` (28 tests), `PlatinumPlanner.tsx`, `RankupCalculator.tsx`. |
| 12 | **Baro et radar** | `trading/BaroPlanner.tsx` (worldstate, compte à rebours, stock) et `trading/MarketPulse.tsx` (pression d'achat, demande forte). |

### Équipe gestionnaire d'annonces : 3 experts (27 décembre 2026)

| # | Expert | Apport |
| --- | --- | --- |
| 1 | **Règles Warframe Market** | Vérification des règles officielles : automatisation et bots = zone grise révocable, 3 req/s, 3 annonces visibles maximum par objet à des prix différents, `User-Agent` identifiable. D'où le choix d'un gestionnaire sans aucune écriture automatique ni périodique. |
| 2 | **Modèle et exécution** | `trading/autoTraderModel.ts` (cibles achat = meilleur acheteur + 1 p, vente = sous le vendeur le plus bas plafonnée à la médiane 48 h, exclusion des propres ordres, plafond de 3 visibles, annonces masquées bloquées, rang strict) et `trading/autoTraderRunner.ts` (écriture séquentielle toutes les 700 ms, annulation, arrêt sur 401/429/509) — 28 tests. |
| 3 | **Interface et sécurité** | `trading/AutoTrader.tsx` : badge « Sans bot », encart de sécurité, analyse échelonnée 500 ms, auto lecture seule 2 min, cases et tri, confirmation explicite avant envoi, progression, bouton Arrêter et bilan. |

### Équipe inventaire : 10 experts (27 décembre 2026)

Pour l'inventaire enrichi, dix agents experts ont travaillé en parallèle : six pour vérifier les sources, les données et les risques, puis quatre pour implémenter le modèle, l'import et les interfaces. Aucun n'utilise d'accès au jeu, de lecture mémoire, de journal du jeu, d'identifiant Digital Extremes ou d'outil tiers.

| # | Expert | Apport |
| --- | --- | --- |
| 1 | **Sources d'inventaire** | Vérification des API publiques et des fichiers locaux : aucune source ne donne l'inventaire d'un compte, même jeu ouvert ; `EE.log` ne le contient pas ; export RGPD manuel et incertain. |
| 2 | **Catalogue WFCD** | Données de drop (`warframe-drop-data`, branche `gh-pages`, ~2,6 Mo), 840 reliques, `Relics.json` (9,27 Mo) écarté, correspondance avec le catalogue Warframe Market. |
| 3 | **Audit Inventaire/Forge** | Relecture de l'existant : stock `inventory`, plafond de 5 000 entrées, compatibilité Forge, onglets et accessibilité. |
| 4 | **Expert reliques** | Raffinements et coûts 25/50/100 traces, plafond 100 + 50 × MR, valeur en ducats, chances par escouade (1 à 4), essais pour 90 %, récompenses ciblées. |
| 5 | **Sécurité import** | Format JSON/CSV, limite 1 Mo et 5 000 entrées, quantités bornées, aperçu obligatoire, aucun secret lu ni exporté, annonces d'achat ignorées. |
| 6 | **Audit UX** | Navigation à six onglets, synthèse, filtres, recherche, états vides et erreurs, responsive 390–1600 px. |
| 7 | **Modèle d'inventaire** | `inventoryModel.ts` : catalogue de reliques, planificateur, pièces et ensembles Prime (multiplicités), mods et arcanes, devises, synthèse (29 tests). |
| 8 | **Import et stockage** | `inventoryImport.ts`, `ImportTab.tsx`, `applyInventory` : CSV/JSON collé ou fichier, aperçu, compléter/remplacer, export CSV protégé contre les formules, annonces de vente Warframe Market (complément uniquement), `subtype` des reliques, plafonds, migration des anciennes clés Prime (30 tests). |
| 9 | **Interface Reliques** | `RelicsTab.tsx` : stock par raffinement, filtres par palier et voûtées, valeur moyenne, fiche et planificateur de chances et de traces, reliques non raffinables. |
| 10 | **Prime, mods et devises** | `PrimeTab.tsx`, `ModsArcanesTab.tsx`, `CurrencyCard.tsx` : complétion des 166 ensembles, 605 pièces, recherche, copies, 8 devises dont Aya Royal. |

### Panel de revue : 24 experts (27 décembre 2026)

Un panel de **24 experts** a audité l'application puis relu les corrections : **18 experts auditeurs** (expérience, accessibilité, mobile, performance, données Warframe, sécurité de l'import, persistance, tests, architecture, copie française, Tauri et réseau, trading préservé, reliques, Prime/mods/devises, documentation, multilingue, erreurs hors-ligne, valeur produit) et **6 relecteurs** du diff (logique, sécurité, accessibilité/UX, non-régression trading, tests, documentation).

À noter : lancer 1 000 agents simultanés n'est pas possible dans cet environnement. Le panel réel est de 24 experts ; chaque audit a rendu ses constats, les corrections prioritaires ont été appliquées et les propositions différées sont justifiées dans le rapport.

Rapport complet : [docs/RAPPORT_PANEL_EXPERTS.md](docs/RAPPORT_PANEL_EXPERTS.md).

### Panel de revue : toute l'application — 17 experts (28 décembre 2026)

Un second panel de **17 experts** a audité toute l'application (Monde et fissures, Tableau de bord, Arsenal, Forge et Progression, Marché et Trading, Superposition, Store et persistance, Réseau et Tauri, Interface et accessibilité, Paramètres et santé, Tests, documentation et CI, qualité transverse) puis relu les corrections : **12 auditeurs** en lecture seule et **5 relecteurs** du diff (logique, marché, store/réseau, interface/docs, tests).

Là encore, lancer 1 000 agents simultanés n'est pas possible : le panel réel est de 17 experts. Les corrections sont appliquées, les points non vérifiés (interface non vue, Tauri/Windows non exécuté, compte Warframe Market réel absent) sont listés dans le rapport.

Rapport complet : [docs/RAPPORT_PANEL_EXPERTS_APPLICATION.md](docs/RAPPORT_PANEL_EXPERTS_APPLICATION.md).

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
│   │   ├── market/             # Page Marché, fiche, compte, trading, ordres, veille
│   │   ├── arsenal/            # Page Arsenal, cartes, fiche, modèle
│   │   ├── inventory/          # Inventaire : 6 onglets, reliques, Prime, mods/arcanes, devises, import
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
├── tests/                      # Tests Vitest complémentaires (fissures, tableau de bord, marché, trading, gestionnaire d'annonces, ducats, planificateur, forge, progression, inventaire, import)
└── docs/
    ├── ARCHITECTURE.md
    ├── API.md
    ├── USER_GUIDE.md
    ├── RAPPORT_PANEL_EXPERTS.md # Rapport du panel de 24 experts (18 auditeurs + 6 relecteurs)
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
- **Warframe Market** fournit ses API sous ses propres règles d'utilisation ; TennoAtlas respecte des intervalles de rafraîchissement raisonnables. La connexion et la gestion des annonces se font uniquement à la demande de l'utilisateur, via les endpoints officiels ; le gestionnaire d'annonces n'écrit qu'après confirmation explicite, sans boucle automatique. Aucun message n'est envoyé et aucun échange n'est automatisé. La connexion tierce repose sur l'API v1 héritée, qui peut évoluer ou être retirée par Warframe Market.

Bon jeu, Tenno.
