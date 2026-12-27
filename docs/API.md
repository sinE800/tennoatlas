# API et données utilisées par TennoScope

Ce document recense les endpoints réellement appelés par le code, leurs en-têtes, leurs formats et les pièges connus. Les contrats ont été vérifiés sur les API publiques les **26 et 27 décembre 2026**. Les API tierces évoluent : en cas d'écart, le code fait foi (`src/features/*`, `src/lib/http.ts`).

## 1. Sources et hôtes autorisés

| Source | Base | Rôle | Préfixe proxy navigateur |
| --- | --- | --- | --- |
| WarframeStatus (WFCD) | `https://api.warframestat.us` | Worldstate, warframes, armes, heartbeat, actualités | `/wf-api` |
| Warframe Market | `https://api.warframe.market` | Catalogue, fiches, ordres, statistiques, versions | `/wf-market` |
| AlecaFrame Stats (API publique) | `https://stats.alecaframe.com` | Inventaire de reliques et statistiques de compte via jetons publics | `/wf-aleca` |
| WFCD `warframe-items` via jsDelivr | `https://cdn.jsdelivr.net` | Tables de butin `Relics.json`, ressources `Resources.json`, version du paquet | `/wf-gh` |
| CDN images WarframeStatus | `https://cdn.warframestat.us` | Images des warframes, armes, aptitudes, récompenses | direct |
| CDN images Warframe Market | `https://warframe.market/static/assets/` | Vignettes des objets du marché | `/wf-assets` en navigateur ; direct en bureau |

Tout autre hôte est refusé par `src/lib/http.ts` et par `src-tauri/src/api.rs`. En mode bureau, seules les URL HTTPS sans identifiants intégrés, sur le port 443, sont acceptées.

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

> **Redirection des plateformes** : vérifié le 26/12/2026, `GET /ps4/`, `/xb1/` et `/swi/` répondent `301 Moved Permanently` avec `Location: /pc/?language=…` (les données mondiales sont partagées). Le proxy Vite et le client Rust suivent cette redirection ; Rust limite les sauts à 3 et n'accepte chaque cible que si elle reste en HTTPS sur un hôte autorisé, port 443. Voir [Pièges connus](#8-pièges-connus).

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
  - Un objet avec `masterable: false` est exclu du calcul de maîtrise. Les composants d'armes (ex. Furis ×2 pour Afuris, catégorie `Components`) sont des pièces consommables ; les blueprints sont réutilisables (voir [Forge et inventaire](#4-reliques-et-ressources-wfcd)).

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

Langues acceptées par l'API : `ko`, `ru`, `de`, `fr`, `pt`, `zh-hans`, `zh-hant`, `es`, `it`, `pl`, `uk`, `tr`, `ja`, `en`. TennoScope propose `fr` et `en`.

Enveloppe v2 : `{ "apiVersion": "…", "data": <charge utile>, "error": null }`. Le helper `unwrapV2` lève une erreur si `error` est présent ou si `data` manque. L'API v1 renvoie `{ "payload": … }`.

### Catalogue

```http
GET https://api.warframe.market/v2/items
Language: fr
```

- **Contenu** : ~4 005 objets (`MarketCatalogItem`) : `id`, `slug`, `gameRef`, `tags[]`, `ducats`, `i18n.{fr,en,…}.{name, icon, thumb, description?, wikiLink?}`, et selon les objets `maxRank`, `rarity`, `bulkTradable`.
- **Cache** : TTL Rust 3 600 s ; `staleTime` 10 min ; `gcTime` 45 min.
- **Clé React Query** : `['market', 'items', language]` — **partagée** avec l'écran Reliques pour réutiliser les valeurs en ducats.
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

### Statistiques (API v1)

```http
GET https://api.warframe.market/v1/items/{slug}/statistics
Language: fr
```

- **Contenu** : `payload.statistics_closed['48hours'][]` et `['90days'][]`, `payload.statistics_live['48hours'][]` et `['90days'][]`. Points : `datetime`, `volume`, `min_price`, `max_price`, `open_price?`, `closed_price?`, `avg_price?`, `wa_price?`, `median?`, `moving_avg?`, `order_type?`.
- **Cache** : TTL 300 s ; `staleTime` 5 min ; pas de retry.
- **Clé React Query** : `['market', 'stats', slug]`.
- **Usage** : graphique SVG 48 h et synthèse (dernier prix médian, moyenne, volume, min/max). Les points sans prix exploitable sont ignorés ; le dernier point sert de médiane affichée.

### Versions

```http
GET https://api.warframe.market/v2/versions
```

Réponse : `{ apiVersion, data: { id, apps, collections, … } }`. Utilisé par la santé API (`ttlSeconds: 0`).

### Lien externe

`https://warframe.market/items/{slug}` est ouvert dans le navigateur système via `openExternal`. Aucune écriture (ordre, message, authentification) n'est effectuée sur Warframe Market.

## 4. Reliques et ressources WFCD

### Tables de butin WFCD

```http
GET https://cdn.jsdelivr.net/gh/WFCD/warframe-items@master/data/json/Relics.json
```

- **Taille** : ~9,2 Mo, 3 368 variantes ; chargé **uniquement** lorsqu'un inventaire de reliques est affiché.
- **Cache** : TTL 86 400 s ; `staleTime` et `gcTime` 24 h.
- **Clé React Query** : `['relics', 'raw']` ; `enabled` piloté par la présence d'un inventaire.
- **Structure utile** : `name` du type `Axi A1 Intact`, `Axi A1 Exceptional`, `Axi A1 Flawless`, `Axi A1 Radiant` ; `rewards[]` avec `{ chance, rarity, item: { name, uniqueName, warframeMarket: { id, urlName } } }` ; `vaulted`, `imageName`, `marketInfo.urlName`.
- Les noms et codes sont normalisés pour rapprocher `Axi A1` + raffinement de l'entrée WFCD correspondante. Les valeurs en ducats des récompenses proviennent du catalogue Market (`slug → ducats`), pas de WFCD.

### Ressources WFCD (complément du catalogue d'inventaire)

```http
GET https://cdn.jsdelivr.net/gh/WFCD/warframe-items@master/data/json/Resources.json
```

- **Taille** : ~257 entrées, ~300 Ko.
- **Cache** : TTL 86 400 s ; `staleTime` et `gcTime` 24 h ; clé React Query `['foundry', 'resources']` ; chargé par les pages Inventaire et Forge.
- **Structure utile** : `uniqueName`, `name`, `description`, `type` (`Resource`, `Gem`, `Equipment Adapter`…), `imageName`, `category`, `tradable`, `masterable`, et selon les entrées `components[]`, `buildPrice`, `buildTime`, `buildQuantity`.
- **Usage** : `buildInventoryCatalog()` fusionne ces entrées avec les composants de toutes les recettes (Warframes et armes) pour former le catalogue d'inventaire (≈ 1 885 entrées en données live). Les ressources communes (Alloy Plate, Salvage, Orokin Cell, Neurodes, Polymer Bundle…) ne figurent pas dans `Resources.json` : elles viennent des composants de recettes. Le compteur `usedIn` indique le nombre de recettes qui utilisent chaque élément.
- **Limite** : les sous-recettes des pièces (Châssis, Neuroptics, Canon, Crosse, etc.) ne sont pas fournies par WFCD ; ces pièces sont simplement des composants à déclarer dans le stock.

### Inventaire AlecaFrame

```http
GET https://stats.alecaframe.com/api/stats/public/getRelicInventory?publicToken={token}
Accept: application/json, application/octet-stream
```

- **Jeton** : jeton **public** créé dans AlecaFrame → onglet Stats → « Create Public Link » → cocher « relics » → « Generate token ». Le jeton est en lecture seule et révocable. Documentation tierce : <https://docs.alecaframe.com/api.html>.
- **Cache** : TTL 10 s ; appel manuel (bouton Importer / Actualiser), pas de requête automatique.
- **Réponse** : peut être du texte base64 (parfois une chaîne JSON contenant ce base64), un objet JSON ou un corps binaire (`application/octet-stream`). Le décodeur de `src/features/relics/aleca.ts` gère ces variantes.
- **Format binaire décodé** (little-endian) :
  1. `uint32` : nombre d'entrées ;
  2. pour chaque entrée, 9 octets : `uint8 type` (0 Lith, 1 Meso, 2 Neo, 3 Axi, 4 Requiem), `uint8 refinement` (0 Intact, 1 Exceptional, 2 Flawless, 3 Radiant ; les codes 4/5/6 sont ramenés à Exceptional/Flawless/Radiant par prudence), `char[3]` code ASCII (ex. `A1`, `B21`), `uint32` quantité.
- **Longueur attendue** : `4 + 9 × nombre d'entrées` octets. Un écart déclenche une erreur explicite.
- **Jeton invalide** : HTTP 500 avec `application/problem+json` et `detail: "Invalid token"` ; l'interface affiche un message français invitant à vérifier que le lien est public et inclut les reliques.
- **Sécurité** : le jeton figure dans l'URL. Les erreurs Rust ne relaient jamais l'URL ; le jeton n'est pas journalisé. Il est stocké en `sessionStorage` (`tennoscope.aleca.relicToken`) uniquement si l'utilisateur coche « Se souvenir pour cette session », sinon il reste en mémoire.

### Valorisation

- **Valeur attendue en ducats** : pour chaque relique possédée, `Σ (chance / 100 × ducats de la récompense)` selon le raffinement, multipliée par la quantité pour le total. Les récompenses sans équivalent dans le catalogue Market (crédits, Endo, ressources) ne sont pas valorisées.
- **Limite** : aucun calcul en platinium, ni en crédits/Endo. L'interface l'indique.
- **Démo** : `DEMO_RELIC_INVENTORY` contient des entrées fictives clairement signalées « Démo · données fictives » ; elles ne proviennent d'aucun compte.

### Jeton Stats

Le jeton public « Stats » est distinct du jeton « relics » et alimente la page Progression (voir section 5). La santé des API le teste s'il est présent en session.

## 5. Statistiques de compte AlecaFrame (jeton public « Stats »)

```http
GET https://stats.alecaframe.com/api/stats/public?token={token}
Accept: application/json
```

- **Jeton** : créé dans AlecaFrame → onglet Stats → « Create Public Link » → cocher les sections (échanges, platine, ducats, Endo, crédits, données du compte, Aya, reliques, Vitus) → générer. Le jeton est en lecture seule et révocable ; il est indépendant du jeton « relics ». Documentation tierce : <https://docs.alecaframe.com/api.html>. Le Swagger public n'expose que `/api/stats/{userHash}`, `/api/stats/public/getRelicInventory` et `/api/stats/public`.
- **Cache / appel** : chargement manuel depuis la carte **Statistiques AlecaFrame** (boutons Charger / Actualiser), `ttlSeconds: 0`, pas de clé React Query.
- **Réponse** : texte JSON, chaîne base64 ou objet selon le transport ; `alecaStats.ts` gère ces variantes puis normalise.
- **Champs `PlayerStatsData`** :
  - `generalDataPoints[]` : relevés horodatés `{ ts, plat, credits, endo, ducats, aya, vitus, relicOpened, trades, mr, percentageCompletion }` (champs numériques optionnels) ;
  - `trades[]` : `{ ts, tx[], rx[], user, type, totalPlat }` où `tx`/`rx` contiennent des objets `{ name, displayName, cnt?, rank? }` (`cnt` = quantité, défaut 1) ; `totalPlat` peut être négatif pour un achat ;
  - `publicParts` : masque binaire des sections partagées : `1` Échanges, `2` Platine, `4` Ducats, `8` Endo, `16` Crédits, `32` Données du compte, `64` Aya, `128` Reliques, `256` Vitus (ex. 511 = toutes les sections) ;
  - `usernameWhenPublic`, `lastUpdate` (horodatage ISO), `userHash`.
- **Synthèse locale** (`summarizeTrades`) : ventes (`totalPlat > 0`), achats (`totalPlat < 0`), échanges, volume de platine (somme des valeurs absolues), objets les plus échangés (cumul des quantités `tx`/`rx`, hors platine et crédits) et derniers échanges.
- **Jeton invalide** : HTTP 500, `application/problem+json`, `detail: "Invalid token"`. Ne pas confondre avec une panne serveur : l'interface traduit ce cas en « Jeton refusé par AlecaFrame… ».
- **Limite de débit** : HTTP 429 → message invitant à réessayer (AlecaFrame annonce environ 1 requête/s).
- **Sécurité** : le jeton figure dans l'URL ; il n'est jamais journalisé, il reste en `sessionStorage` (`tennoscope.aleca.statsToken`) uniquement si la case « Se souvenir du jeton pour cette session » est cochée, sinon en mémoire du composant ; il est effacé par **Effacer le jeton** et n'entre jamais dans un export. Aucune écriture n'est effectuée.

## 6. Santé des API (Paramètres)

| Service | Requête | Critère de succès |
| --- | --- | --- |
| WarframeStatus | `GET https://api.warframestat.us/heartbeat` | `message === "Success"` |
| Warframe Market | `GET https://api.warframe.market/v2/versions` | `apiVersion` présent |
| WFCD · jsDelivr | `GET https://cdn.jsdelivr.net/gh/WFCD/warframe-items@master/package.json` | `version` présent (sinon « CDN accessible ») |
| AlecaFrame | Import complet des reliques si jeton reliques ; sinon `GET /api/stats/public?token=…` si jeton Stats (jetons indépendants) | Statut < 400 et réponse exploitable ; sans jeton → « Sans jeton » |

Toutes ces vérifications utilisent `ttlSeconds: 0` pour ne pas masquer une panne avec le cache. La latence mesurée est affichée en millisecondes.

## 7. Récapitulatif des caches et clés React Query

| Donnée | Clé React Query | TTL Rust | staleTime interface | Rafraîchissement |
| --- | --- | --- | --- | --- |
| Worldstate | `['worldstate', platform, language]` | 45 s | 30 s | `max(15, refreshSeconds)` s, plus tôt à l'expiration d'un cycle ; arrière-plan + focus |
| Catalogue Market | `['market', 'items', language]` | 3 600 s | 10 min | via refetch global / invalidation |
| Fiche objet | `['market', 'item', slug, language]` | 1 800 s | 5 min | via refetch global |
| Meilleurs ordres | `['market', 'top', slug, rank]` (ou `'any'` sans rang) | 30 s | 20 s | 60 s (ou option) |
| Statistiques | `['market', 'stats', slug]` | 300 s | 5 min | via refetch global |
| Warframes | `['arsenal', 'warframes', language]` | 86 400 s | 10 min | via refetch global |
| Armes | `['arsenal', 'weapons', language]` | 86 400 s | 10 min | via refetch global |
| Reliques WFCD | `['relics', 'raw']` | 86 400 s | 24 h | via refetch global |
| Ressources WFCD | `['foundry', 'resources']` | 86 400 s | 24 h | via refetch global |
| Inventaire AlecaFrame | import manuel (pas de clé Query) | 10 s | — | bouton Importer / Actualiser |
| Statistiques AlecaFrame | chargement manuel (pas de clé Query) | 0 s | — | bouton Charger / Actualiser |

En mode navigateur, le TTL Rust ne s'applique pas : seuls TanStack Query et le cache HTTP navigateur (réponses `no-store` du proxy) comptent.

## 8. Pièges connus

1. **User-Agent lisible obligatoire pour Warframe Market.** Un appel avec `User-Agent: node` ou sans User-Agent peut recevoir un défi Cloudflare `403`. Le navigateur et le proxy Vite transmettent un User-Agent de navigateur ; Rust utilise `TennoScope/0.1 (compagnon communautaire Warframe)`. Les scripts Node de test doivent définir un User-Agent explicite.
2. **Redirections 301 des plateformes non-PC.** WarframeStatus redirige `ps4`, `xb1` et `swi` vers `/pc/`. Le proxy Vite et le client Rust (`Policy::custom`, 3 sauts maximum, cible HTTPS sur liste blanche uniquement) suivent la redirection ; les données renvoyées sont celles de PC.
3. **En-tête `Language` vs paramètre `language`.** WarframeStatus attend `?language=fr` ; Warframe Market attend l'en-tête HTTP `Language: fr` (et conserve `i18n.en` en plus). Les noms doivent être lus dans `i18n[lang]`, avec repli sur `fr` puis `en` puis le slug.
4. **Rang des mods et arcanes.** Sans `?rank=N`, les offres de rangs différents sont mélangées. L'interface propose un sélecteur de rang dès que l'objet expose `maxRank`.
5. **Worldstate non normalisé.** Les types de mission, factions et nœuds restent souvent en anglais ; les dates de l'arbitrage peuvent être des sentinelles (`1970-01-01`, `+275760-09-13`). Les helpers ignorent ces dates et traduisent les libellés courants.
6. **Champs Warframes polymorphes.** `aura` et `polarities` peuvent être des tableaux ou des chaînes ; `damage` est un objet ; `introduced` peut être un objet ou une chaîne. Ne pas supposer un type unique.
7. **Jeton AlecaFrame dans l'URL.** Ne jamais journaliser l'URL complète ni renvoyer un message d'erreur brut du transport contenant l'URL. Le backend Rust produit des messages génériques pour cette raison. Le jeton ne doit jamais entrer dans `localStorage` ni dans un export.
8. **Format binaire des reliques.** Le corps décodé commence par un `uint32` little-endian (nombre d'entrées), puis chaque entrée fait 9 octets : type (1 octet), raffinement (1 octet), code (3 octets), quantité (`uint32`, 4 octets). Les codes de raffinement 4–6 sont tolérés. La réponse peut arriver en base64, en chaîne JSON base64 ou en binaire brut.
9. **Ducats uniquement.** L'API Market fournit `ducats` pour les objets échangeables ; les crédits, l'Endo, le Kuva et les ressources n'ont pas de valeur en ducats et sont exclus de l'estimation. Les chances WFCD servent uniquement à pondérer.
10. **Aucune API d'inventaire de compte.** Il n'existe pas d'API publique Digital Extremes pour l'inventaire, les reliques ou la maîtrise d'un compte. La possession/maîtrise de l'Arsenal est locale ; les reliques viennent d'AlecaFrame avec consentement de l'utilisateur.
11. **Pas d'écriture ni d'automatisation.** Aucun endpoint Market d'ordre, de message ou d'authentification n'est appelé. Aucune interaction avec le client de jeu.
12. **Limites de débit.** Les API communautaires imposent des limites non garanties. TennoScope mutualise les requêtes (catalogue partagé Marché/Reliques, cache TTL, veille limitée aux objets suivis) et n'interroge pas les ordres de tout le catalogue.
13. **Images et CSP.** Les images WarframeStatus (`cdn.warframestat.us`) et les visuels d'aptitudes se chargent directement ; la CSP Tauri autorise ce CDN. En navigateur, les vignettes Warframe Market passent par le proxy same-origin `/wf-assets` (car le CDN direct peut être bloqué par CORP/ORB ou Cloudflare) ; en bureau Tauri, `marketAssetUrl()` renvoie l'URL directe `https://warframe.market/static/assets/…`, autorisée par la CSP. `/wf-assets` ne fait pas partie de `API_UPSTREAMS` et n'est utilisé que par des balises `<img>`. Ajouter un nouveau CDN d'images nécessiterait de mettre à jour `vite.config.ts`, `src/lib/utils.ts` et `src-tauri/tauri.conf.json`.
14. **Évolution des API.** Les endpoints v2 de Warframe Market sont documentés comme antérieurs à la version 1.0 et peuvent changer. Toute modification doit être répercutée dans `marketApi.ts`, les types de `src/lib/types.ts` et ce document.
15. **Ressources communes absentes de `Resources.json`.** `Resources.json` ne contient qu'environ 257 entrées (gemmes, ressources spéciales, adaptateurs…) et pas les ressources de base comme Alloy Plate, Salvage, Orokin Cell ou Neurodes. Ces dernières viennent des `components[]` des recettes ; le catalogue d'inventaire fusionne les deux sources. Les noms de composants restent en anglais.
16. **Blueprints et sous-recettes.** Un blueprint est réutilisable : il doit être présent en stock, n'est pas multiplié par la quantité et n'est jamais consommé ni restitué à l'annulation. Les sous-recettes des pièces ne sont pas fournies par WFCD : seules les quantités déclarées dans le stock font foi.
17. **HTTP 500 « Invalid token » côté Stats.** Un jeton Stats invalide, expiré ou révoqué renvoie HTTP 500 avec `detail: "Invalid token"` (et non 401) ; le code d'erreur ne doit pas être interprété comme une panne du service. Les sections non partagées peuvent être absentes des relevés ou de `trades` ; `publicParts` indique ce qui a été partagé.
18. **Worldstate temporairement indisponible.** Le 27 décembre 2026, `GET /pc/?language=fr` a répondu `404 { "message": "WorldState Not Found" }` depuis l'environnement de vérification, alors que `/warframes` et `/weapons` répondaient normalement. Le rail « Tactique » affiche alors son état d'erreur avec bouton Réessayer ; les pages Inventaire, Forge et Progression n'utilisent pas le Worldstate.
