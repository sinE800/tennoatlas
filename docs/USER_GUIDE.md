# Guide utilisateur de TennoAtlas

TennoAtlas est un compagnon pour Warframe. Il affiche le monde en direct, les fissures, les prix du marché communautaire, un arsenal, votre inventaire local, la forge, votre progression et ses statistiques. Tout est en français, les données de jeu viennent d'API publiques, et votre progression locale reste sur votre appareil.

## 1. Démarrer

### Version navigateur (la plus rapide)

1. Installez [Node.js 24](https://nodejs.org/) (Node 22.12+ ou 24+ requis pour les tests ; voir le README).
2. Dans le dossier du projet :

   ```bash
   npm install
   npm run dev
   ```

3. Ouvrez `http://localhost:3002`.
4. Pour un build de production servi localement : `npm run build` puis `npm run preview`, toujours sur `http://localhost:3002`.

En mode navigateur, la superposition s'ouvre dans une fenêtre popup : autorisez les pop-ups pour `localhost:3002` si votre navigateur les bloque.

### Application de bureau (Windows)

L'application de bureau utilise Tauri 2 et apporte la fenêtre native, la superposition transparente toujours au premier plan et le raccourci global. Voir les prérequis détaillés dans le [README](../README.md#application-de-bureau--tauri-2). Une fois installés :

```powershell
npm install
npm run desktop:dev     # essai en développement
npm run desktop:build   # création des paquets
```

> Les installateurs Windows sont compilés par GitHub Actions et joints à la release [v0.0.1](https://github.com/sinE800/tennoatlas/releases/tag/v0.0.1). Voir le [README](../README.md#application-de-bureau--tauri-2).

## 2. Premier lancement

1. Ouvrez **Paramètres** (icône engrenage dans la barre latérale ou en bas du tiroir mobile).
2. Dans **Profil & préférences** :
   - saisissez le nom affiché sur le tableau de bord (32 caractères maximum) ;
   - choisissez la plateforme : **PC**, **PlayStation**, **Xbox** ou **Nintendo Switch** ;
   - choisissez la langue des données : **Français** ou **English** (l'interface reste en français) ;
   - choisissez l'intervalle de rafraîchissement du monde : 30 s, 60 s, 2 min ou 5 min.
3. La carte **Connexions & API** teste automatiquement WarframeStatus, Warframe Market et WFCD. Tous les services doivent être « En ligne ».
4. Revenez au **Pont de commandement** pour voir les données en direct.

> **Plateformes non-PC :** WarframeStatus redirige PlayStation, Xbox et Switch vers les données PC, qui sont communes. TennoAtlas suit cette redirection dans le navigateur comme en mode bureau ; choisir PS4, Xbox ou Switch affiche donc le même monde en direct que PC.

## 3. Se repérer

| Zone | Rôle |
| --- | --- |
| **Barre latérale** (≥ 1024 px) | Navigation entre les 9 sections, regroupées en Pilotage, Progression, Exploration et Système ; carte « Superposition », profil local en bas. En dessous de 1024 px, ouvrez le menu avec le bouton en haut à gauche. |
| **Barre supérieure** | Titre de la section, indicateur « Données en direct », chip de plateforme (cliquez pour ouvrir les Paramètres), bouton **Rafraîchir** (recharge toutes les données affichées) et bouton **Superposition**. |
| **Rail droit** (≥ 1440 px, sauf Paramètres) | Résumé permanent : cycles, voyageurs, resets, fissures. |
| **Contenu principal** | La section active. |

Raccourcis et accessibilité :

- **Échap** ferme le menu mobile, les fenêtres de détail et les modales.
- **Tab** parcourt les éléments interactifs ; un lien « Aller au contenu principal » apparaît au premier focus clavier.
- Le tiroir mobile piège le focus tant qu'il est ouvert.
- Les animations sont réduites automatiquement si votre système le demande.
- **Fermeture (bureau)** : la croix de la fenêtre demande si vous voulez **Réduire** (l'application reste ouverte dans la barre des tâches) ou **Quitter pour de bon** (l'application et la superposition s'arrêtent).

## 4. Le Pont de commandement (`#/dashboard`)

C'est votre cockpit :

- **Héros de bienvenue** : votre pseudo local, l'état de synchronisation, l'emblème animé, les boutons « Ouvrir la superposition » et « Explorer le marché ».
- **Progression locale** : nombre d'objets maîtrisés, possédés, suivis sur le marché et favoris. Ces compteurs viennent uniquement de votre suivi local.
- **Cycles en direct** : Cetus, Vallis, Cambion, Zariman, Earth et Duviri, avec état et compte à rebours.
- **Priorités** : Sortie, Chasse Archon, Arbitrage, Steel Path, Baro Ki'Teer et Varzia, selon leur disponibilité.
- **Prochaines fissures** : les quatre fissures actives qui ferment le plus tôt, avec lien vers la page Fissures.
- **Veille marché** : les derniers objets suivis et leurs meilleurs prix.
- **Accès rapides** : raccourcis vers Monde, Fissures, Marché, Arsenal, Inventaire, Forge et Progression.

Si le monde en direct ne répond pas, un message d'erreur avec bouton **Réessayer** remplace les blocs concernés. Le reste de la page demeure utilisable.

## 5. Monde en direct (`#/world`)

La page rassemble les activités du système d'Origine :

- **Vue d'ensemble** : compteurs et résumé de la synchronisation.
- **Cycles planétaires** : six cartes (Cetus, Vallis, Cambion, Zariman, Earth, Duviri) avec état traduit, jauge de progression et temps restant. Pour Duviri, les choix de Warframes et d'armes sont affichés.
- **Missions à haut risque** : Sortie (boss, faction, trois variantes avec nœud, type et modificateur), Chasse Archon, Arbitrage, Steel Path (récompense en cours, rotation, coûts), Archimédéas et Descendia lorsqu'ils sont présents.
- **Voyageurs** : Baro Ki'Teer et Varzia. Selon la période, la carte indique « En visite » ou « Arrive bientôt », le lieu, le temps restant et l'inventaire (objets, ducats, crédits).
- **Activités** : invasions avec progression, alertes et récompenses, événements, offres du jour, Nightwave (défis actifs, réputation, échéance), cible de Simaris.
- **Actualités** : les derniers messages officiels relayés par WarframeStatus ; le bouton ouvre le lien dans votre navigateur.

Un bouton **Actualiser** propre à la page existe aussi, en plus du bouton global de la barre supérieure.

## 6. Fissures du Néant (`#/fissures`)

- **Bandeau supérieur** : nombre de fissures actives, nombre en Tranchant d'Acier, prochaine fermeture.
- **Recherche** : filtre par nœud, type de mission ou ennemi (par exemple « Survival », « Axi », « Void »).
- **Filtres** :
  - paliers : Tous, Lith, Meso, Neo, Axi, Requiem, plus les paliers réellement présents dans les données ;
  - boutons **Tranchant d'Acier** (`isHard`) et **Tempête** (`isStorm`).
- **Cartes** : palier coloré, type de mission traduit, nœud, ennemi, badges Acier/Tempête, compte à rebours mis à jour chaque seconde. La jauge et le chrono passent en alerte quand la fermeture est proche (moins de 5 minutes).
- **Copier l'annonce** : copie dans le presse-papiers un message de recrutement prêt à coller dans le chat du jeu. Un retour visuel confirme la copie.

Seules les fissures non expirées sont affichées, triées de la plus proche de la fermeture à la plus lointaine.

## 7. Marché (`#/market`)

Cette section interroge Warframe Market en lecture pour les prix, et en écriture uniquement pour votre compte (connexion et annonces) à votre demande. Le **gestionnaire d'annonces** prépare les meilleures cibles achat-revente, mais n'envoie aucune écriture avant votre clic puis une confirmation explicite ; son mode automatique ne fait que relire les prix.

La page propose deux vues, accessibles par le sélecteur sous la carte **Compte Warframe Market** : **Catalogue & veille** et **Trading & profits**.

### Compte Warframe Market

- **Se connecter** : saisissez l'email et le mot de passe de votre compte Warframe Market. Le mot de passe part uniquement vers `api.warframe.market` et n'est **jamais enregistré**. Les comptes créés via Steam ou Discord doivent d'abord ajouter un mot de passe dans les paramètres du site.
- Après connexion, la carte affiche votre pseudo, votre réputation, votre statut et un bouton **Se déconnecter**.
- **Mes annonces** : liste vos annonces (vente/achat, prix, quantité, rang, visibilité) avec deux actions : **Vendue / Clôturer** (retire l'annonce ou la quantité restante) et **Supprimer** (confirmation en deux clics).
- **Session** : seul le jeton de session est gardé localement pour éviter de redemander le mot de passe à chaque lancement. Il n'est pas inclus dans les sauvegardes JSON. La connexion utilise l'API héritée v1 de Warframe Market, qui peut expirer ou être modifiée par le site ; en cas d'expiration, un bouton **Se reconnecter** apparaît.
- Aucun message n'est envoyé et aucun échange n'est automatisé : vous restez seul à échanger dans le jeu. Le gestionnaire d'annonces ne crée ou ne modifie vos annonces qu'après confirmation explicite, une par une.

### Vue Catalogue & veille

- Le champ de recherche ignore les accents et la casse. Il cherche dans le nom français, le nom anglais et le slug (par exemple « Ash Prime », « mire rampante », « axi a2 »).
- Les filtres de catégorie regroupent les objets par type (ensembles, warframes, armes, mods, reliques, arcanes, etc., selon les tags de l'API).
- La liste montre les résultats avec vignette, nom localisé et type. Une sélection vedette est chargée automatiquement à l'ouverture (Ash Prime Set, Wisp Prime Set, Arcane Energize, Primed Continuity, Nikana Prime Set, selon disponibilité).
- Utilisez **Effacer la recherche** pour revenir à la sélection complète.

### Lire une fiche

Sélectionnez un objet dans la liste. La fiche affiche :

- l'image, le nom, la description, le type, la rareté, les ducats, le rang de maîtrise requis et la taxe d'échange ;
- le **meilleur prix de vente** (offre la moins chère) et le **meilleur prix d'achat** (offre la plus élevée), leur écart (spread) et le prix médian des dernières 48 h au rang sélectionné ;
- un graphique SVG de l'évolution du prix médian sur 48 h ;
- le **carnet d'ordres** : jusqu'à cinq offres de vente et cinq offres d'achat de joueurs en ligne, avec pseudo, statut, quantité, prix et réputation ;
- pour les mods et arcanes, un **sélecteur de rang** : changez de rang pour comparer des offres comparables ; les offres, la médiane 48 h, la courbe et l'alerte sont filtrées sur le rang sélectionné (le rang max est affiché par défaut) ;
- des **analyses de trading** : arbitrage d'ensemble (somme des pièces contre prix de l'ensemble), marge entre le rang 0 et le rang maximal (mods et arcanes), valeur en ducats par platine (repère : 10 ducats ≈ 1 platine) ;
- si vous êtes connecté, **Publier une annonce** : vente ou achat, prix prérempli avec le conseil (1 platine sous le vendeur le plus bas ou au-dessus du meilleur acheteur), quantité et rang. L'annonce apparaît sur votre compte Warframe Market. 3 annonces visibles maximum par objet.

Actions disponibles :

- **Suivre le prix / Suivi** : ajoute ou retire l'objet de votre veille (24 objets maximum). La veille apparaît sur cette page et dans le bloc **Veille marché** du tableau de bord.
- **Créer une alerte** : choisissez « Acheter sous » ou « Vendre au-dessus », ajustez le prix cible (prérempli avec 1 platine sous le vendeur le plus bas ou 1 platine au-dessus du meilleur acheteur) puis validez. L'alerte est stockée localement ; vous êtes prévenu dans la vue Trading & profits dès qu'une offre en ligne atteint la cible (application ouverte). Pour un mod ou un arcane, l'alerte surveille le rang sélectionné dans la fiche et l'affiche (`· rang N`).
- **Copier le message `/w`** : copie un message prêt à coller dans le chat Warframe pour contacter le vendeur ou l'acheteur, par exemple :

  ```text
  /w Pseudo Hi! I want to buy: "Ash Prime Set" for 40 platinum. (warframe.market)
  ```

  TennoAtlas n'envoie aucun message : vous collez et envoyez vous-même dans le jeu.
- **Ouvrir sur Warframe Market** : ouvre la page officielle de l'objet dans votre navigateur.
- **Actualiser** dans la fiche : relance les ordres et statistiques.

### Vue Trading & profits

- **Gestionnaire d'annonces (sans bot)** : analyse 8 objets au maximum (vedettes, votre veille, puis ensembles Prime populaires) au rang max pour les mods et arcanes. Pour chaque objet, il compare votre situation aux prix en ligne et calcule une cible d'**achat** (1 platine au-dessus du meilleur acheteur) et de **vente** (1 platine sous le vendeur le plus bas, plafonnée à la médiane 48 h), avec profit, ROI, volume 48 h et score sur 100. Vos propres annonces sont exclues du calcul concurrent.
  - **Choisir** : sélectionnez la portée **Achat + vente**, **Achat** ou **Vente**, triez par **Marge %**, **Profit (p)** ou **Score**, puis cochez ou décochez chaque objet (ou **Tout sélectionner / Tout désélectionner**). La colonne **Action prévue** indique pour chaque côté l'action : **Créer**, **Modifier** (ancien → nouveau prix), **À jour**, **Bloquée (masquée)** pour une annonce masquée (jamais réactivée automatiquement) ou **Limite 3 visibles**.
  - **Limites respectées** : 3 annonces visibles maximum par objet, tous rangs et types confondus ; les annonces d'un autre rang ne sont jamais touchées ; une création envoie le rang pour un mod ou un arcane et `perTrade: 1` pour un objet vendu par lots ; une modification n'envoie que le nouveau prix.
  - **Auto (lecture seule)** : bouton désactivé par défaut. Activé, il actualise les conseils toutes les 2 minutes environ, uniquement quand l'onglet est visible, avec une requête à la fois (600 ms d'écart). Il ne publie et ne modifie **jamais** d'annonce.
  - **Mettre à jour N annonces** : activez ce bouton après avoir choisi vos objets. Une fenêtre de confirmation récapitule les créations et modifications ; **Annuler** n'envoie rien. Après **Confirmer l'envoi**, les écritures partent une par une, espacées de 0,7 s, sans parallélisme ni relance. Vous pouvez **Arrêter** le lot en cours ; il s'arrête aussi sans relance sur une session expirée (401), une limite de débit (429) ou trop de connexions (509). Le **Bilan de l'envoi** indique les réussites, les échecs et les actions non traitées. Aucun message `/w` et aucun échange dans Warframe ne sont automatisés.
  - Si vous n'êtes pas connecté, le bouton est désactivé : connectez-vous d'abord dans la carte **Compte Warframe Market**. Le gestionnaire a besoin de lire vos annonces actuelles et de connaître votre pseudo pour exclure vos propres offres.
- **Ducanator** : convertisseur ducats ↔ platine dans les deux sens, avec un seuil de référence réglable de 5 à 20 ducats par platine (10 par défaut). Il affiche le ratio en ducats par platine et en platine par ducat, un verdict (Excellente affaire, Bonne affaire, Correct, Faible) et un conseil. Le planificateur d'objectif indique le nombre de pièces à acheter, le coût total et les ducats obtenus pour un objectif donné (280, 350, 500, 1 000 ducats ou valeur libre). Un tableau de repères donne l'équivalent platine et le prix plafond pour les pièces Prime de 15, 25, 45, 65 et 100 ducats. Les ratios réels des annonces récentes vont souvent de 3 à 22 ducats par platine.
- **Bonnes affaires ducats** : les meilleures ventes en ligne des 4 dernières heures (API Warframe Market, 500 annonces max), classées par ducats par platine. Ensembles, reliques, mods, arcanes et skins sont exclus ; les valeurs en ducats viennent du catalogue. Chaque ligne montre le prix, le ratio (d/p et p/d), la quantité et un bouton pour copier le message `/w` du vendeur. Cliquez sur un objet pour ouvrir sa fiche.
- **Alertes de prix** : liste de vos alertes locales avec le prix actuel, l'écart restant et l'état **Cible atteinte**, **En attente** ou **Offre indisponible**. Le bouton **Actualiser** relance la vérification, une alerte à la fois (au moins 0,7 s d'écart entre deux requêtes) ; la corbeille supprime une alerte. Les alertes sont vérifiées uniquement quand l'application est ouverte, à partir des 5 meilleures offres en ligne de chaque côté (24 alertes maximum). À l'ouverture, elles s'activent une par une (0,7 s d'écart) et sont ensuite revérifiées toutes les 2 minutes.
- **Objectif platine** : saisissez votre capital de départ, l'objectif de profit, le prix d'achat unitaire, la marge par unité et votre rang de maîtrise. La simulation jour par jour indique les jours estimés, le nombre d'achats-reventes et d'échanges, le profit du premier jour, le platine final et les crédits requis (500 crédits par platine reçu). Chaque achat-revente consomme 2 échanges ; le nombre d'échanges par jour est égal au rang de maîtrise (remis à zéro à 00:00 UTC) et le profit est réinvesti chaque jour.
- **Montée en rang** : recherchez un mod ou un arcane, choisissez le **rang visé** (maximal par défaut, ou un rang intermédiaire de 1 à 5 ou 10), puis comparez le prix du vendeur le moins cher au rang 0 et au rang visé. Pour un arcane, le calculateur indique le nombre de copies (21 pour le rang 5, 10 pour le rang 3, aucun coût Endo/crédits). Pour un mod, il ajoute l'Endo et les crédits de fusion selon la rareté et le rang visé (un mod légendaire rang 10 coûte 40 920 Endo et 1 976 436 crédits, plus 1 000 000 de crédits de taxe acheteur).
- **Baro Ki'Teer** : prochaine visite, compte à rebours en direct depuis le worldstate, relais et stock pendant la visite (objets, ducats, crédits, total et équivalent platine à 10 ducats par platine). Le stock n'est publié qu'à l'arrivée de Baro.
- **Radar du marché** : deux classements des objets des 4 dernières heures (au moins deux annonces récentes par objet) : **Demande forte — à vendre** (pression d'achat de 65 % ou plus : des acheteurs attendent) et **Offre forte — à acheter** (pression de 35 % ou moins : trop de vendeurs). La pression vaut quantité demandée / (demandée + offerte). Chaque ligne indique la pression, les ordres et unités d'achat et de vente, et les meilleurs prix. Les mods et arcanes sont classés par objet **et par rang** (`rang 10 (max)`, `rang 0`…) : la pression, les ordres et les prix ne mélangent jamais deux rangs. Cliquez sur un objet pour ouvrir sa fiche.
- **Scanner d'opportunités** : analyse 8 objets au maximum (vedettes, votre veille, puis ensembles Prime liquides : Kullervo, Citrine, Styanax, Voruna, Revenant, Saryn, Mesa, Octavia). Deux stratégies sont comparées et la meilleure est affichée : **Achat direct** (payer le vendeur le plus bas, revendre vers la médiane 48 h) ou **Ordre d'achat** (proposer 1 platine de plus que le meilleur acheteur, puis revendre 1 platine sous le vendeur le plus bas). Pour chaque objet : prix d'achat, revente visée, profit, retour sur investissement, volume 48 h, score sur 100 et verdict (Excellent, Bon, Moyen, Faible, Perte). Cliquez sur un objet pour ouvrir sa fiche. Pour les mods et arcanes, les prix, la médiane 48 h et le volume sont lus au rang max (indiqué sur la ligne, ex. `111 échanges · rang 10`). Le scan est échelonné (une requête toutes les 500 ms, soit 2 requêtes par seconde maximum) pour respecter la limite de 3 requêtes par seconde ; le bouton **Actualiser** relit les 8 objets un par un. Il n'est pas exhaustif et les spreads ne s'exécutent pas seuls ; pour une veille automatique en lecture seule, utilisez le gestionnaire d'annonces.
- **Calculateur achat-revente** : saisissez prix d'achat, prix de revente, quantité, et éventuellement médiane 48 h, meilleur vendeur, meilleur acheteur, volume et rang de maîtrise. Il affiche profit, marge, ROI, profit par échange, taxe en crédits à prévoir (500 crédits par platine reçu, séparée du profit en platine), prix de revente conseillé, score et avertissements. **Ajouter au journal** enregistre le trade localement.
- **Journal de trades** : suivez vos achats ouverts et vendus, marquez une vente (« Marquer vendue »), supprimez une ligne (deux clics) et consultez investi, profit réalisé, profit projeté, marge réalisée et meilleure vente. Le journal reste dans le stockage local et n'est pas envoyé à Warframe Market.
- **Guide de trading** : cinq méthodes (achat-revente sous la médiane, ensembles Prime, montée en rang, ducats et Baro Ki'Teer, gestion des annonces et du temps) et les faits vérifiés à connaître (limite 3 req/s, 3 annonces maximum, sous-cote de 1 platine, trades quotidiens = rang de maîtrise, reset 00:00 UTC, taxes en crédits, Baro toutes les deux semaines, 21 arcanes pour le rang 5, Rivens uniques, aucun gain garanti).

Les prix évoluent en continu ; les offres affichées ne sont que les meilleures offres en ligne au moment de la requête.

## 8. Arsenal & Codex (`#/arsenal`)

- **Onglets** : Warframes (128, Archwings inclus) et Armes (644). Le Codex provient de WarframeStatus (données WFCD).
- **Recherche** : nom, description, aptitudes.
- **Filtres** : Prime / non-Prime, catégorie d'arme, statut de progression (possédés, maîtrisés). Un tri est disponible.
- **Progression locale** : le bandeau supérieur affiche votre progression de maîtrise et de possession. C'est un suivi **manuel**, stocké dans votre navigateur : Digital Extremes n'expose pas d'API publique d'inventaire de compte.
- **Cartes** : image, nom, type, rang de maîtrise, badges Prime / Chambré / Archwing, statistiques clés, boutons rapides **Possédé** et **Maîtrisé**.
- **Afficher plus** : charge les cartes suivantes par pages pour garder l'interface fluide.
- **Fiche détaillée** : cliquez sur une carte pour ouvrir un panneau latéral (fermeture par Échap ou clic sur le fond) :
  - présentation, description, badges et statistiques (santé, bouclier, armure, énergie, vitesse pour les Warframes ; dégâts et répartition, critique, statut, cadence, chargeur, rechargement, précision, déclencheur, disposition pour les armes) ;
  - passive et aptitudes avec leurs images pour les Warframes ;
  - fabrication : coût en crédits, temps, composants ; informations d'introduction ;
  - boutons **Marquer possédé** / **Marquer maîtrisé**.

Les boutons de possession et de maîtrise sont indépendants : vous pouvez marquer un objet comme possédé sans le marquer maîtrisé, ou l'inverse.

## 9. Inventaire (`#/inventory`)

L'Inventaire rassemble l'équipement, les reliques, les objets Prime, les mods, les arcanes, les ressources et les devises. **Tout est conservé localement sur cet appareil.** Même avec Warframe ouvert et votre compte connecté, aucune API publique n'expose l'inventaire du compte : TennoAtlas ne lit pas le jeu, sa mémoire, son journal, vos identifiants Digital Extremes ni un outil tiers. Les seules sources sont votre **saisie**, un **fichier JSON/CSV local** et vos **annonces de vente Warframe Market**.

Le bandeau supérieur résume toujours les cinq familles : Équipement, Reliques, Prime, Mods & arcanes, Ressources & pièces. Six onglets détaillent ensuite le stock.

### Équipement

- Les Warframes et armes cochés « Possédé » dans l'Arsenal.
- Filtrez (Warframes / Armes), recherchez, marquez un objet **Maîtrisé** directement sur sa carte ou retirez-le de l'équipement possédé. Un bouton ouvre l'Arsenal.

### Reliques

- **Catalogue** : 840 reliques du Néant (données de drop WFCD + noms, icônes et statut voûté Warframe Market). Le stock est suivi par relique et par raffinement : Intacte, Exceptionnelle, Sans défaut, Radieuse.
- **Ajouter une relique** : recherchez par nom, code ou palier (par exemple « Axi A1 »), puis choisissez le raffinement possédé. Chaque clic ajoute une copie.
- **Synthèse** : copies possédées, références distinctes, valeur estimée en ducats (valeur moyenne des récompenses), copies voûtées, traces du Néant stockées et plafond selon le rang de maîtrise.
- **Mes reliques** : filtrez par palier (Tout, Lith, Meso, Neo, Axi, Requiem, Vanguard) et, si votre stock en contient, par **Voûtées** ; recherchez dans votre stock. Chaque carte affiche les quantités par raffinement. Le premier clic sur une carte ouvre la fiche et sélectionne le raffinement le plus haut possédé ; les contrôles − / + se font dans la fiche.
- **Fiche & planificateur** : sélectionnez une relique pour voir ses récompenses (rareté, chance, ducats), leur valeur moyenne et le coût cumulé pour passer les copies en Radieuse (25 traces pour Exceptionnelle, 50 Sans défaut, 100 Radieuse). Une relique non raffinable (Requiem Eterna) affiche un seul état et aucun plan Radieuse. Le planificateur indique aussi :
  - vos quantités par raffinement et les traces manquantes pour tout passer en Radieuse ;
  - le plafond de traces selon le rang de maîtrise simulé (100 + 50 × MR, soit 600 à MR 10) ;
  - la chance d'obtenir une **récompense ciblée** par ouverture, la chance à plusieurs joueurs (1 à 4) qui ouvrent la même relique au même raffinement, et le nombre d'essais pour atteindre 90 % (en solo comme à plusieurs).
- Les probabilités, coûts et valeurs en ducats sont **indicatifs** ; ils viennent du catalogue Warframe Market et des données de drop WFCD.

### Prime

- **Ensembles** : 166 ensembles Prime du catalogue, avec complétion (par exemple 2/4 pièces), pièces manquantes et valeur manquante en ducats. Filtrez **Tous**, **À compléter** ou **Complets** et recherchez un ensemble. Les ensembles presque complets s'affichent en premier, puis les complets. Un ensemble est **Complet** quand toutes ses pièces sont en stock.
- **Pièces** : 605 pièces et blueprints Prime. La complétion tient compte des pièces en double (par exemple Dual Kamas Prime : 2 lames, 1 plan, 2 manches). Ajustez la quantité possédée avec − / + ou au clavier ; les pièces possédées s'affichent en premier. Chaque pièce indique son type et sa valeur en ducats.
- **Synthèse** : pièces possédées, unités, valeur totale en ducats, ensembles complets sur 166. Les ensembles sont éclatés en pièces (Châssis, Neuroptiques, Systèmes, plan principal…) ; la composition des 166 ensembles vient de Warframe Market, avec un repli par préfixe pour les nouveautés. Les pièces de Warframe Prime sont enregistrées sous la clé `…Component` attendue par la Forge, pour que le stock Prime soit reconnu. Les anciennes clés `…Blueprint` d’un stock plus ancien sont migrées automatiquement.

### Mods & arcanes

- Recherchez un mod ou un arcane dans le catalogue Warframe Market (rivens et faux objets de pool exclus), puis ajustez la quantité possédée. La recherche accepte aussi les tags et les noms anglais.
- La synthèse affiche le nombre de références et d'exemplaires possédés.
- Les **rangs ne sont pas suivis** : la quantité compte les copies, tous rangs confondus. La mention « Rang max possible » rappelle le rang maximal du mod, pas le rang possédé.

### Ressources & pièces

- Votre stock de ressources, composants et blueprints. Des badges distinguent **Ressource**, **Composant** et **Blueprint**, avec le nombre de recettes de la Forge qui utilisent chaque élément.
- **Ajouter au stock** : recherchez un élément (par exemple « Orokin Cell », « Salvage », « Neuroptics ») puis cliquez sur le résultat ; il est ajouté avec une unité et le champ se vide pour enchaîner.
- **Ajuster** : saisissez la quantité au clavier ou utilisez − / + ; le bouton corbeille remet la ligne à zéro. Chaque modification est enregistrée immédiatement sur l'appareil (2 000 000 000 maximum par élément, assez pour les crédits, l'Endo et le Kuva).
- **Devises & divers** : 8 compteurs locaux : platine, crédits, ducats, aya, **aya royal**, traces du Néant, endo et kuva. La Forge ne les consomme pas automatiquement ; les traces servent au planificateur de reliques.
- Les reliques, pièces Prime, mods et devises sont gérés dans leurs onglets respectifs et n'apparaissent pas dans la liste des ressources.

### Import

- **Fichier JSON ou CSV** : 1 Mo maximum. CSV accepté avec l'en-tête `key,name,quantity` (ou `name,quantity`) ; JSON `{ "inventory": { "clé": quantité } }` ou `{ "items": [ { "key", "quantity" } ] }`. Un aperçu obligatoire montre l'objet, la clé, la quantité actuelle et la quantité finale (30 premières références).
- **Coller un inventaire** : collez le texte CSV ou JSON puis cliquez sur **Analyser le texte**.
- **Modes d'application** : **Compléter (maximum)** conserve, pour chaque référence, la plus grande quantité entre le stock actuel et l'import, sans rien supprimer ; **Remplacer** remet l'inventaire complet à l'import. L'inventaire accepte jusqu'à 5 000 entrées, y compris en saisie manuelle (une nouvelle référence au-delà est refusée avec un message). Le texte collé est limité à 1 Mo.
- **Exporter mon inventaire (CSV)** : télécharge un fichier `key,name,quantity` local, trié en français et protégé contre les formules tableur. **Vos fichiers restent sur cet appareil. Aucun jeton, mot de passe ou cookie n'est exporté.**
- **Annonces de vente Warframe Market** : connectez-vous d'abord dans l'onglet Marché, puis cliquez sur **Lire mes annonces de vente**. Une seule lecture a lieu, à votre clic. Chaque annonce de vente indique au moins la quantité listée : c'est une **possession minimale estimée**, jamais une preuve ni l'inventaire complet. Le mode **Compléter** est imposé pour ces annonces (pas de remplacement). Le raffinement d'une relique est précisé sur l'annonce ; un ensemble Prime est éclaté en pièces avec leurs multiplicités ; les mods et arcanes comptent des copies, tous rangs confondus. Les annonces d'**achat**, les rivens et objets hors périmètre (badge « hors périmètre »), les objets inconnus et les reliques sans raffinement reconnu sont ignorés et comptés dans l'aperçu.

Limites : les quantités ne sont jamais lues dans le jeu et un stock vide au premier lancement est normal. Les annonces de vente peuvent être masquées ou incomplètes : elles ne donnent qu'un minimum. Les valeurs en ducats, les chances et les coûts en traces sont indicatifs. La composition des ensembles Prime est statique pour les 166 ensembles connus ; un nouvel ensemble utilise le repli par préfixe.

## 10. Forge & Fabrication (`#/foundry`)

La Forge transforme un objectif (« je veux Excalibur et Soma Prime ») en liste de composants à réunir, puis suit vos fabrications avec un chronomètre local.

### Objectifs et plan de fabrication

- **Ajouter un objectif** : depuis le catalogue (**Cibler**), depuis la fiche d'une recette (**Ajouter aux objectifs**) ou depuis Progression (**Ajouter à la forge**). Un objet déjà ciblé augmente sa quantité. Maximum 24 objectifs, quantité de 1 à 99 par objectif.
- **Ce qu'il vous manque** : la Forge cumule les besoins de tous les objectifs (quantité × composants), les compare à votre stock et affiche les éléments à réunir, triés par manque décroissant. Le bandeau indique les composants réunis, les unités manquantes et le pourcentage des unités nécessaires déjà en stock.
- **Mes objectifs** : ajustez la quantité avec − / +, ouvrez la fiche avec l'icône recette ou retirez l'objectif avec la corbeille.

### Règles d'une recette

- Chaque Warframe ou arme est fabriqué à partir des composants fournis par WarframeStatus (WFCD) : blueprint, pièces (Châssis, Neuroptics, Canon, Crosse…) et ressources.
- **Un blueprint est consommé** : un blueprint de Warframe ou d'arme sert à une seule unité ; la quantité requise est multipliée par le nombre d'unités à fabriquer, comme les autres composants.
- **Les autres composants sont consommés** : la quantité requise est multipliée par le nombre d'unités à fabriquer.
- **Sous-recettes non fournies** : l'API ne donne pas la recette des pièces (Châssis, Canon, etc.). Déclarez ces pièces dans votre stock (page Inventaire) ou via la fiche de recette.
- Les noms de ressources des recettes sont en anglais (par exemple « Orokin Cell »), comme dans les données WFCD.

### Lancer, suivre et récupérer une fabrication

1. Ouvrez la fiche d'une recette dans le catalogue. La fiche affiche le coût en crédits, le temps, la quantité à fabriquer, chaque composant avec requis / stock / manque, les lieux d'obtention (drops) et le stock prêt pour cette quantité.
2. Ajustez votre stock directement dans la fiche (champ de quantité, **Marquer le blueprint possédé**), puis cliquez sur **Lancer la fabrication** dès que tout est réuni.
3. Chaque unité crée une fabrication distincte dans **Fabrications en cours** : 10 unités maximum par lancement et 24 fabrications en file au total. Les composants (blueprint compris) sont déduits immédiatement.
4. Le **chronomètre est local** : il repose sur l'heure de l'ordinateur et continue après un rechargement de la page. Il n'est **pas synchronisé avec le jeu** : la fabrication réelle reste à lancer dans Warframe.
5. Quand le chronomètre est terminé, **Récupérer** ajoute l'objet à votre équipement possédé et décrémente l'objectif correspondant. **Annuler** retire la fabrication et restitue tous les composants consommés, blueprint compris.

### Catalogue fabricable

- **677 recettes** (Warframes et armes dont les composants sont fournis par WFCD), chargées avec le codex de l'Arsenal.
- Recherche (nom, type, composants), filtres Tous / Warframes / Armes, Tous / Prêts / À compléter, tris A → Z, Z → A, MR croissant, Fabrication la plus rapide.
- 24 recettes par page ; chaque carte indique le type, le rang requis, le coût, le temps, le nombre de composants manquants et un bouton **Cibler**. Cliquez sur la carte pour ouvrir la fiche.

La Forge ne lit jamais votre compte et ne déclenche aucune action dans Warframe.

## 11. Progression & Statistiques (`#/progress`)

Cette page rassemble vos chiffres de collection et vous aide à voir ce qu'il reste à apprendre ou à obtenir.

### Rang de maîtrise estimé

- **Calcul** : chaque objet coché « Maîtrisé » rapporte ses points au rang maximal : 200 points par rang pour un Warframe (6 000 au rang 30), 100 points par rang pour une arme (3 000 au rang 30 ; 4 000 pour les armes surclassées à 40 rangs, par exemple Kuva, Tenet ou Coda). Les objets non maîtrisables sont exclus.
- **Seuils** : rang n = 2 500 × n² jusqu'à MR 30 (2 250 000 points), puis 147 500 points par rang légendaire jusqu'à Légendaire 6 (MR 36, 3 135 000 points).
- **Prochain palier** : la page indique les points manquants pour le rang suivant et propose, parmi les objets du codex accessibles à votre rang, les mieux valorisés à apprendre en priorité. Les pastilles d'objets sont cliquables pour vérifier leur état.
- **Estimation** : le calcul repose sur le codex et votre suivi local. La Carte stellaire, les junctions, les intrinsèques Railjack/Drifter et les compagnons ne sont pas comptés ; le rang affiché peut donc différer de votre rang en jeu.

### Vos statistiques

- **Vue d'ensemble** : Warframes, armes et objets Prime possédés et maîtrisés, objets restant à maîtriser, stock déclaré, objectifs de forge, fabrications et veille marché.
- **Maîtrise par catégorie** : barre de complétion par catégorie (Warframes, Archwings, Primaires, Secondaires, Mêlée, Archi-fusils, Archi-mêlées, Prime) avec objets maîtrisés, possédés et total.
- **Ce qu'il vous manque pour progresser** : liste des objets du codex non maîtrisés, filtrable par Warframes / Armes, avec option « Inclure les objets verrouillés (MR insuffisant) ». Chaque ligne indique l'état (Possédé ou À obtenir), le rang requis et les points gagnés. **Ajouter à la forge** crée un objectif de fabrication ; les objets sans recette sont signalés « Hors fabrication ». 12 lignes sont affichées, puis **Afficher plus**.

## 12. Paramètres (`#/settings`)

La page est organisée en cartes :

### Profil & préférences

- **Nom affiché** : bouton Enregistrer (32 caractères maximum).
- **Plateforme**, **langue des données**, **intervalle de rafraîchissement** : les changements sont immédiats et relancent les requêtes concernées. Le monde en direct se met à jour au moins toutes les 15 secondes, même si l'intervalle demandé est plus court.

### Superposition

- **Aperçu illustratif** reflétant vos réglages.
- **Opacité du panneau** : curseur de 50 % à 100 %.
- **Sections affichées** : mode compact, cycles planétaires, fissures du Néant, Baro Ki'Teer & Varzia.
- **Clic à travers** (bureau uniquement) : les clics de souris traversent la superposition. Pour reprendre la main, appuyez sur `Ctrl+Maj+O` pour masquer la superposition, puis désactivez l'option dans les Paramètres (ou utilisez directement la fenêtre principale, qui reste cliquable).
- **Boutons bureau** : Afficher, Basculer, Masquer. En navigateur : **Ouvrir la superposition** (popup).
- Rappel : la superposition reste visible au-dessus de Warframe en mode fenêtré ou sans bordure ; le plein écran exclusif peut la masquer.

### Connexions & API

- Trois lignes : WarframeStatus (`/heartbeat`), Warframe Market (`/v2/versions`), WFCD · jsDelivr (`package.json`).
- Bouton **Tester** : relance les vérifications et affiche le statut, un détail et la latence en millisecondes.

### Données & confidentialité

- **Exporter mes données** : télécharge `tennoatlas-sauvegarde-AAAA-MM-JJ.json`.
- **Importer une sauvegarde** : remplace les préférences et la progression locale par le contenu du fichier (1 Mo maximum, application `TennoAtlas` obligatoire).
- **Zone de réinitialisation** : « Effacer la progression locale » (maîtrise, possession, favoris, suivi marché, inventaire déclaré, objectifs de forge, fabrications, journal de trades et alertes de prix ; les réglages restent) ou « Tout réinitialiser » (progression et réglages). Une confirmation en deux temps est demandée.

Contenu d'une sauvegarde (format v2, `formatVersion: 2`) : `platform`, `language`, `displayName`, `refreshSeconds`, `overlay` (opacité, compact, sections, clic à travers), `favorites`, `tracked`, `mastered`, `owned`, `inventory`, `foundryGoals`, `foundryJobs`, `tradeJournal`, `priceAlerts`. Les sauvegardes v1 plus anciennes restent importables : les champs absents sont simplement ignorés. Le jeton de session Warframe Market n'est jamais exporté, et un jeton expiré n'est pas restauré au rechargement.

### À propos de TennoAtlas

Version, technologies, rappels de sécurité (aucune lecture mémoire, aucune injection, aucune automatisation), liens vers les documentations des API et mention de non-affiliation.

## 13. La superposition

### En mode bureau

- Ouvrez-la avec le bouton **Superposition** de la barre latérale, de la barre supérieure ou des Paramètres, ou avec le raccourci global **`Ctrl+Maj+O`**.
- La fenêtre est transparente, sans bordure, toujours au premier plan et absente de la barre des tâches.
- **Déplacer** : faites glisser l'en-tête (zone avec l'emblème et le nom).
- **Boutons de l'en-tête** :
  - cadenas : active ou désactive le **clic à travers** ;
  - flèche circulaire : actualise les données ;
  - croix (ou `Alt+F4` sur la superposition en bureau) : masque la superposition sans quitter l'application (elle reste en mémoire ; `Ctrl+Maj+O` ou le bouton principal la réaffiche).
- **Contenu** : cycles planétaires (Cetus, Vallis, Cambion, Zariman, Duviri), fissures actives triées par expiration (4 maximum, 3 en mode compact), voyageurs Baro/Varzia en visite ou en approche.
- **Opacité et sections** : réglables dans Paramètres → Superposition. L'opacité modifie les fonds, pas la lisibilité du texte.
- **Mode clic à travers** : une fois activé, la souris traverse le panneau et vous ne pouvez plus cliquer dessus. Masquez-le avec `Ctrl+Maj+O`, puis désactivez l'option dans Paramètres → Superposition pour qu'il redevienne cliquable. L'état est conservé tant que la fenêtre reste masquée ; il est remis à désactivé au prochain lancement de l'application.
- En cas de perte de réseau avec des données déjà chargées, la superposition affiche les dernières données connues et un bandeau « Mise à jour impossible ». Sans aucune donnée, elle propose **Réessayer**.
- **Warframe** : utilisez le mode fenêtré ou sans bordure. Le plein écran exclusif peut recouvrir la superposition.

### En mode navigateur

- Le bouton ouvre `/overlay.html` dans une fenêtre popup (environ 420 × 780).
- Le panneau est sombre et lisible dans la popup ; le clic à travers et le raccourci global sont réservés au bureau.
- La croix ferme la popup. Si rien ne s'ouvre, autorisez les pop-ups pour `localhost:3002`.

## 14. Dépannage

| Symptôme | Cause probable | Solution |
| --- | --- | --- |
| « Données indisponibles » sur une page | Service distant momentanément indisponible, coupure réseau ou limite de requêtes (429). | Ouvrez Paramètres → Connexions & API → **Tester**. Attendez quelques instants puis **Réessayer**. |
| La croix de la fenêtre affiche un message | Comportement normal en mode bureau. | Choisissez **Réduire** pour garder l'application ouverte ou **Quitter pour de bon** pour l'arrêter. |
| Un stock, un objectif ou une fabrication a disparu après un rechargement | Données locales perdues (navigation privée, autre navigateur ou autre appareil) ou réinitialisées. | Le stock, les objectifs et les fabrications restent dans le `localStorage` de ce navigateur ; utilisez Paramètres → **Exporter mes données** / **Importer une sauvegarde** pour les sauvegarder ou les transférer. |
| Le rang de maîtrise estimé diffère du jeu | L'estimation ne compte que le codex (hors Carte stellaire, junctions, intrinsèques et compagnons). | Utilisez-le comme indicateur de progression et cochez les objets maîtrisés dans l'Arsenal pour l'affiner. |
| Le chronomètre de forge ne correspond pas au jeu | Le chronomètre est local et non synchronisé avec Warframe. | Utilisez **Annuler** puis relancez, ou attendez la fin ; la récupération reste manuelle. |
| Une pièce de recette (Châssis, Canon…) est introuvable dans le catalogue | Les sous-recettes des pièces ne sont pas fournies par l'API. | Déclarez la pièce dans Inventaire ou directement via la fiche de forge. |
| La superposition ne s'affiche pas par-dessus Warframe | Plein écran exclusif, ou superposition masquée. | Passez Warframe en mode fenêtré/sans bordure, puis `Ctrl+Maj+O` (bureau) ou bouton Superposition. |
| La superposition est visible mais ne réagit pas aux clics | Le clic à travers est actif. | `Ctrl+Maj+O` pour la masquer, puis Paramètres → Superposition → désactivez **Clic à travers**. |
| `Ctrl+Maj+O` ne fait rien (bureau) | Raccourci déjà utilisé par un autre logiciel. | Utilisez les boutons de l'application. Le conflit est signalé dans la console au démarrage. |
| La popup de superposition ne s'ouvre pas (navigateur) | Pop-ups bloquées. | Autorisez les pop-ups pour `localhost:3002` ou ouvrez directement `http://localhost:3002/overlay.html`. |
| L'export de sauvegarde échoue | Téléchargement Blob indisponible dans certains contextes intégrés. | Réessayez depuis le navigateur sur `http://localhost:3002` (Paramètres → Exporter mes données). |
| Un objet du marché affiche des prix incohérents | Rangs mélangés pour un mod ou un arcane. | Sélectionnez le rang souhaité dans la fiche : les offres, la médiane 48 h, la courbe et l'alerte sont alors filtrées sur ce rang. Le scanner et la veille utilisent le rang max ; le radar sépare chaque rang. |
| Le bouton **Mettre à jour N annonces** est désactivé | Non connecté, analyse en cours, aucune action à faire ou annonces du compte non chargées. | Connectez-vous dans **Compte Warframe Market**, attendez la fin de l'analyse (8 objets), vérifiez **Mes annonces** puis **Actualiser** si besoin. Un objet sans marge positive n'est pas proposé. |
| Le lot d'écritures s'arrête avec un message de limite ou de session | Session expirée (401), limite de débit (429) ou trop de connexions (509). | Le gestionnaire s'arrête sans relance. Attendez un instant, reconnectez-vous si nécessaire, puis relancez le lot ; les actions déjà réussies sont à jour et ne seront pas renvoyées. |
| Un libellé de mission, faction ou nœud reste en anglais | L'API ne fournit pas de traduction pour ce libellé. | Comportement connu ; les libellés courants sont traduits localement. |

## 15. Confidentialité et limites

- **Aucune donnée envoyée à TennoAtlas** : le projet n'exploite aucun serveur. Vos réglages et progression locale restent dans le `localStorage` de votre navigateur ou de la WebView.
- **Pas de lecture mémoire ni d'injection** : TennoAtlas ne touche pas au processus de Warframe. L'utilisation d'outils tiers se fait sous votre responsabilité ; consultez les conditions d'utilisation du jeu.
- **Données de compte** : la possession, la maîtrise, l'inventaire (équipement, reliques, Prime, mods, arcanes, ressources, devises), les objectifs et les fabrications sont locaux ; aucune donnée de compte Digital Extremes n'est demandée. L'inventaire vient de votre saisie, d'un fichier ou de vos annonces de vente Warframe Market (jeton local, jamais exporté). TennoAtlas ne lit ni le jeu, ni sa mémoire, ni son journal, même jeu ouvert et compte connecté.
- **Gestionnaire d'annonces** : aucune écriture automatique ni périodique. Les seules écritures sont vos propres annonces Warframe Market, après clic et confirmation explicite, une toutes les 0,7 s (1,43 requête par seconde), avec arrêt sans relance sur 401, 429 ou 509. Aucun message `/w` et aucun échange dans le jeu ne sont automatisés.
- **Non-affiliation** : TennoAtlas n'est affilié ni à Digital Extremes ni à Warframe Market. Warframe et ses contenus appartiennent à Digital Extremes.

Pour aller plus loin : [README](../README.md), [Architecture](ARCHITECTURE.md), [API](API.md).
