# API et données utilisées par TennoAtlas

Ce document recense les endpoints réellement appelés par le code, leurs en-têtes, leurs formats et les pièges connus. Les contrats ont été vérifiés sur les API publiques les **26 et 27 décembre 2026**. Les API tierces évoluent : en cas d'écart, le code fait foi (`src/features/*`, `src/lib/http.ts`).

## 1. Sources et hôtes autorisés

| Source | Base | Rôle | Préfixe proxy navigateur |
| --- | --- | --- | --- |
| WarframeStatus (WFCD) | `https://api.warframestat.us` | Worldstate, warframes, armes, heartbeat, actualités | `/wf-api` |
| Warframe Market | `https://api.warframe.market` | Catalogue, fiches, ordres, statistiques, versions, connexion et annonces du compte (dont import des annonces de vente dans l'inventaire) | `/wf-market` |
| WFCD `warframe-items` via jsDelivr | `https://cdn.jsdelivr.net` | Ressources `Resources.json`, version du paquet | `/wf-gh` |
| WFCD `warframe-drop-data` via jsDelivr | `https://cdn.jsdelivr.net` | Reliques `data/relics.json` (branche `gh-pages`) : récompenses, raretés, chances | `/wf-gh` |
| CDN images WarframeStatus | `https://cdn.warframestat.us` | Images des warframes, armes, aptitudes, récompenses | direct |
| CDN images Warframe Market | `https://warframe.market/static/assets/` | Vignettes des objets du marché | `/wf-assets` en navigateur ; direct en bureau |

Tout autre hôte est refusé par `src/lib/http.ts` et par `src-tauri/src/api.rs`. En mode bureau, seules les URL HTTPS sans identifiants intégrés, sur le port 443, sont acceptées. Les méthodes d'écriture (`POST`, `PUT`, `PATCH`, `DELETE`) sont réservées à `api.warframe.market` et ne sont jamais mises en cache.

## 2. WarframeStatus (WFCD)

### Worldstate

```http
GET https://api.warframestat.us/{pc|ps4|xb1|swi}/?language={fr|en}
```

- **En-têtes** : aucun en-tête particulier n'est requis ; `Accept: application/json` par défaut.
- **Cache** : TTL Rust 45 s ; TanStack Query `staleTime` 30 s ; refetch toutes les `max(15, refreshSeconds)` secondes, en arrière-plan et au focus, et plus tôt à l'expiration d'un cycle planétaire (puis toutes les 8 s pendant 3 min maximum si l'API sert encore un cycle expiré, ce qui évite un affichage bloqué sur « 0:00 »).
- **Clé React Query** : `['worldstate', platform, language]`.
- **Taille observée** : environ 200 Ko pour `pc`.
- **Champs principaux du payload** : `timestamp`, `earthCycle`, `cetusCycle`, `vallisCycle`, `cambionCycle`, `zarimanCycle`, `duviriCycle`, `fissures[]`, `voidTrader` (Baro Ki'Teer), `vaultTrader` (Varzia), `sortie`, `archonHunt`, `arbitration`, `steelPath`, `archimedeas[]`, `descendia`, `alerts[]`, `invasions[]`, `events[]`, `dailyDeals[]`, `nightwave`, `news[]`, `simaris`, `syndicateMissions[]`, `calendar`, `kinepage`.

Structure utile :

- **Cycle** : `{ id?, activation?, expiry?, state, isDay?, isWarm?, isCorpus?, isCetus?, timeLeft?, choices? }`. Les états du worldstate sont en anglais (`day`, `night`, `warm`, `cold`, `fass`, `vome`, `corpus`, `grineer`, `joy`, `anger`, `envy`, `sorrow`, `fear`). L'interface les traduit et calcule les chronos à partir de `expiry` et `activation` (les dates sentinelles `1970` ou `+275760` sont ignorées).
- **Fissure** : `{ id, activation, expiry, node, missionType, missionTypeKey?, enemy?, tier, tierNum?, isHard?, isStorm? }`. `isHard` correspond au Tranchant d'Acier ; `isStorm` aux fissures Tempête.
- **Voyageur** : `{ character?, location?, activation, expiry, inventory?: [{ item, ducats?, credits? }] }`. Un voyageur est « en visite » entre `activation` et `expiry`, « en approche » avant `activation`.
- **Sortie / Chasse Archon** : `{ boss?, faction?, activation, expiry, variants?: [{ missionType, modifier, modifierDescription, node }], missions?: [{ node, type, faction, … }] }`.
- **Arbitrage** : `{ node, type, enemy, activation?, expiry?, expired? }`. Les entrées expirées avec dates sentinelles doivent être traitées comme indisponibles.
- **Steel Path** : `{ activation, expiry, remaining, currentReward: { name, cost }, rotation[], evergreens[] }`.
- **Nightwave** : `{ season, tag, activation, expiry, activeChallenges: [{ title, desc, expiry, reputation, isDaily, isElite }] }`.
- **Invasions** : `{ id, node, desc, completion?, attacker: { faction, reward }, defender: { faction, reward } }`.
- **Alertes** : `{ id, expiry?, mission: { description, node, type, faction, reward } }`.
- **Archimédéas** : `archimedeas[]` avec `type`, `missions[]` (faction, missionType, deviation, risks[]).
- **Offres du jour** : `dailyDeals[]` `{ item, expiry, originalPrice, salePrice, discount, sold, total }`.
- **Actualités** : `news[]` `{ message, link, imageLink, date, translations }`.

> **Redirection des plateformes** : vérifié le 26/12/2026, `GET /ps4/`, `/xb1/` et `/swi/` répondent `301 Moved Permanently` avec `Location: /pc/?language=…` (les données mondiales sont partagées). Le proxy Vite et le client Rust suivent cette redirection ; Rust limite les sauts à 3 et n'accepte chaque cible que si elle reste en HTTPS sur un hôte autorisé, port 443. Voir [Pièges connus](#7-pièges-connus).

### Warframes et armes

```http
GET https://api.warframestat.us/warframes/?language=fr&only=<champs>
GET https://api.warframestat.us/weapons/?language=fr&only=<champs>
```

- **Cache** : TTL Rust 86 400 s (24 h) ; `staleTime` 10 min côté interface ; `gcTime` 45 min.
- **Clés React Query** : `['arsenal', 'warframes', language]`, `['arsenal', 'weapons', language]`.
- **Sélection de champs** : le paramètre `only=` réduit la réponse par rapport au JSON complet, mais les composants et leurs drops ajoutent du volume (environ 1,7 Mo pour les Warframes et 7,7 Mo pour les armes en français). La liste exacte est définie dans `src/features/arsenal/arsenalModel.ts` (`WARFRAME_FIELDS` et `WEAPON_FIELDS`). Champs principaux : `uniqueName`, `name`, `description`, `masteryReq`, `imageName`, `isPrime`, `vaulted`, `masterable`, `components`, `polarities`, `introduced`, `releaseDate` ; pour les Warframes : `health`, `shield`, `armor`, `power`, `sprintSpeed`, `passiveDescription`, `abilities[]`, `aura` ; pour les armes : `type`, `category`, `damage`, `criticalChance`, `criticalMultiplier`, `procChance`, `fireRate`, `magazineSize`, `reloadTime`, `accuracy`, `trigger`, `disposition`, `buildPrice`, `buildTime`, `skipBuildTimePrice`, `maxLevelCap`.
- **Volumes observés (27/12/2026)** : 128 Warframes (Archwings inclus ; 125 avec composants, 1 non maîtrisable) et 644 armes (552 avec composants, 34 non maîtrisables, 52 avec `maxLevelCap: 40`). Les 677 objets qui exposent des composants forment les recettes de la Forge.
- **Pièges de forme** :
  - `damage` est un objet (`{ total, impact, puncture, slash, heat, cold, … }`) ; `totalDamage` existe aussi comme champ séparé. Les armes de mêlée ou exotiques peuvent différer.
  - `aura` et `polarities` peuvent être des chaînes ou des tableaux (cas observé : Jade renvoie `aura: ["aura", "vazarin"]`). Le modèle normalise ces valeurs.
  - `introduced` peut être un objet `{ name, date }` ou une chaîne.
  - `abilities[].imageName` permet de charger l'image d'aptitude via `warframeImageUrl`.
  - `components[]` (recettes) : `{ uniqueName, name, description?, imageName?, itemCount, category?, type?, drops?: [{ location, type, chance, rarity, uniqueName? }] }`. Les noms de ressources sont en anglais même avec `language=fr` (« Orokin Cell », « Alloy Plate »…). `buildPrice` est en crédits, `buildTime` en secondes, `skipBuildTimePrice` en platine. `maxLevelCap` vaut 40 pour les armes surclassées (Kuva, Tenet, Coda…) et est absent pour les autres (plafond 30).
  - Un objet avec `masterable: false` est exclu du calcul de maîtrise. Les composants d'armes (ex. Furis ×2 pour Afuris, catégorie `Components`) sont des pièces consommables ; les blueprints sont consommables (un par exemplaire fabriqué, voir [Ressources WFCD](#4-ressources-wfcd)).

### Santé

```http
GET https://api.warframestat.us/heartbeat
```

Réponse attendue : `{ "message": "Success", "code": 200 }`. Utilisé par `Paramètres → Connexions & API` avec `ttlSeconds: 0` (pas de cache).

## 3. Warframe Market

En-têtes communs aux requêtes dépendant de la langue :

```http
Accept: application/json
Language: fr
```

Langues acceptées par l'API : `ko`, `ru`, `de`, `fr`, `pt`, `zh-hans`, `zh-hant`, `es`, `it`, `pl`, `uk`, `tr`, `ja`, `en`. TennoAtlas propose `fr` et `en`.

Enveloppe v2 : `{ "apiVersion": "…", "data": <charge utile>, "error": null }`. Le helper `unwrapV2` lève une erreur si `error` est présent ou si `data` manque. L'API v1 renvoie `{ "payload": … }`.

### Catalogue

```http
GET https://api.warframe.market/v2/items
Language: fr
```

- **Contenu** : ~4 005 objets (`MarketCatalogItem`) : `id`, `slug`, `gameRef`, `tags[]`, `ducats`, `i18n.{fr,en,…}.{name, icon, thumb, description?, wikiLink?}`, et selon les objets `maxRank`, `bulkTradable`. La liste `/v2/items` **n'expose pas `rarity`** : la rareté d'un mod ou d'un arcane est portée par un tag (`common`, `uncommon`, `rare`, `legendary`) ; la fiche `/v2/item/{slug}` renvoie bien `rarity`.
- **Cache** : TTL Rust 3 600 s ; `staleTime` 10 min ; `gcTime` 45 min.
- **Clé React Query** : `['market', 'items', language]`.
- **Usage** : recherche locale (nom localisé, nom anglais, slug, normalisation sans accents), filtres par catégorie dérivés des tags, sélection vedette (`ash_prime_set`, `wisp_prime_set`, `arcane_energize`, `primed_continuity`, `nikana_prime_set` lorsqu'ils existent).

### Fiche objet

```http
GET https://api.warframe.market/v2/item/{slug}
Language: fr
```

- **Contenu** : `id`, `slug`, `tags[]`, `setRoot?`, `setParts?`, `ducats?`, `reqMasteryRank?`, `tradingTax?`, `tradable?`, `i18n`, `maxRank?`, `rarity?`.
- **Cache** : TTL 1 800 s ; `staleTime` 5 min.
- **Clé React Query** : `['market', 'item', slug, language]`.

### Meilleurs ordres

```http
GET https://api.warframe.market/v2/orders/item/{slug}/top
GET https://api.warframe.market/v2/orders/item/{slug}/top?rank={N}
Language: fr
Accept: application/json
```

- **Contenu** : `data.sell[]` (jusqu'à 5 offres de vente en ligne, les moins chères) et `data.buy[]` (jusqu'à 5 offres d'achat en ligne, les plus élevées). Chaque ordre : `id`, `type` (`sell`/`buy`), `platinum`, `quantity`, `perTrade?`, `rank?`, `visible?`, `createdAt?`, `updatedAt?`, `itemId?`, `user: { ingameName, slug?, reputation?, platform?, crossplay?, locale?, status?, lastSeen?, activity? }`.
- **Cache** : TTL 30 s ; `staleTime` 20 s ; `refetchInterval` 60 s (surchargeable pour la veille).
- **Clés React Query** : `['market', 'top', slug, rank|'any']`. La veille marché utilise la même fabrique (`marketKeys.top`).
- **Filtre de rang** : pour les mods et arcanes ayant un `maxRank > 0`, le rang sélectionné est transmis dans `?rank=N` ; sinon les prix de rangs différents seraient mélangés. Le meilleur prix de vente est le minimum de `sell`, le meilleur prix d'achat le maximum de `buy` (l'interface retrie par sécurité).
- **Messages `/w`** : construits localement à partir du nom du vendeur/acheteur, du nom d'objet assaini et du prix (`buildBuyWhisper`, `buildSellWhisper`) ; aucun message n'est envoyé automatiquement.

### Annonces récentes

```http
GET https://api.warframe.market/v2/orders/recent
Language: fr
Accept: application/json
```

- **Contenu** : jusqu'à 500 ordres récemment publiés ou mis à jour (fenêtre d'environ 4 h), joueurs en ligne uniquement. Chaque ordre : `id`, `type`, `platinum`, `quantity`, `perTrade?`, `rank?`, `visible?`, `itemId`, `createdAt?`, `updatedAt?`, `user`. **Aucun slug** : la jointure avec le catalogue `/v2/items` se fait par `itemId`. Le paramètre `?limit=` est ignoré.
- **Vérifié le 27/12/2026** : 335 ordres reçus, dont 135 avec `ducats > 0` (tous Prime). Exemples : Quassus Prime Blade 100 ducats à 10 p, Alternox Prime Stock 100 ducats à 9 p, Cedo Prime Barrel 45 ducats à 4 p.
- **Cache** : TTL 60 s ; `staleTime` 60 s ; `refetchInterval` 120 s ; retry 1.
- **Clé React Query** : `['market', 'recent', language]`.
- **Usage** : une seule requête alimente deux outils. `rankDucatDeals()` (bonnes affaires ducats) garde les ordres `sell` visibles dont l'objet a `ducats > 0` et dont les tags ne contiennent aucun de `set`, `relic`, `mod`, `arcane_enhancement`, `arcane_helmet`, `skin` ; ratio = `ducats × perTrade / platinum`, déduplication par objet. `buildMarketPulse()` (radar du marché) agrège les ordres `buy` et `sell` par objet **et par rang** (`rank` de l'ordre ; `null` pour un objet sans rang) : un mod ou un arcane se négocie à un rang précis, chaque rang forme donc sa propre ligne. Pression = `buyQuantity / (buyQuantity + sellQuantity)`, demande forte ≥ 0,65, offre forte ≤ 0,35 ; au moins 2 ordres par ligne. Les prix affichés sont par unité (`platinum / perTrade`).

### Statistiques (API v1)

```http
GET https://api.warframe.market/v1/items/{slug}/statistics
Language: fr
```

- **Contenu** : `payload.statistics_closed['48hours'][]` et `['90days'][]`, `payload.statistics_live['48hours'][]` et `['90days'][]`. Points : `datetime`, `volume`, `min_price`, `max_price`, `open_price?`, `closed_price?`, `avg_price?`, `wa_price?`, `median?`, `moving_avg?`, `order_type?`, `mod_rank?`.
- **Cache** : TTL 300 s ; `staleTime` 5 min ; pas de retry.
- **Clé React Query** : `['market', 'stats', slug]`.
- **Rang** : le paramètre `?rank=N` est ignoré par l'API (vérifié le 27/12/2026 : `primed_continuity` renvoie les mêmes points avec ou sans `?rank=`). Chaque point d'un mod ou d'un arcane porte `mod_rank` (ex. rang 0 : médiane 34 p ; rang 10 : médiane 92 p) ; les objets sans rang n'en ont pas.
- **Usage** : graphique SVG 48 h et synthèse (dernier prix médian, moyenne, volume, min/max). Les points sans prix exploitable sont ignorés ; le dernier point sert de médiane affichée. `summarizeMarketStats(stats, rank)` filtre les points sur `mod_rank` quand un rang est fourni (les points sans `mod_rank` sont exclus) : la fiche, le scanner et les alertes utilisent ainsi la médiane et la courbe du rang affiché.

### Versions

```http
GET https://api.warframe.market/v2/versions
```

Réponse : `{ apiVersion, data: { id, apps, collections, … } }`. Utilisé par la santé API (`ttlSeconds: 0`).

### Connexion du compte (API v1 héritée)

```http
POST https://api.warframe.market/v1/auth/signin
Accept: application/json
Content-Type: application/json
Authorization: JWT

{ "auth_type": "header", "email": "…", "password": "…", "device_id": "…" }
```

- **Pourquoi v1** : l'API v2 réserve `POST /v2/auth/signin` aux applications first-party (Firebase App Check) et OAuth 2.0 n'est pas encore ouvert aux tiers. Warframe Market indique que les intégrations tierces doivent encore utiliser le flux d'autorisation v1, déprécié et non documenté. Ce point peut casser sans préavis.
- **Réponse** : le jeton JWT est renvoyé dans l'en-tête de réponse `Authorization` (`JWT <jeton>`), pas dans le corps. `parseAuthToken()` retire le préfixe et valide les trois segments. Un repli lit `payload.token`, `data.token` ou `accessToken` si présents.
- **Identifiant d'appareil** : UUID stable stocké dans `localStorage` sous `tennoatlas:device-id` ; il n'identifie pas l'utilisateur.
- **Mot de passe** : envoyé uniquement dans cette requête, jamais stocké, jamais journalisé, jamais exporté. Les comptes créés via Steam ou Discord doivent d'abord ajouter un mot de passe dans les paramètres Warframe Market.
- **Session** : le jeton est conservé localement dans Zustand (`marketSession`, avec le profil et la date d'enregistrement) pour éviter de redemander le mot de passe. Il n'est pas inclus dans l'export JSON. `signOutMarket()` appelle `GET /v1/auth/signout` (au mieux) puis efface la session. En cas de `401`, l'interface invite à se reconnecter.
- **En-tête des requêtes suivantes** : `Authorization: Bearer <jeton>`.
- **Vérifié le 27/12/2026** : `GET /v2/me` sans jeton renvoie `401` à travers le proxy Vite ; `POST /v1/auth/signin` n'a pas été testé avec un compte réel dans cet environnement.

### Profil et annonces du compte (API v2)

| Opération | Requête | Corps / réponse |
| --- | --- | --- |
| Profil | `GET /v2/me` | `{ data: UserPrivate }` avec `ingameName`, `reputation`, `platform`, `status`, `avatar`… |
| Mes annonces | `GET /v2/orders/my` | `{ data: Order[] }` (visibles et masquées) |
| Publier | `POST /v2/order` | `{ itemId, type: 'sell'\|'buy', platinum, quantity, visible, rank?, perTrade? }` → `{ data: Order }` |
| Modifier | `PATCH /v2/order/{id}` | Champs modifiables : `platinum`, `quantity`, `visible`, `rank`, `perTrade`… |
| Supprimer | `DELETE /v2/order/{id}` | 200–204 |
| Clôturer | `POST /v2/order/{id}/close` | `{ quantity }` ; une clôture complète supprime l'annonce |
| Déconnexion | `GET /v1/auth/signout` | Au mieux ; le jeton local est effacé dans tous les cas |

- **Contraintes de création** : `itemId` (identifiant catalogue, pas le slug), `type`, `platinum` (1–900 000), `quantity` (1–9 999), `visible` (défaut `true` côté TennoAtlas), `rank` pour les objets classés, `perTrade` (1–6, doit diviser `quantity`) pour les objets vendus par lots (`bulkTradable`). TennoAtlas envoie `perTrade: 1` pour ces objets.
- **Limites** : 3 requêtes par seconde ; 3 annonces visibles maximum par objet (à des prix différents). Aucun message, aucune automatisation de trade : l'utilisateur publie et gère lui-même ses annonces.
- **UI** : `MarketAccountCard.tsx` (connexion, profil, liste « Mes annonces », clôture, suppression), `OrderTicket.tsx` (publication depuis une fiche objet), `trading/AutoTrader.tsx` (gestionnaire d'annonces), `marketAuth.ts` (appels et validation).

### Import des annonces de vente dans l'inventaire

- **Requête** : `GET /v2/orders/my` avec `Authorization: Bearer <jeton>`, déclenchée **une seule fois** par clic sur « Lire mes annonces de vente » dans l'onglet Inventaire → Import. Aucune écriture, aucune lecture périodique.
- **Règle de possession** : chaque annonce `sell` indique au moins la quantité listée (annonces visibles ou masquées) ; c'est une **possession minimale estimée**, jamais une preuve ni l'inventaire complet. Les annonces `buy` sont ignorées, et un type ou une quantité explicite invalide fait rejeter l'annonce.
- **Résolution** (`buildMarketOrderImport()` dans `inventoryImport.ts`) : objet du catalogue par `itemId` ; relique → clé `relic:<slug>:<raffinement>` avec le raffinement lu dans `subtype` (`intact`, `exceptional`, `flawless`, `radiant`) ; ensemble Prime → éclaté en pièces via `resolvePrimeSetPartSlugs()` avec les multiplicités (par exemple 2 lames et 2 manches) ; mod ou arcane → quantité de copies, tous rangs confondus ; riven ou objet hors périmètre → `skippedOutOfScope` ; objet inconnu, hors lookup, relique sans `subtype` reconnu ou nouvelle clé au-delà de 5 000 entrées → `skippedUnknown`.
- **Aperçu** : l'utilisateur voit les lignes « objet actuel → final » avant d'appliquer, en mode **compléter** uniquement (maximum par clé) : les annonces de vente ne peuvent pas remplacer l'inventaire. Le jeton reste local et n'est jamais inclus dans l'aperçu ni dans l'export CSV.

### Gestionnaire d'annonces (sans bot)

- **Règles officielles** : la limite publique est de 3 requêtes par seconde ; un `User-Agent` identifiable est demandé (le proxy Vite et Rust imposent `TennoAtlas/0.0.2 (compagnon communautaire Warframe)`) ; l'automatisation et les bots de trading sont une « zone grise » pouvant être restreinte sans préavis ([Rules](https://docs.warframe.market/docs/rules/overview), [ToS §11](https://warframe.market/tos)). TennoAtlas n'exécute donc aucune écriture automatique ni périodique.
- **Lecture** : le gestionnaire analyse 8 objets (vedettes, veille, ensembles Prime populaires) avec les mêmes clés `top` et `stats` que le scanner. L'activation initiale et les actualisations sont strictement séquentielles : une requête toutes les 500 ms au premier scan, 600 ms pour « Actualiser » et pour l'auto (lecture seule toutes les 120 s, uniquement quand l'onglet est visible). `GET /v2/orders/my` est relu avant chaque cycle.
- **Conseils** (`autoTraderModel.ts`) : pour chaque objet au rang max, les propres ordres sont exclus des prix concurrents (par identifiant et par pseudo). Achat cible = meilleur acheteur + 1 p ; vente cible = min(vendeur le plus bas − 1 p, médiane 48 h), dans la limite de 1 à 900 000 p. Marge positive obligatoire. Classement par marge (ROI), profit ou score.
- **Plans** : les actions sont `create`, `update`, `unchanged` ou `blocked`. Au plus 3 annonces visibles par objet, tous types et rangs confondus ; une annonce masquée n'est jamais réactivée ni modifiée ; les annonces d'un autre rang ne sont jamais touchées. Les créations envoient `rank` pour un objet classé et `perTrade: 1` pour un objet vendu par lots ; les modifications n'envoient que `{ platinum }`.
- **Écritures** (`autoTraderRunner.ts`) : uniquement après clic sur « Mettre à jour N annonces » puis confirmation explicite. Envoi séquentiel, une écriture toutes les 700 ms (1,43 req/s), sans parallélisme ni relance. Arrêt immédiat sans retry sur 401 (session expirée), 429 et 509 ; bouton « Arrêter » via `AbortSignal`. Une erreur isolée sur une annonce est signalée et le lot continue. Aucun message `/w`, aucun échange dans Warframe.
- **UI** : `trading/AutoTrader.tsx` (choix des objets et du sens achat/vente, tri, confirmation, progression et bilan).

### Lien externe

`https://warframe.market/items/{slug}` et `https://warframe.market/profile/{slug}` sont ouverts dans le navigateur système via `openExternal`. Aucun message `/w` n'est envoyé et aucun échange n'est automatisé.

## 4. Ressources WFCD

```http
GET https://cdn.jsdelivr.net/gh/WFCD/warframe-items@master/data/json/Resources.json
```

- **Taille** : ~257 entrées, ~300 Ko.
- **Cache** : TTL 86 400 s ; `staleTime` et `gcTime` 24 h ; clé React Query `['foundry', 'resources']` ; chargé par les pages Inventaire et Forge.
- **Structure utile** : `uniqueName`, `name`, `description`, `type` (`Resource`, `Gem`, `Equipment Adapter`…), `imageName`, `category`, `tradable`, `masterable`, et selon les entrées `components[]`, `buildPrice`, `buildTime`, `buildQuantity`.
- **Usage** : `buildInventoryCatalog()` fusionne ces entrées avec les composants de toutes les recettes (Warframes et armes) pour former le catalogue d'inventaire (≈ 1 885 entrées en données live). Les ressources communes (Alloy Plate, Salvage, Orokin Cell, Neurodes, Polymer Bundle…) ne figurent pas dans `Resources.json` : elles viennent des composants de recettes. Le compteur `usedIn` indique le nombre de recettes qui utilisent chaque élément.
- **Limite** : les sous-recettes des pièces (Châssis, Neuroptics, Canon, Crosse, etc.) ne sont pas fournies par WFCD ; ces pièces sont simplement des composants à déclarer dans le stock.

### Reliques — `warframe-drop-data`

```http
GET https://cdn.jsdelivr.net/gh/WFCD/warframe-drop-data@gh-pages/data/relics.json
```

- **Taille** : ~2,6 Mo (fichier unique, pas `Relics.json` de `warframe-items` qui pèse ~9,27 Mo et n'est pas chargé).
- **Cache** : TTL 86 400 s ; `staleTime` et `gcTime` 24 h ; clé React Query `['inventory', 'relic-catalog', language, marketItems.length, marketUpdatedAt]` (rafraîchie quand le catalogue Market change) ; activé dès que le catalogue Market est chargé. Si le rafraîchissement échoue alors que des reliques sont en cache, l'interface affiche un bandeau d'avertissement et garde les données.
- **Structure utile** : reliques avec `uniqueName`, `name`, `tier`, `relicRewards[]` (rareté `common`/`uncommon`/`rare`, `chance` en pourcentage, `itemName`) ; les noms, icônes et le statut voûté viennent du catalogue Warframe Market. La rareté affichée est déduite des tables de chance par raffinement (WFCD marque « Uncommon » pour les communes comme pour les peu communes).
- **Usage** : `buildRelicCatalog()` produit 840 reliques ; chaque relique expose ses récompenses triées Commun → Peu commun → Rare, leur chance et leur valeur en ducats via le catalogue Market. Requiem Eterna n'a qu'un état (Intacte) et n'est pas raffinable. Les valeurs, chances et coûts en traces du planificateur sont indicatifs.
- **Limite** : la composition des ensembles Prime ne vient pas de cette source ; elle vient de `GET /v2/item/{slug}` (`setParts`) et de `primeSetParts.ts`.

## 5. Santé des API (Paramètres)

| Service | Requête | Critère de succès |
| --- | --- | --- |
| WarframeStatus | `GET https://api.warframestat.us/heartbeat` | `message === "Success"` |
| Warframe Market | `GET https://api.warframe.market/v2/versions` | `apiVersion` présent |
| WFCD · jsDelivr | `GET https://cdn.jsdelivr.net/gh/WFCD/warframe-items@master/package.json` | `version` présent (sinon « CDN accessible ») |

Toutes ces vérifications utilisent `ttlSeconds: 0` pour ne pas masquer une panne avec le cache. La latence mesurée est affichée en millisecondes. Aucune authentification n'est requise.

## 6. Récapitulatif des caches et clés React Query

| Donnée | Clé React Query | TTL Rust | staleTime interface | Rafraîchissement |
| --- | --- | --- | --- | --- |
| Worldstate | `['worldstate', platform, language]` | 45 s | 30 s | `max(15, refreshSeconds)` s, plus tôt à l'expiration d'un cycle ; arrière-plan + focus |
| Catalogue Market | `['market', 'items', language]` | 3 600 s | 10 min | via refetch global / invalidation |
| Fiche objet | `['market', 'item', slug, language]` | 1 800 s | 5 min | via refetch global |
| Meilleurs ordres | `['market', 'top', slug, rank]` (ou `'any'` sans rang) | 30 s | 20 s | 60 s (ou option) |
| Statistiques | `['market', 'stats', slug]` | 300 s | 5 min | via refetch global |
| Annonces récentes | `['market', 'recent', language]` | 60 s | 60 s | 120 s (ou à la demande) |
| Mon profil | `['market', 'me', token]` | 0 (jamais en cache) | 0 | à l'ouverture / refetch |
| Mes annonces | `['market', 'my-orders', token]` | 0 (jamais en cache) | 0 | à l'ouverture, après action, avant chaque actualisation du gestionnaire, ou refetch global |
| Scanner (8 objets) | `marketKeys.top` + `marketKeys.stats` | 30 s / 300 s | 60 s / 10 min | à la demande ; une requête toutes les 500 ms, actualisation séquentielle |
| Gestionnaire d'annonces (8 objets) | `marketKeys.top` + `marketKeys.stats` + `['market', 'my-orders', token]` | 30 s / 300 s / 0 | 60 s / 10 min / 30 s | auto lecture seule toutes les 120 s (onglet visible), requêtes séquentielles 600 ms ; écritures après confirmation uniquement, 700 ms entre chaque |
| Alertes de prix | `marketKeys.top` | 30 s | 30 s | activation échelonnée 700 ms ; vérification auto toutes les 120 s, actualisation séquentielle |
| Warframes | `['arsenal', 'warframes', language]` | 86 400 s | 10 min | via refetch global |
| Armes | `['arsenal', 'weapons', language]` | 86 400 s | 10 min | via refetch global |
| Ressources WFCD | `['foundry', 'resources']` | 86 400 s | 24 h | via refetch global |
| Reliques WFCD + Market | `['inventory', 'relic-catalog', language, marketItems.length, marketUpdatedAt]` | 86 400 s | 24 h | via refetch global / chargement de l'Inventaire |

En mode navigateur, le TTL Rust ne s'applique pas : seuls TanStack Query et le cache HTTP navigateur (réponses `no-store` du proxy) comptent.

## 7. Pièges connus

1. **User-Agent lisible obligatoire pour Warframe Market.** Un appel avec `User-Agent: node` ou sans User-Agent peut recevoir un défi Cloudflare `403`. Le proxy Vite et Rust imposent tous deux `TennoAtlas/0.0.2 (compagnon communautaire Warframe)` et n'acceptent jamais un User-Agent entrant.
2. **Redirections 301 des plateformes non-PC.** WarframeStatus redirige `ps4`, `xb1` et `swi` vers `/pc/`. Le proxy Vite et le client Rust (`Policy::custom`, 3 sauts maximum, cible HTTPS sur liste blanche uniquement) suivent la redirection ; les données renvoyées sont celles de PC.
3. **En-tête `Language` vs paramètre `language`.** WarframeStatus attend `?language=fr` ; Warframe Market attend l'en-tête HTTP `Language: fr` (et conserve `i18n.en` en plus). Les noms doivent être lus dans `i18n[lang]`, avec repli sur `fr` puis `en` puis le slug.
4. **Rang des mods et arcanes.** Sans `?rank=N`, les offres de rangs différents sont mélangées. L'interface propose un sélecteur de rang dès que l'objet expose `maxRank`. Pour les statistiques, l'API v1 ignore `?rank=` : le filtre se fait côté client sur `mod_rank`. La fiche, le scanner et la veille lisent le rang max par défaut ; le radar sépare chaque rang en une ligne distincte.
5. **Worldstate non normalisé.** Les types de mission, factions et nœuds restent souvent en anglais ; les dates de l'arbitrage peuvent être des sentinelles (`1970-01-01`, `+275760-09-13`). Les helpers ignorent ces dates et traduisent les libellés courants.
6. **Champs Warframes polymorphes.** `aura` et `polarities` peuvent être des tableaux ou des chaînes ; `damage` est un objet ; `introduced` peut être un objet ou une chaîne. Ne pas supposer un type unique.
7. **Aucune API d'inventaire de compte.** Il n'existe pas d'API publique Digital Extremes pour l'inventaire ou la maîtrise d'un compte, même quand le jeu est ouvert et le compte connecté. TennoAtlas n'utilise ni lecture mémoire, ni injection, ni overlay/pilote, ni `EE.log`, ni identifiant Digital Extremes, ni outil tiers. La possession et la maîtrise de l'Arsenal, le stock, les reliques, les objets Prime, les mods, les arcanes, les ressources et les devises sont locaux : saisie, fichier JSON/CSV (1 Mo, 5 000 entrées) et annonces de vente Warframe Market (possession minimale estimée, annonces d'achat ignorées). Les objectifs et fabrications sont déclarés à la main.
8. **Écritures limitées et encadrées.** Aucune écriture n'est faite hors de Warframe Market. En mode bureau, la commande `api_fetch` refuse toute méthode autre que GET vers un autre hôte et ne transmet `authorization` qu'à `api.warframe.market`. Les seules écritures sont la connexion (`/v1/auth/signin`, `/v1/auth/signout`) et la gestion des annonces du compte (`/v2/order…`), toujours déclenchées par l'utilisateur. Le gestionnaire d'annonces n'écrit qu'après un clic et une confirmation explicite, une annonce à la fois, sans boucle ni écriture automatique. Aucun message `/w`, aucun achat, aucune vente et aucune interaction avec le client de jeu ne sont automatisés.
9. **Limites de débit.** 3 requêtes par seconde chez Warframe Market (Cloudflare peut répondre `429`, et `509` en cas de connexions simultanées excessives). TennoAtlas mutualise les requêtes (catalogue partagé, cache TTL, veille limitée aux objets suivis), limite le scanner et le gestionnaire à 8 objets avec des requêtes strictement séquentielles (une toutes les 500 ms au scan, 600 ms à l'actualisation, 700 ms entre deux écritures confirmées) et ne parcourt pas les ordres de tout le catalogue. Les alertes sont activées une par une (700 ms) et vérifiées toutes les 120 s. Les bonnes affaires ducats et le radar du marché consomment uniquement `/v2/orders/recent` (une seule requête, cache 60 s). Une interception `429` ou `509` interrompt le lot d'écritures sans relance et affiche un message invitant à réessayer.
10. **Images et CSP.** Les images WarframeStatus (`cdn.warframestat.us`) et les visuels d'aptitudes se chargent directement ; la CSP Tauri autorise ce CDN. En navigateur, les vignettes Warframe Market passent par le proxy same-origin `/wf-assets` (car le CDN direct peut être bloqué par CORP/ORB ou Cloudflare) ; en bureau Tauri, `marketAssetUrl()` renvoie l'URL directe `https://warframe.market/static/assets/…`, autorisée par la CSP. `/wf-assets` ne fait pas partie de `API_UPSTREAMS` et n'est utilisé que par des balises `<img>`. Ajouter un nouveau CDN d'images nécessiterait de mettre à jour `vite.config.ts`, `src/lib/utils.ts` et `src-tauri/tauri.conf.json`.
11. **Évolution des API.** Les endpoints v2 de Warframe Market sont documentés comme antérieurs à la version 1.0 et peuvent changer. Toute modification doit être répercutée dans `marketApi.ts`, les types de `src/lib/types.ts` et ce document.
12. **Ressources communes absentes de `Resources.json`.** `Resources.json` ne contient qu'environ 257 entrées (gemmes, ressources spéciales, adaptateurs…) et pas les ressources de base comme Alloy Plate, Salvage, Orokin Cell ou Neurodes. Ces dernières viennent des `components[]` des recettes ; le catalogue d'inventaire fusionne les deux sources. Les noms de composants restent en anglais.
13. **Reliques et ensembles Prime : données composites.** Les reliques viennent de `warframe-drop-data@gh-pages` (et non `master`) ; les noms, icônes et le statut voûté viennent du catalogue Warframe Market. La rareté affichée est recalculée depuis les tables de chance par raffinement (intacte 25,33/11/2 ; exceptionnelle 23,33/13/4 ; sans défaut 20/17/6 ; radieuse 16,67/20/10), car WFCD marque « Uncommon » pour les communes et certaines rares raffinées. La composition des ensembles Prime est relevée depuis `GET /v2/item/{slug}` (`setParts`) pour 166 ensembles dans `primeSetParts.ts` ; 28 ensembles ont des pièces en double (par exemple Dual Kamas : 2 lames, 1 plan, 2 manches), soit 654 pièces requises, et un nouvel ensemble utilise un repli par préfixe. Les composants de Warframe Prime vendus `…Blueprint` sont canonisés en `…Component` pour la Forge. Les rangs des mods et arcanes ne sont pas suivis (copies uniquement), et les valeurs en ducats, chances et coûts en traces sont indicatifs.
14. **Blueprints et sous-recettes.** Un blueprint de Warframe ou d'arme est consommé : il est requis une fois par unité fabriquée, déduit au lancement et restitué à l'annulation. Les sous-recettes des pièces ne sont pas fournies par WFCD : seules les quantités déclarées dans le stock font foi.
15. **Worldstate temporairement indisponible.** Le 27 décembre 2026, `GET /pc/?language=fr` a répondu `404 { "message": "WorldState Not Found" }` depuis l'environnement de vérification, alors que `/warframes` et `/weapons` répondaient normalement. Le rail « Tactique » affiche alors son état d'erreur avec bouton Réessayer ; les pages Inventaire, Forge et Progression n'utilisent pas le Worldstate.
16. **Connexion tierce sur une API dépréciée.** `POST /v1/auth/signin` est le seul flux utilisable par une application tierce (v2 = first-party + App Check ; OAuth non ouvert). Le jeton v1 a la portée `all` et sa durée de vie n'est pas documentée. Ne stockez jamais le mot de passe, ne journalisez jamais le jeton, et prévenez l'utilisateur que la connexion peut être révoquée ou modifiée par Warframe Market. Un jeton JWT expiré (champ `exp`) n'est pas restauré au rechargement.
17. **En-têtes et corps autorisés.** Le proxy Vite et Rust ne relaient que `accept`, `accept-language`, `language`, `platform`, `crossplay`, `authorization` et `content-type` (JSON uniquement). Dans les deux transports, les méthodes autres que GET sont réservées à Warframe Market (`/wf-market` en Vite, `api.warframe.market` en Rust) et `authorization` n'est transmis qu'à cet hôte (plafonné à 4 096 caractères, corps à 65 536 octets). En Rust, les réponses authentifiées ou non-GET ne sont jamais mises en cache. Le proxy Vite relaie seulement `authorization`, `retry-after` et `x-ratelimit-remaining` ; le client Rust relaie `authorization`, `retry-after` et `content-type`. Une annonce de vente Warframe Market est importée comme possession minimale estimée (« indique au moins ») ; les annonces d'achat et les objets hors périmètre sont ignorés.
