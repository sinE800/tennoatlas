# Guide utilisateur de TennoScope

TennoScope est un compagnon pour Warframe. Il affiche le monde en direct, les fissures, les prix du marché communautaire, un arsenal, votre inventaire local, la forge, votre progression et ses statistiques, ainsi que l'analyse de vos reliques. Tout est en français, les données de jeu viennent d'API publiques, et votre progression locale reste sur votre appareil.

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

> L'installateur Windows n'a pas été compilé dans l'environnement de développement Linux. La première compilation sur votre machine peut prendre plusieurs minutes.

## 2. Premier lancement

1. Ouvrez **Paramètres** (icône engrenage dans la barre latérale ou en bas du tiroir mobile).
2. Dans **Profil & préférences** :
   - saisissez le nom affiché sur le tableau de bord (32 caractères maximum) ;
   - choisissez la plateforme : **PC**, **PlayStation**, **Xbox** ou **Nintendo Switch** ;
   - choisissez la langue des données : **Français** ou **English** (l'interface reste en français) ;
   - choisissez l'intervalle de rafraîchissement du monde : 30 s, 60 s, 2 min ou 5 min.
3. La carte **Connexions & API** teste automatiquement WarframeStatus, Warframe Market, WFCD et AlecaFrame. Tous les services doivent être « En ligne », sauf AlecaFrame qui affiche « Sans jeton » tant que vous n'avez pas importé de reliques.
4. Revenez au **Pont de commandement** pour voir les données en direct.

> **Plateformes non-PC :** WarframeStatus redirige PlayStation, Xbox et Switch vers les données PC, qui sont communes. TennoScope suit cette redirection dans le navigateur comme en mode bureau ; choisir PS4, Xbox ou Switch affiche donc le même monde en direct que PC.

## 3. Se repérer

| Zone | Rôle |
| --- | --- |
| **Barre latérale** (≥ 1024 px) | Navigation entre les 10 sections, regroupées en Pilotage, Progression, Exploration et Système ; carte « Superposition », profil local en bas. En dessous de 1024 px, ouvrez le menu avec le bouton en haut à gauche. |
| **Barre supérieure** | Titre de la section, indicateur « Données en direct », chip de plateforme (cliquez pour ouvrir les Paramètres), bouton **Rafraîchir** (recharge toutes les données affichées) et bouton **Superposition**. |
| **Rail droit** (≥ 1440 px, sauf Paramètres) | Résumé permanent : cycles, voyageurs, resets, fissures. |
| **Contenu principal** | La section active. |

Raccourcis et accessibilité :

- **Échap** ferme le menu mobile, les fenêtres de détail et les modales.
- **Tab** parcourt les éléments interactifs ; un lien « Aller au contenu principal » apparaît au premier focus clavier.
- Le tiroir mobile piège le focus tant qu'il est ouvert.
- Les animations sont réduites automatiquement si votre système le demande.

## 4. Le Pont de commandement (`#/dashboard`)

C'est votre cockpit :

- **Héros de bienvenue** : votre pseudo local, l'état de synchronisation, l'emblème animé, les boutons « Ouvrir la superposition » et « Explorer le marché ».
- **Progression locale** : nombre d'objets maîtrisés, possédés, suivis sur le marché et favoris. Ces compteurs viennent uniquement de votre suivi local.
- **Cycles en direct** : Cetus, Vallis, Cambion, Zariman, Earth et Duviri, avec état et compte à rebours.
- **Priorités** : Sortie, Chasse Archon, Arbitrage, Steel Path, Baro Ki'Teer et Varzia, selon leur disponibilité.
- **Prochaines fissures** : les quatre fissures actives qui ferment le plus tôt, avec lien vers la page Fissures.
- **Veille marché** : les derniers objets suivis et leurs meilleurs prix.
- **Accès rapides** : raccourcis vers Monde, Fissures, Marché, Arsenal, Reliques, Inventaire, Forge et Progression.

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

Cette section interroge Warframe Market en lecture seule.

### Chercher et filtrer

- Le champ de recherche ignore les accents et la casse. Il cherche dans le nom français, le nom anglais et le slug (par exemple « Ash Prime », « mire rampante », « axi a2 »).
- Les filtres de catégorie regroupent les objets par type (ensembles, warframes, armes, mods, reliques, arcanes, etc., selon les tags de l'API).
- La liste montre les résultats avec vignette, nom localisé et type. Une sélection vedette est chargée automatiquement à l'ouverture (Ash Prime Set, Wisp Prime Set, Arcane Energize, Primed Continuity, Nikana Prime Set, selon disponibilité).
- Utilisez **Effacer la recherche** pour revenir à la sélection complète.

### Lire une fiche

Sélectionnez un objet dans la liste. La fiche affiche :

- l'image, le nom, la description, le type, la rareté, les ducats, le rang de maîtrise requis et la taxe d'échange ;
- le **meilleur prix de vente** (offre la moins chère) et le **meilleur prix d'achat** (offre la plus élevée), leur écart (spread) et le prix médian des dernières 48 h ;
- un graphique SVG de l'évolution du prix médian sur 48 h ;
- le **carnet d'ordres** : jusqu'à cinq offres de vente et cinq offres d'achat de joueurs en ligne, avec pseudo, statut, quantité, prix et réputation ;
- pour les mods et arcanes, un **sélecteur de rang** : changez de rang pour comparer des offres comparables.

Actions disponibles :

- **Suivre le prix / Suivi** : ajoute ou retire l'objet de votre veille (24 objets maximum). La veille apparaît sur cette page et dans le bloc **Veille marché** du tableau de bord.
- **Copier le message `/w`** : copie un message prêt à coller dans le chat Warframe pour contacter le vendeur ou l'acheteur, par exemple :

  ```text
  /w Pseudo Hi! I want to buy: "Ash Prime Set" for 40 platinum. (warframe.market)
  ```

  TennoScope n'envoie aucun message et ne passe aucune commande : vous collez et envoyez vous-même dans le jeu.
- **Ouvrir sur Warframe Market** : ouvre la page officielle de l'objet dans votre navigateur.
- **Actualiser** dans la fiche : relance les ordres et statistiques.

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

L'Inventaire rassemble ce que vous possédez et ce que vous avez en stock. **Tout est déclaré et conservé localement** : Warframe n'expose pas d'API publique d'inventaire de compte.

- **Équipement** : les Warframes et armes cochés « Possédé » dans l'Arsenal. Vous pouvez filtrer (Warframes / Armes), rechercher, marquer un objet **Maîtrisé** directement sur sa carte ou le retirer de l'équipement possédé. Un bouton ouvre l'Arsenal.
- **Ressources & pièces** : votre stock de ressources, composants et blueprints. Des badges distinguent Ressource, Composant et Blueprint, avec le nombre de recettes de la Forge qui utilisent chaque élément.
  - **Ajouter au stock** : recherchez un élément (par exemple « Orokin Cell », « Salvage », « Neuroptics ») puis cliquez sur le résultat ; il est ajouté avec une unité et le champ se vide pour enchaîner.
  - **Ajuster** : saisissez la quantité au clavier ou utilisez − / + ; le bouton corbeille remet la ligne à zéro. Chaque modification est enregistrée immédiatement sur l'appareil (1 000 000 maximum par élément).
  - Les compteurs « Mon stock », les filtres (Tout, Ressources, Composants, Blueprints) et la recherche facilitent le tri.
- **Reliques** : résumé des reliques importées depuis la page Reliques (ou de l'exemple de démonstration) : total, répartition par palier et nombre de radieuses. Ce résumé vit uniquement en session et n'est jamais écrit dans le stockage permanent.

Limites : le catalogue des recettes sert de référence pour les noms et les images ; les quantités ne sont jamais lues dans le jeu. Un stock vide au premier lancement est normal.

## 10. Forge & Fabrication (`#/foundry`)

La Forge transforme un objectif (« je veux Excalibur et Soma Prime ») en liste de composants à réunir, puis suit vos fabrications avec un chronomètre local.

### Objectifs et plan de fabrication

- **Ajouter un objectif** : depuis le catalogue (**Cibler**), depuis la fiche d'une recette (**Ajouter aux objectifs**) ou depuis Progression (**Ajouter à la forge**). Un objet déjà ciblé augmente sa quantité. Maximum 24 objectifs, quantité de 1 à 99 par objectif.
- **Ce qu'il vous manque** : la Forge cumule les besoins de tous les objectifs (quantité × composants), les compare à votre stock et affiche les éléments à réunir, triés par manque décroissant. Le bandeau indique les composants réunis, les unités manquantes et le pourcentage des unités nécessaires déjà en stock.
- **Mes objectifs** : ajustez la quantité avec − / +, ouvrez la fiche avec l'icône recette ou retirez l'objectif avec la corbeille.

### Règles d'une recette

- Chaque Warframe ou arme est fabriqué à partir des composants fournis par WarframeStatus (WFCD) : blueprint, pièces (Châssis, Neuroptics, Canon, Crosse…) et ressources.
- **Un blueprint est réutilisable** : il doit être présent en stock (1 exemplaire suffit, même pour plusieurs unités), n'est pas multiplié par la quantité et n'est jamais consommé.
- **Les autres composants sont consommés** : la quantité requise est multipliée par le nombre d'unités à fabriquer.
- **Sous-recettes non fournies** : l'API ne donne pas la recette des pièces (Châssis, Canon, etc.). Déclarez ces pièces dans votre stock (page Inventaire) ou via la fiche de recette.
- Les noms de ressources des recettes sont en anglais (par exemple « Orokin Cell »), comme dans les données WFCD.

### Lancer, suivre et récupérer une fabrication

1. Ouvrez la fiche d'une recette dans le catalogue. La fiche affiche le coût en crédits, le temps, la quantité à fabriquer, chaque composant avec requis / stock / manque, les lieux d'obtention (drops) et le stock prêt pour cette quantité.
2. Ajustez votre stock directement dans la fiche (champ de quantité, **Marquer le blueprint possédé**), puis cliquez sur **Lancer la fabrication** dès que tout est réuni.
3. Chaque unité crée une fabrication distincte dans **Fabrications en cours** : 10 unités maximum par lancement et 24 fabrications en file au total. Les composants hors blueprint sont déduits immédiatement.
4. Le **chronomètre est local** : il repose sur l'heure de l'ordinateur et continue après un rechargement de la page. Il n'est **pas synchronisé avec le jeu** : la fabrication réelle reste à lancer dans Warframe.
5. Quand le chronomètre est terminé, **Récupérer** ajoute l'objet à votre équipement possédé et décrémente l'objectif correspondant. **Annuler** retire la fabrication et restitue les composants consommés (le blueprint n'est jamais rendu puisqu'il n'a pas été consommé).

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

- **Vue d'ensemble** : Warframes, armes et objets Prime possédés et maîtrisés, objets restant à maîtriser, stock déclaré, objectifs de forge, fabrications, reliques importées et veille marché.
- **Maîtrise par catégorie** : barre de complétion par catégorie (Warframes, Archwings, Primaires, Secondaires, Mêlée, Archi-fusils, Archi-mêlées, Prime) avec objets maîtrisés, possédés et total.
- **Ce qu'il vous manque pour progresser** : liste des objets du codex non maîtrisés, filtrable par Warframes / Armes, avec option « Inclure les objets verrouillés (MR insuffisant) ». Chaque ligne indique l'état (Possédé ou À obtenir), le rang requis et les points gagnés. **Ajouter à la forge** crée un objectif de fabrication ; les objets sans recette sont signalés « Hors fabrication ». 24 lignes sont affichées, puis **Afficher plus**.

### Statistiques AlecaFrame (facultatif)

Vous pouvez enrichir la page avec les statistiques de compte suivies par AlecaFrame, via un jeton public « Stats » en lecture seule :

1. Dans AlecaFrame : onglet **Stats** → **Create Public Link**, cochez les sections à partager (échanges, platine, ducats, Endo, crédits, données du compte, Aya, reliques, Vitus), puis générez et copiez le jeton.
2. Dans TennoScope, carte **Statistiques AlecaFrame** : collez le jeton, laissez ou décochez **Se souvenir du jeton pour cette session**, puis cliquez sur **Charger mes statistiques** (bouton **Actualiser** ensuite).
3. **Effacer le jeton** retire le jeton et les données de la page.

La carte affiche, quand le jeton est valide : le nom public et la date de mise à jour, les sections partagées, les compteurs (platine, crédits, Endo, ducats, Aya, Vitus, reliques ouvertes, échanges, rang de maîtrise, complétion) avec leur évolution depuis le premier relevé, des courbes pour le platine, les crédits, l'Endo et les ducats, et la synthèse des échanges (ventes, achats, volume de platine, objets les plus échangés, derniers échanges).

- Le jeton « Stats » est distinct du jeton « relics » de la page Reliques. Sans jeton, la carte reste un simple formulaire et le reste de la page fonctionne normalement.
- Jeton invalide : AlecaFrame répond HTTP 500 avec « Invalid token » ; TennoScope affiche un message invitant à vérifier qu'il s'agit d'un jeton public « Stats » valide. Une limite de débit (HTTP 429) est signalée séparément.
- Le jeton reste en session (jamais dans `localStorage` ni dans un export). TennoScope n'écrit rien et ne modifie aucun échange.

## 12. Reliques & AlecaFrame (`#/relics`)

Cette section est facultative. Elle permet d'importer l'inventaire de reliques de votre compte via l'API publique d'AlecaFrame, puis de l'analyser.

### Obtenir un jeton public AlecaFrame

1. Ouvrez AlecaFrame et allez dans l'onglet **Stats**.
2. Choisissez **Create Public Link**.
3. Cochez **uniquement « relics »** (reliques), puis générez le jeton.
4. Copiez le jeton obtenu.

Le jeton est en lecture seule et peut être révoqué à tout moment depuis AlecaFrame. Le lien vers la documentation officielle est présent dans l'écran de connexion et dans les Paramètres.

### Importer

1. Dans TennoScope, ouvrez **Reliques**.
2. Collez le jeton dans le champ prévu (l'icône œil permet de l'afficher ou de le masquer).
3. L'option **Se souvenir du jeton pour cette session** est cochée par défaut : le jeton et l'inventaire sont conservés en `sessionStorage` et disparaissent à la fermeture de l'application. Si vous la décochez, tout reste en mémoire de la page et disparaît dès que vous quittez l'écran.
4. Cliquez sur **Importer mon inventaire**.

En cas de jeton refusé, TennoScope affiche un message : vérifiez que le lien est bien public, qu'il inclut les reliques, qu'il n'a pas expiré et que le jeton a été copié en entier.

Pour découvrir l'écran sans jeton, cliquez sur **Essayer avec un exemple** : un inventaire fictif clairement marqué **« Démo · données fictives »** est affiché. Il ne contient aucune donnée de compte.

### Lire l'analyse

Une fois l'inventaire importé :

- **Bandeau d'état** : mode réel ou démo, date d'import, boutons **Actualiser** et **Déconnecter** (ou **Quitter la démo**).
- **Résumé** : nombre de reliques possédées, références uniques, reliques radiantes (nombre et pourcentage), valeur attendue totale en ducats.
- **Chargement des tables** : les chances WFCD (`Relics.json`, ~9 Mo) et les valeurs en ducats du catalogue Warframe Market sont chargées à la demande, uniquement quand un inventaire est présent. Un bandeau indique la progression ou une erreur partielle ; vos quantités restent exactes même si l'analyse échoue.
- **Filtres** : recherche par nom/code (« Axi A1 »), paliers (Lith, Meso, Neo, Axi, Requiem), raffinements (Intacte, Exceptionnelle, Impeccable, Radieuse), tri par nom, quantité ou valeur attendue.
- **Cartes** : nom, palier, raffinement, quantité possédée, valeur attendue en ducats et principales récompenses. Les reliques sont regroupées par palier ; chaque groupe affiche son total de reliques et sa valeur estimée.
- **Détail d'une relique** : cliquez sur une carte pour ouvrir une modale :
  - tableau des récompenses avec rareté, chance de sortie pour le raffinement sélectionné, valeur en ducats et contribution à la valeur attendue ;
  - **Comparateur des raffinements** : chances et valeur attendue pour Intacte, Exceptionnelle, Impeccable et Radieuse ;
  - fermeture par Échap ou clic sur le fond.

### Comprendre la valeur attendue

La valeur attendue en ducats est la somme, pour chaque récompense possible, de sa probabilité de sortie multipliée par sa valeur en ducats. Exemple simplifié : une récompense à 20 % valant 45 ducats apporte 9 ducats à l'espérance. Le total est ensuite multiplié par le nombre de reliques possédées.

Limites :

- seules les récompenses présentes dans le catalogue Warframe Market avec une valeur en ducats sont valorisées ; les crédits, l'Endo, le Kuva et les ressources sont exclus ;
- aucune conversion en platinium n'est faite ;
- il s'agit d'une espérance mathématique, pas d'une garantie de butin.

## 13. Paramètres (`#/settings`)

La page est organisée en cartes :

### Profil & préférences

- **Nom affiché** : bouton Enregistrer (32 caractères maximum).
- **Plateforme**, **langue des données**, **intervalle de rafraîchissement** : les changements sont immédiats et relancent les requêtes concernées. Le monde en direct se met à jour au moins toutes les 15 secondes, même si l'intervalle demandé est plus court.

### Superposition

- **Aperçu illustratif** reflétant vos réglages.
- **Opacité du panneau** : curseur de 50 % à 100 %.
- **Sections affichées** : mode compact, cycles planétaires, fissures du Néant, Baro Ki'Teer & Varzia.
- **Clic à travers** (bureau uniquement) : les clics de souris traversent la superposition. Pour reprendre la main, appuyez sur `Ctrl+Shift+O` pour masquer la superposition, puis désactivez l'option dans les Paramètres (ou utilisez directement la fenêtre principale, qui reste cliquable).
- **Boutons bureau** : Afficher, Basculer, Masquer. En navigateur : **Ouvrir la superposition** (popup).
- Rappel : la superposition reste visible au-dessus de Warframe en mode fenêtré ou sans bordure ; le plein écran exclusif peut la masquer.

### Connexions & API

- Quatre lignes : WarframeStatus (`/heartbeat`), Warframe Market (`/v2/versions`), WFCD · jsDelivr (`package.json`), AlecaFrame (test facultatif).
- Bouton **Tester** : relance les vérifications et affiche le statut, un détail et la latence en millisecondes.
- **Jetons AlecaFrame en session** : indique la présence des jetons reliques / Stats et permet de les effacer, ou d'ouvrir l'écran Reliques ou Progression.

### Données & confidentialité

- **Exporter mes données** : télécharge `tennoscope-sauvegarde-AAAA-MM-JJ.json`.
- **Importer une sauvegarde** : remplace les préférences et la progression locale par le contenu du fichier (1 Mo maximum, application `TennoScope` obligatoire).
- **Zone de réinitialisation** : « Effacer la progression locale » (maîtrise, possession, favoris, suivi marché, inventaire déclaré, objectifs de forge, fabrications ; les réglages restent) ou « Tout réinitialiser » (progression et réglages). Une confirmation en deux temps est demandée.
- Les jetons de session ne sont jamais exportés, importés ou réinitialisés par cette carte ; gérez-les dans Reliques, Progression ou dans la carte Connexions & API.

Contenu d'une sauvegarde (format v2, `formatVersion: 2`) : `platform`, `language`, `displayName`, `refreshSeconds`, `overlay` (opacité, compact, sections, clic à travers), `favorites`, `tracked`, `mastered`, `owned`, `inventory`, `foundryGoals`, `foundryJobs`. Les sauvegardes v1 plus anciennes restent importables : les champs absents sont simplement ignorés.

### À propos de TennoScope

Version, technologies, rappels de sécurité (aucune lecture mémoire, aucune injection, aucune automatisation), liens vers les documentations des API et mention de non-affiliation.

## 14. La superposition

### En mode bureau

- Ouvrez-la avec le bouton **Superposition** de la barre latérale, de la barre supérieure ou des Paramètres, ou avec le raccourci global **`Ctrl+Shift+O`**.
- La fenêtre est transparente, sans bordure, toujours au premier plan et absente de la barre des tâches.
- **Déplacer** : faites glisser l'en-tête (zone avec l'emblème et le nom).
- **Boutons de l'en-tête** :
  - cadenas : active ou désactive le **clic à travers** ;
  - flèche circulaire : actualise les données ;
  - croix : masque la superposition (elle reste en mémoire ; `Ctrl+Shift+O` ou le bouton principal la réaffiche).
- **Contenu** : cycles planétaires (Cetus, Vallis, Cambion, Zariman, Duviri), fissures actives triées par expiration (4 maximum, 3 en mode compact), voyageurs Baro/Varzia en visite ou en approche.
- **Opacité et sections** : réglables dans Paramètres → Superposition. L'opacité modifie les fonds, pas la lisibilité du texte.
- **Mode clic à travers** : une fois activé, la souris traverse le panneau et vous ne pouvez plus cliquer dessus. Masquez-le avec `Ctrl+Shift+O`, puis désactivez l'option dans Paramètres → Superposition pour qu'il redevienne cliquable. L'état est conservé lorsque la fenêtre est masquée.
- En cas de perte de réseau avec des données déjà chargées, la superposition affiche les dernières données connues et un bandeau « Mise à jour impossible ». Sans aucune donnée, elle propose **Réessayer**.
- **Warframe** : utilisez le mode fenêtré ou sans bordure. Le plein écran exclusif peut recouvrir la superposition.

### En mode navigateur

- Le bouton ouvre `/overlay.html` dans une fenêtre popup (environ 420 × 780).
- Le panneau est sombre et lisible dans la popup ; le clic à travers et le raccourci global sont réservés au bureau.
- La croix ferme la popup. Si rien ne s'ouvre, autorisez les pop-ups pour `localhost:3002`.

## 15. Dépannage

| Symptôme | Cause probable | Solution |
| --- | --- | --- |
| « Données indisponibles » sur une page | Service distant momentanément indisponible, coupure réseau ou limite de requêtes (429). | Ouvrez Paramètres → Connexions & API → **Tester**. Attendez quelques instants puis **Réessayer**. |
| « Jeton refusé par AlecaFrame » | Jeton incomplet, lien non public, option « relics » ou section « Stats » non cochée, jeton expiré ou révoqué. | Régénérez un lien public avec la bonne option (reliques ou Stats) dans AlecaFrame → Stats, puis recollez le jeton. |
| Un stock, un objectif ou une fabrication a disparu après un rechargement | Données locales perdues (navigation privée, autre navigateur ou autre appareil) ou réinitialisées. | Le stock, les objectifs et les fabrications restent dans le `localStorage` de ce navigateur ; utilisez Paramètres → Exporter / Importer pour les sauvegarder ou les transférer. |
| Le rang de maîtrise estimé diffère du jeu | L'estimation ne compte que le codex (hors Carte stellaire, junctions, intrinsèques et compagnons). | Utilisez-le comme indicateur de progression et cochez les objets maîtrisés dans l'Arsenal pour l'affiner. |
| Le chronomètre de forge ne correspond pas au jeu | Le chronomètre est local et non synchronisé avec Warframe. | Utilisez **Annuler** puis relancez, ou attendez la fin ; la récupération reste manuelle. |
| Une pièce de recette (Châssis, Canon…) est introuvable dans le catalogue | Les sous-recettes des pièces ne sont pas fournies par l'API. | Déclarez la pièce dans Inventaire ou directement via la fiche de forge. |
| Les valeurs en ducats restent sur « — » | Tables WFCD (`Relics.json`) ou catalogue Market non chargés. | Vérifiez WFCD et Warframe Market dans la santé des API, puis utilisez **Réessayer** sur le bandeau d'analyse. Les quantités restent visibles. |
| La superposition ne s'affiche pas par-dessus Warframe | Plein écran exclusif, ou superposition masquée. | Passez Warframe en mode fenêtré/sans bordure, puis `Ctrl+Shift+O` (bureau) ou bouton Superposition. |
| La superposition est visible mais ne réagit pas aux clics | Le clic à travers est actif. | `Ctrl+Shift+O` pour la masquer, puis Paramètres → Superposition → désactivez **Clic à travers**. |
| `Ctrl+Shift+O` ne fait rien (bureau) | Raccourci déjà utilisé par un autre logiciel. | Utilisez les boutons de l'application. Le conflit est signalé dans la console au démarrage. |
| La popup de superposition ne s'ouvre pas (navigateur) | Pop-ups bloquées. | Autorisez les pop-ups pour `localhost:3002` ou ouvrez directement `http://localhost:3002/overlay.html`. |
| L'export de sauvegarde échoue | Téléchargement Blob indisponible dans certains contextes intégrés. | Réessayez depuis le navigateur sur `http://localhost:3002` (Paramètres → Exporter mes données). |
| Un objet du marché affiche des prix incohérents | Rangs mélangés pour un mod ou un arcane. | Sélectionnez le rang souhaité dans la fiche : les offres sont alors filtrées sur ce rang. |
| Un libellé de mission, faction ou nœud reste en anglais | L'API ne fournit pas de traduction pour ce libellé. | Comportement connu ; les libellés courants sont traduits localement. |

## 16. Confidentialité et limites

- **Aucune donnée envoyée à TennoScope** : le projet n'exploite aucun serveur. Vos réglages et progression locale restent dans le `localStorage` de votre navigateur ou de la WebView.
- **Jetons AlecaFrame** : uniquement en `sessionStorage` (si vous cochez la mémorisation de session) ou en mémoire. Ils ne sont jamais exportés ni journalisés. Effacez-les à tout moment via **Déconnecter** dans Reliques, **Effacer le jeton** dans Progression ou **Effacer** dans Connexions & API.
- **Pas de lecture mémoire ni d'injection** : TennoScope ne touche pas au processus de Warframe. L'utilisation d'outils tiers se fait sous votre responsabilité ; consultez les conditions d'utilisation du jeu.
- **Données de compte** : la possession, la maîtrise, le stock, les objectifs et les fabrications sont manuels et locaux ; l'inventaire de reliques et, en option, les statistiques de compte viennent d'AlecaFrame avec votre jeton ; aucune donnée de compte Digital Extremes n'est demandée.
- **Non-affiliation** : TennoScope n'est affilié ni à Digital Extremes, ni à AlecaFrame, ni à Warframe Market. Warframe et ses contenus appartiennent à Digital Extremes.

Pour aller plus loin : [README](../README.md), [Architecture](ARCHITECTURE.md), [API](API.md).
