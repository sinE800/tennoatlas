# Rapport du panel d’experts — TennoAtlas 0.0.1

Date : 27 décembre 2026. Version de l’application : **0.0.1**.

## 1. Taille réelle du panel

La demande était de réunir **1 000 experts**. Ce n’est pas possible dans cet environnement : le nombre d’agents est limité et chaque expert doit lire le code, vérifier les données et rendre un audit exploitable. Le panel réel a donc été fixé à **24 experts** :

- **18 experts auditeurs** : UX Inventaire, Accessibilité, Design mobile, Performance, Données Warframe, Sécurité de l’import, Persistance locale, Tests & QA, Architecture, Copie française, Tauri & réseau, Trading préservé, Reliques & planificateur, Prime / mods / devises, Documentation, Multilingue, Erreurs et hors-ligne, Valeur produit.
- **6 relecteurs** du diff après corrections : logique et régression, sécurité et réseau, accessibilité et UX, non-régression du Marché et du Trading, tests, documentation.

Aucun expert n’a modifié de fichier pendant l’audit : les 18 audits ont été rendus, les corrections prioritaires ont été appliquées par l’agent principal, puis les 6 relecteurs ont relu le diff. Leurs points majeurs ont été corrigés (voir §3.8). Les estimations de « 1 000 avis » ne sont pas simulées et aucun chiffre n’est gonflé.

## 2. Méthode

1. Lecture du code réel de l’Inventaire enrichi, de la Forge, du store, de l’import, du réseau, de Tauri et de la documentation.
2. Vérification des données Warframe à partir des sources autorisées : catalogue Warframe Market v2, données de drop WFCD (`warframe-drop-data@gh-pages`), recettes WFCD.
3. Classement des constats : exactitude des données, sécurité, robustesse, accessibilité, expérience mobile, performance, documentation.
4. Application des corrections utiles et sûres, puis relecture du diff par 6 relecteurs.

## 3. Corrections appliquées

### 3.1 Exactitude des données Warframe

- **Ensembles Prime avec multiplicités** : la composition des 166 ensembles est dérivée des recettes WFCD (`itemCount`). **28 ensembles** ont des pièces en double (par exemple Dual Kamas Prime : 2 lames, 1 plan, 2 manches), soit **654 pièces requises**. L’invariant `Σ quantité requise × ducats = ducats de l’ensemble` est vérifié pour 166/166 ensembles.
- **Clés Prime compatibles Forge** : les composants de Warframe Prime vendus `…Blueprint` (tags `component` + `prime`, 159 clés, archwing comprise) sont enregistrés en `…Component`, la clé attendue par les recettes WFCD ; le blueprint principal reste inchangé. Les anciennes clés déjà stockées ou exportées sont migrées automatiquement vers `…Component` au rechargement, à l’import et lors de la lecture des fichiers.
- **Import des annonces Warframe Market** : un ensemble Prime est éclaté avec ses multiplicités (une annonce de 2 ensembles Dual Kamas donne 4 lames, 2 plans et 4 manches).
- **Rareté des récompenses de reliques** : WFCD marque « Uncommon » pour les communes et certaines rares raffinées. La rareté est maintenant déduite des tables de chance par raffinement (intacte 25,33 / 11 / 2 ; exceptionnelle 23,33 / 13 / 4 ; sans défaut 20 / 17 / 6 ; radieuse 16,67 / 20 / 10) et les récompenses sont triées Commun → Peu commun → Rare.
- **Requiem Eterna** : un seul état (Intacte) ; le plan Radieuse et les contrôles de raffinage inutiles sont masqués, avec la mention « relique non raffinable ».
- **Devises** : ajout d’**Aya Royal** (`regal-aya`), soit 8 devises suivies.
- **Mods et arcanes** : exclusion des rivens et des faux objets de pool (`_augment_mod`, pack Steam) ; les 4 mods Peculiar, qui portent aussi le tag `arcane_enhancement`, sont classés comme mods.
- **Plafond des quantités** : porté à **2 000 000 000** pour les crédits, l’Endo et le Kuva (au lieu de 1 000 000), avec le même plafond à la saisie, à l’import et dans la Forge (y compris la fiche de recette).

### 3.2 Reliques et ensembles Prime — interface

- La fiche sélectionne par défaut le **raffinage le plus haut possédé** au lieu de l’Intacte.
- Les essais pour 90 % tiennent compte de la **chance cumulée à plusieurs joueurs** (même relique, même raffinement) ; la valeur en solo reste indiquée.
- Filtre **Voûtées** ajouté au stock quand celui-ci contient des reliques voûtées ; les compteurs sont clairement des copies.
- Textes clarifiés : « valeur moyenne », « valeur manquante : N ducats », « si tout le stock était converti », « Essais pour 90 % », « À N joueurs (même relique) », « Relique non raffinable ».
- Ensembles Prime triés par complétion : les presque complets d’abord, les complets en fin ; recherche et tri accélérés par un collateur français partagé.
- Bornes de quantité alignées sur `MAX_INVENTORY_COUNT` ; focus visible rétabli sur les champs numériques ; labels lus par les lecteurs d’écran (chance, valeur, badge de possession).
- Sur mobile, la fiche d’une relique passe **avant** la carte d’ajout.

### 3.3 Import, sécurité et sauvegarde

- **Annonces Warframe Market** : type `sell`/`buy` explicite obligatoire (une annonce sans type ou de type inconnu est rejetée), quantité explicitement invalide rejetée, prise en charge de l’enveloppe `{ data: { orders } }` et des enveloppes héritées, erreur claire si la structure est illisible.
- **Périmètre** : les rivens et objets divers sont ignorés et comptés à part (`skippedOutOfScope`, badge « hors périmètre ») ; les annonces d’achat restent ignorées.
- **Pas de remplacement depuis les annonces** : comme une annonce de vente n’indique qu’une possession minimale estimée, le mode **Compléter** est imposé et le mode **Remplacer** est masqué.
- **Protection CSV** : les cellules commençant par `=`, `+`, `-`, `@`, tabulation ou retour chariot sont préfixées par `'` à l’export, et ce préfixe est retiré à l’import (aller-retour conservé).
- **Bornes** : texte collé limité à 1 Mo, quantités importées bornées à 2 000 000 000, plafond de 5 000 entrées appliqué aussi à la saisie manuelle (une nouvelle clé au-delà est refusée avec un message).
- **Clés interdites** : `__proto__`, `prototype` et `constructor` sont rejetées par le store et l’assainissement de l’inventaire.
- **Sauvegarde** : l’export et l’import incluent désormais `tradeJournal` et `priceAlerts`, avec assainissement (identifiants vides rejetés) ; la réinitialisation de progression les efface aussi.
- **Jeton** : un jeton JWT expiré (champ `exp`) n’est pas restauré au rechargement.
- **Fichier** : lecture avec aperçu obligatoire, messages précis après application, focus et défilement ramenés sur le bandeau de résultat ou sur l’aperçu, qui est une région nommée ; bandeau si le catalogue Warframe Market est indisponible, et lecture des annonces désactivée tant que le catalogue n’est pas chargé.
- **Copie** : « Vos fichiers restent sur cet appareil. Aucun jeton, mot de passe ou cookie n’est exporté. » ; « Chaque annonce de vente indique au moins la quantité listée : c’est une possession minimale estimée, jamais une preuve. »

### 3.4 Réseau, résilience et cache

- Délai de 20 s sur les requêtes HTTP avec message « Délai dépassé… » ; `unwrapV2` refuse les réponses nulles ou sans données avec « Réponse Warframe Market invalide. ».
- Un catalogue Warframe Market vide est rejeté.
- `networkMode: 'always'` sur React Query : hors ligne, l’état d’erreur s’affiche au lieu d’un squelette infini.
- Les reliques en cache restent affichées si le rafraîchissement échoue, avec un bandeau d’avertissement ; le bouton Réessayer relance les requêtes en erreur. La clé de cache des reliques inclut la date de mise à jour du catalogue Market.
- Un onglet Inventaire vide au premier lancement propose une carte « Remplir mon inventaire » (Importer, Ajouter mes reliques, Ouvrir l’Arsenal). L’onglet actif est mémorisé en session.

### 3.5 Accessibilité et interface

- `SegmentedControl` utilise `role="group"` et `aria-pressed` (plus de faux onglets), avec défilement horizontal des options sur petit écran.
- `StatTile` ne tronque plus les valeurs ; libellés et indications plus lisibles.
- Champs : contour de focus visible et texte d’aide au contraste renforcé.
- `Button` expose `aria-busy` pendant un chargement.
- Cartes de devises : libellés non tronqués, focus visible, icône propre à l’Aya Royal, suppression de la zone `aria-live` trop bruyante.
- Cartes de reliques : texte « Sélectionner » réservé aux lecteurs d’écran ; chances et valeurs étiquetées ; montants absents affichés « — ».
- Textes de la Forge, de l’Inventaire et des Paramètres alignés sur le comportement réel (boutons « Exporter mes données » / « Importer une sauvegarde », 8 devises, 5 000 entrées, plafond 2 000 000 000).

### 3.6 Bureau, réseau et configuration

- User-Agent Rust et proxy Vite aligné sur la version : `TennoAtlas/0.0.1 (compagnon communautaire Warframe)`.
- En Rust, l’en-tête `Authorization` n’est transmis qu’à `api.warframe.market` ; il est supprimé pour tout autre hôte autorisé.
- Le proxy Vite applique la même politique : méthodes autres que GET refusées (`405`) hors `/wf-market`, et `Authorization` transmis uniquement vers `/wf-market`.
- CSP Tauri : `cdn.jsdelivr.net` autorisé pour les images (configuration et développement).
- Les écritures restent réservées à Warframe Market ; aucune méthode interdite n’a été ajoutée.

### 3.7 Documentation et tests

- `README.md`, `docs/USER_GUIDE.md`, `docs/ARCHITECTURE.md` et `docs/API.md` mis à jour (fonctions réelles d’import, 8 devises, multiplicités, plafonds, cache, en-têtes, numérotation des pièges, sauvegarde).
- Tests : **244 tests** répartis sur 16 fichiers, dont 29 pour le modèle d’inventaire, 30 pour l’import et le stockage, 17 pour la connexion Warframe Market. Nouveaux cas : multiplicités Dual Kamas, clés `…Component`, migration des anciennes clés, rareté des reliques, mods Peculiar, clés interdites, formules CSV, bornes 5 000 / 2 000 000 000, annonces sans type ou à quantité invalide, enveloppes d’annonces, jeton expiré au rechargement, journal et alertes dans l’import.

### 3.8 Relecture finale par les 6 relecteurs

Les relecteurs n’ont trouvé aucun problème critique. Leurs points majeurs et mineurs utiles ont été corrigés :

- **Logique** : le raffinement le plus haut possédé est maintenant appliqué dès l’ouverture de l’onglet et pour la relique auto-sélectionnée ; le filtre « Voûtées » reste sélectionnable même quand le stock n’en contient plus ; l’ajout d’une relique ou d’une ressource signalée « ajoutée » vérifie que le store l’a réellement acceptée (plafond de 5 000) ; les clés Prime historiques sont migrées ; le double comptage d’un ensemble bloqué par le plafond est supprimé.
- **Sécurité et réseau** : le proxy Vite restreint désormais les écritures et le jeton à `/wf-market` ; les enveloppes `buy_orders` + `sell_orders` sont fusionnées ; les annonces à platinium nul ou quantité décimale sont rejetées ; les horodatages non finis sont refusés dans le journal et les alertes.
- **Accessibilité et UX** : l’aperçu d’import est une région focalisée et défilementée à l’ouverture ; les indications des tuiles ne sont plus tronquées ; les légendes passent de `slate-500` à `slate-400` ; le plafond de la fiche de recette est aligné sur 2 000 000 000.
- **Tests** : ajout de cas pour le jeton expiré au rechargement, la migration des clés, l’effacement du journal et des alertes, les ensembles sans lookup, les pièces Prime canonisées à l’import, les clés héritées de `Object`, les enveloppes imbriquées, la quantité par défaut et les alertes vides.
- **Documentation** : chiffres, noms de fonctions et état réel des vérifications corrigés (notamment `cargo fmt --check` et le build).

## 4. Propositions non appliquées ou différées

| Proposition | Raison |
| --- | --- |
| Lire automatiquement l’inventaire dans Warframe | Impossible sans lecture mémoire, journal du jeu, identifiants Digital Extremes ou outil tiers, tous exclus. Aucune promesse de ce type n’est faite dans l’application. |
| Afficher la valeur en platine du stock en direct | Demanderait le marché et les meilleurs ordres de chaque pièce, avec de nombreuses requêtes et les limites de débit. La valeur en ducats, fiable hors ligne, est conservée ; la valeur en platine reste disponible dans l’onglet Marché. |
| Suivre le rang possédé des mods et arcanes | Le modèle actuel compte des copies, tous rangs confondus. Un suivi par rang toucherait le stockage, l’import et l’interface ; il est reporté. |
| Virtualiser les listes de Prime et de mods | 605 pièces et 166 ensembles s’affichent sans difficulté avec le tri et le collateur optimisés. La virtualisation ajouterait de la complexité sans gain mesuré. |
| Indicateurs de reliques dans l’onglet Prime | Utile mais non prioritaire ; la fiche Prime indique déjà les ducats et les pièces manquantes. |
| Capture d’écran mise à jour | La capture existante peut montrer l’ancien titre de l’Inventaire ; elle est à refaire lors de la prochaine vérification visuelle (navigateur cloud bloqué ici). |
| Test avec un vrai compte Warframe Market | Aucun identifiant réel n’est disponible ici. L’import des annonces est testé avec des réponses simulées conformes au contrat v2. |
| 1 000 agents | Non disponible dans cet environnement ; panel réel de 24 experts. |

## 5. Vérifications

| Vérification | Résultat |
| --- | --- |
| `npx tsc --noEmit` | Réussi. |
| `npx vitest run` | Réussi — 16 fichiers, 244 tests. |
| `npm run build` | Réussi — `dist/` généré après les corrections. |
| `cargo fmt --check` (depuis `src-tauri/`) | Réussi. |
| Relecture du diff par 6 relecteurs | Faite — aucun point critique ; points majeurs corrigés (§3.8). |
| Tests unitaires Rust (`cargo test`) | Non exécutés (cible croisée sans éditeur de liens). |
| Tauri / Windows natif | Non exécuté dans cet environnement Linux sans affichage. |
| Connexion et annonces Warframe Market réelles | Non testées (pas de compte réel). |
| Relecture visuelle navigateur | Non faite : l’ouverture du navigateur cloud a été refusée par l’environnement (`ERR_BLOCKED_BY_ADMINISTRATOR`). La nouvelle carte de premier lancement, l’ordre mobile des reliques et les contrastes restent à vérifier visuellement sur un poste avec affichage. |

## 6. Conclusion

Le panel de 24 experts a confirmé que les fondations de l’Inventaire enrichi étaient solides et a concentré les corrections sur ce qui pouvait induire l’utilisateur en erreur : pièces Prime en double, reconnaissance des composants Prime par la Forge, rareté des reliques, statut des annonces Warframe Market, bornes et sécurité de l’import, sauvegarde complète, accessibilité des contrôles. Les points qui dépendent d’une source interdite ou d’un compte réel restent explicitement hors périmètre.
