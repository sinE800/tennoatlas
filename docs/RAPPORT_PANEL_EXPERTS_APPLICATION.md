# Rapport du panel d’experts — audit de toute l’application

**Date :** 28 décembre 2026
**Version :** 0.0.1 (inchangée)
**Périmètre :** toute l’application TennoAtlas, après l’audit précédent limité à l’Inventaire enrichi et au Marché/Trading ([RAPPORT_PANEL_EXPERTS.md](RAPPORT_PANEL_EXPERTS.md)).

## 1. Méthode et honnêteté du panel

Lancer 1 000 agents simultanés n’est pas possible dans cet environnement. Le panel réel de cette ronde compte **17 experts** :

- **12 auditeurs** en lecture seule, chacun sur un domaine : Monde/Fissures, Tableau de bord, Arsenal, Forge/Progression, Marché/Trading, Superposition, Store/Persistance, Réseau/Tauri, Interface/Accessibilité, Paramètres/Santé, Tests/Documentation/CI, Qualité transverse.
- **5 relecteurs** du diff après corrections : logique (Monde/Arsenal/Forge/Progression), Marché/Trading, Store/Réseau/Tauri, Interface/Documentation, Tests.

Chaque auditeur a rendu ses constats avec fichier et ligne. L’agent principal a appliqué les corrections, puis les 5 relecteurs ont relu le diff. Les points trouvés par les relecteurs ont été corrigés à leur tour (voir §3). Aucune interface n’a été vue dans un navigateur : le navigateur cloud est bloqué (`ERR_BLOCKED_BY_ADMINISTRATOR`). Les points non vérifiés sont listés au §5.

## 2. Corrections appliquées par domaine

### 2.1 Monde en direct et Fissures

- **Reset de la Sortie** : calcul avec l’heure d’été nord-américaine (2e dimanche de mars 07:00 UTC → 1er dimanche de novembre 06:00 UTC). 12:00 heure de l’Est donne 17:00 UTC en hiver et 16:00 UTC en été, y compris le jour même du changement d’heure (vérifié sur le wiki Warframe).
- **Fissures** : une expiration absente, invalide ou sentinelle (`+275760…`) n’est plus jamais considérée comme active ; bornage des dates 2000–9000 ; plus de `NaN` dans les listes et les paliers.
- **Clés héritées d’`Object`** : `hasOwnProperty` pour les libellés de cycles, les paliers et les aides ; `computeTierCounts` utilise un objet sans prototype (`__proto__` ne pollue plus les compteurs).
- **Données API malformées** : `choices` non tableau et missions Archimédéa non objets sont filtrés sans plantage ; champs texte vides gérés.
- **Affichage** : « … » pendant un cycle terminé, traductions et pluriels des paliers, ennemis et récompenses, rôles `region`/`status`/`group`, contrastes renforcés.
- Les données précédentes ne sont plus conservées à l’écran quand la plateforme change (`keepPreviousData` retiré).
- `isSteelPathLive` exige désormais une expiration valide (corrigé après relecture).

### 2.2 Tableau de bord

- Arbitrage et Voie de l’Acier n’affichent plus d’entrée sans expiration valide et future.
- Badge « N à suivre » cohérent avec les priorités affichées.
- Duviri : lecture des états sans clés héritées (corrigé après relecture).
- Contrastes des textes secondaires (`slate-400`).

### 2.3 Arsenal

- **Déclencheurs** : libellés français normalisés (FR/EN, `ACTIVÉE`/`Active` → Actif, `RAFALE`/`Auto Burst` → Rafale, etc.).
- **Dégâts** : type **Tau** ajouté ; un total explicite prime sur la somme des types ; un composant Zaw à total 0 affiche « — » au lieu d’une valeur fictive.
- **Doublons d’armes** : les armes homonymes (ex. Grimoire PvP et Grimoire) sont fusionnées en gardant la fiche qui possède les données de fabrication.
- **Filtre « Maîtrisés »** : exclut les objets non maîtrisables (Helminth, etc.).
- **Fiche** : piège de focus et Échap via `useModalFocus`, description, passif et aptitudes en `whitespace-pre-line`, contraste du compteur d’onglet.

### 2.4 Forge et Progression

- **Blueprints consommés** : un blueprint de Warframe ou d’arme est requis une fois par unité fabriquée, déduit au lancement et restitué à l’annulation (règle officielle Warframe vérifiée). Les textes, la fiche, le modèle et les tests sont alignés.
- **Objectifs et fabrications** : identifiants dédupliqués à l’assainissement, clés interdites rejetées, limite de 24 objectifs renvoyée en booléen (`addFoundryGoal`), file limitée à 24 fabrications avec emplacements restants affichés.
- **Fiche Forge** : même piège de focus que l’Arsenal, messages de refus explicites, focus visible sur les cartes, compte à rebours retiré des annonces vocales intempestives.
- **Progression** : les totaux de collection ne comptent que les objets maîtrisables ; tuiles Warframes/Armes avec leur total ; « % des points de maîtrise » ; mention des objets verrouillés ; 12 lignes par page (au lieu de 24) ; confirmation d’ajout à la forge uniquement si l’ajout a réussi.

### 2.5 Store, persistance et import

- **Validation complète** de l’import et du rechargement : plateforme, langue, nom, intervalle 15–900 s, overlay assaini, listes dédupliquées et bornées, veille limitée à 24, inventaire/objectifs/fabrications/journal/alertes assainis.
- **Stockage local altéré** : `merge` ne recopie plus de clé arbitraire ; une action injectée (`setPlatform: null`) ne peut plus casser l’interface (corrigé après relecture).
- **Alertes** : `addPriceAlert` refuse explicitement la 25e alerte (booléen) au lieu d’évincer la plus ancienne ; le bouton affiche la limite. Une mise à jour d’alerte existante reste possible.
- **Veille** : au-delà de 24 objets, l’éviction retire aussi l’objet des favoris.
- **Journal** : une vente déjà clôturée ne peut plus être marquée vendue une seconde fois.
- **Synchronisation entre fenêtres** : `startCrossWindowSync()` (événement `storage` + lecture périodique 1,5 s) est appelée par la fenêtre principale et la superposition ; une écriture concurrente pendant la réhydratation déclenche une relecture immédiate (corrigé après relecture).
- **Utilitaires** : durées et horloges non finies → « — » ; `copyToClipboard` retire toujours la zone temporaire.

### 2.6 Marché et Trading

- **Scanner d’opportunités** : suppression des profits fictifs (plus de « cibles » inventées quand aucune vente n’est possible) ; la revente vise la médiane 48 h, les cibles restent ≥ achat + 1 et tout profit ≤ 0 est rejeté. Texte d’état vide mis à jour.
- **Connexion et annonces** : le statut HTTP est conservé sur les erreurs traduites ; `509` (trop de connexions simultanées) est mappé pour la création, la modification, la suppression et la clôture ; `updateMarketOrder` borne le prix (≤ 900 000) et la quantité (≤ 9 999) et refuse un patch vide.
- **Composants d’ensemble** : multiplicités `×N` (Dual Kamas : 2 lames, 1 plan, 2 manches) dans les analyses d’échange **et** dans la fiche objet ; total en unités.
- **Mods Peculiar** : le tag `mod` prime sur `arcane_enhancement` pour le calcul de rang et le filtre « Arcanes » ne les compte plus deux fois.
- **Alertes de prix** : activation échelonnée à 0,7 s (documentation alignée) ; actualisation annulée au démontage via `AbortController` (pas de mise à jour après fermeture).
- **Journal et libellés** : signe correct du meilleur profit (`+` ou `−`), tuile renommée « Profit total prévu » avec détail en attente/clôturées, « ROI % » au lieu de « Marge % », ducats rappelés à 15/25/45/65/100, infobulles et contrastes.

### 2.7 Superposition, réseau, proxy et Tauri

- **Superposition** : `networkMode: 'always'` pour que les données restent à jour fenêtre masquée ; clic à travers remis à `false` au lancement et annulé si le réglage natif échoue ; clic à travers retiré du mode navigateur ; `Ctrl+Maj+O` ; compte à rebours en `role="timer"`.
- **Fermeture** : la croix de la superposition ou `Alt+F4` la masque au lieu de la détruire (côté JS et côté Rust) ; `hideOverlay` vérifie que la fenêtre existe encore ; une popup bloquée déclenche une erreur lisible ; `openExternal` retourne un booléen sans rejeter.
- **Proxy Vite** : chemins validés (segments `.`/`..`, encodages `%2e`/`%2f`/`%5c`, octets nuls et antislashes refusés), redirections manuelles limitées à 3 sauts et à la **même origine** (le jeton `Authorization` ne part jamais vers un autre hôte ; 301/302/303 sur écriture → GET sans corps), délai 20 s, corps de réponse borné à 32 Mo, `X-Content-Type-Options: nosniff`, `/wf-assets` limité aux images (`image/png`, `jpeg`, `webp`, `gif`, `avif`, `ico`), `strictPort` en développement et en aperçu (port 3002).
- **Rust (`api_fetch`)** : taille de réponse bornée à 32 Mo avec lecture par morceaux ; en-têtes, méthodes et redirections déjà filtrés.

### 2.8 Interface, accessibilité et Paramètres

- **Contraste** : tous les `text-slate-500` et `text-slate-600` restants de l’interface (38 fichiers) passent en `text-slate-400`.
- **Dialogues** : `CloseDialog` garde le focus stable hors traitement, piège Tab, `tabIndex=-1` et Échap ; nouvelle confirmation de réinitialisation reliée par `aria-describedby` ; `ImageWithFallback` mémorise la source en échec ; route par hash normalisée à chaque changement ; message d’anomalie de l’`ErrorBoundary` clarifié.
- **Navigation** : fermeture automatique du tiroir mobile au passage en grand écran ; piège de focus du tiroir complété quand le focus sort du panneau (corrigé après relecture) ; focus visible sur le logo et le bouton Superposition.
- **Paramètres** : intervalle de rafraîchissement courant toujours présent dans la liste ; textes du rafraîchissement corrigés ; `Toggle` relié à sa description ; échec d’application du clic à travers lors d’un import → préférence remise à `false` ; focus déplacé sur « Confirmer » puis restitué au déclencheur.

## 3. Relecture du diff et corrections supplémentaires

Les 5 relecteurs n’ont trouvé aucun bug bloquant. Leurs constats importants et mineurs ont été traités :

- redirections proxy limitées à la même origine + gestion des 301/302/303 + annulation du corps de redirection ;
- `merge` du store : suppression du spread de clés arbitraires (une action injectée ne peut plus écraser une action) + test dédié ;
- synchronisation entre fenêtres : relecture immédiate si une écriture arrive pendant la réhydratation ;
- `preview.strictPort: true` ;
- `isSteelPathLive` avec expiration valide, lecture Duviri sans clés héritées ;
- piège de focus (`useModalFocus`, tiroir mobile) complété ;
- `PriceAlertButton` : message « Alerte enregistrée » (création ou mise à jour) ;
- fiche Marché : multiplicités `×N` et total en unités ;
- filtre « Arcanes » : mods Peculiar exclus ;
- message d’état vide du scanner précisé ;
- `509` traduit aussi pour la suppression et la clôture d’annonce ;
- `ProgressPage` : vérifie le booléen d’ajout à la forge ;
- `role="timer"` sur les comptes à rebours de la superposition ;
- `DataCard` : `aria-describedby` et rollback du clic à travers en cas d’échec d’import ;
- documentation : proxy, blueprints consommés, clic à travers réinitialisé au lancement, `Alt+F4`, compteurs de tests, nouveau rapport lié dans le README.

## 4. Vérifications exécutées (28 décembre 2026)

| Vérification | Résultat |
| --- | --- |
| `npx tsc --noEmit` | Réussi, aucune erreur. |
| `npx vitest run` | Réussi — **18 fichiers, 259 tests**. |
| `npm run build` | Réussi — `dist/` généré (interface principale et superposition). |
| `cargo fmt --manifest-path src-tauri/Cargo.toml -- --check` | Réussi. |

Tests ajoutés ou étendus : reset de la Sortie (hiver, été, jours de changement d’heure), fissures expirées/invalides/sentinelles, clés héritées, dédoublonnage des armes, déclencheurs FR/EN, dégâts Zaw/Tau/total explicite, filtre maîtrisable, blueprint consommé puis restitué, totaux maîtrisables, refus du 25e objectif, cumul d’un objectif existant, refus de la 25e alerte, éviction propre de la 25e surveillance, import et stockage altérés (dont action injectée), statut 509 et bornes de modification d’annonce.

## 5. Points non vérifiés et limites

- **Interface non vue** : le navigateur cloud est bloqué (`ERR_BLOCKED_BY_ADMINISTRATOR`). Les modales, le tiroir mobile, la superposition et les nouveaux contrastes n’ont pas été contrôlés visuellement ; le build et les tests ne remplacent pas une vérification visuelle.
- **Tauri/Windows non exécuté** : `cargo check`/`cargo test` ne sont pas exécutables ici (`glib-2.0` absent). Seul `cargo fmt --check` a tourné. La fenêtre native, le WebView2, la superposition transparente, le raccourci global, `Alt+F4` sur la superposition et `api_fetch` restent à valider sur une machine Windows.
- **Compte Warframe Market réel absent** : la connexion, la publication, la modification, la suppression et la clôture d’annonces n’ont pas été testées contre le vrai service ; seuls les tests avec réponses simulées ont tourné.
- **Synchronisation entre fenêtres** : non couverte par un test automatisé (pas de second contexte de fenêtre dans Vitest) ; la logique a été relue.
- **Requêtes groupées** : le scanner d’opportunités et les analyses d’ensemble lancent encore leurs requêtes par lots via TanStack Query (échelonnement à l’activation, pas file d’attente globale) ; aucune éviction manuelle de favoris/veille n’a été ajoutée (la veille évince le plus ancien au-delà de 24).
- **Avertissement de build** : `INEFFECTIVE_DYNAMIC_IMPORT` sur `@tauri-apps/api/core` (chunk commun), sans erreur.
- **Version** : 0.0.1 inchangée. Aucun commit, tag ni push n’a été effectué ; l’arbre de travail contient aussi les changements non commités de la ronde précédente (Inventaire, Marché/Trading).
