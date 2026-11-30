# Cormier RMS — Migration de l'interface (maquette V15.7 → application)

Décidé le 29/11/2026 par Ricardo Emmanuel Michel :
- **Référence visuelle : maquette V15.7** (`index.html` SHA-256 `81ea9ad3f876ab7f378fc8058187840358f6d15e05a5f70ee48cefc5e2bc25ea`), c'est-à-dire la V15.4 de `UI_UX_SPEC_V15_4.md` + les changements approuvés V15.5 à V15.7 (D-010, D-012). À reproduire **à l'identique**.
- **Méthode : le HTML de la maquette est conservé tel quel** ; seules ses données de démonstration sont remplacées par l'API Cormier RMS. Pas de refonte en composants shadcn/Tailwind.
- **Modules NodeDR absents de la maquette** (réservations, livraison, marketing, comptabilité NodeDR, file d'attente…) : conservés, **habillés au style V15** avec les composants de la maquette, et présentés à Ricardo pour validation.
- L'application est **Cormier RMS pour Cormier Plage Resort** : NodeDR n'est que le moteur technique et ne doit pas apparaître (nom, devise, données).

## Règles
1. `apps/web/public/rms/index.html` = maquette V15.7. Toute différence avec la référence doit être listée ci-dessous (« Écarts autorisés ») avec sa justification.
2. Les calculs financiers, fiscaux, de stock et les permissions viennent du serveur. Le code de démonstration de la maquette (profils, localStorage, totaux) est remplacé par le pont API au fur et à mesure.
3. Aucun secret, PIN ou mot de passe dans le HTML ou le JavaScript livré.
4. Chaque étape : comparaison de captures avec la référence (même écran, même rôle, mêmes données, 390×760, 800×760, 1440×900, 1920×1080).

## Écarts autorisés (techniques, sans effet visuel voulu)
| Fichier | Écart | Raison |
|---|---|---|
| `index.html` | Polices Google remplacées par `fonts.css` (Geist 400–700, Tenor Sans 400, hébergées localement, OFL) | Fonctionnement sur le réseau local sans Internet (spec §2, D-007) |
| `sw.js` | Nom de cache `cormier-rms-app-v15-7`, polices ajoutées au cache | Ouverture hors ligne avec les mêmes polices |
| `index.html` (script) | Constante `LIVE` (servi en http(s) sans `?demo=1`) ; bloc « PONT API · étape 1 » ; `loginView`, verrouillage et démarrage passent par le pont en mode réel | Connexion réelle (étape 1). Hors serveur ou avec `?demo=1`, la démonstration est inchangée |
| `index.html` (écran de connexion, mode réel) | Texte « Choisissez votre profil. » au lieu de « profil fictif » ; pavé PIN avec les styles `.dots`/`.pad`/`.signin-foot` déjà présents dans la feuille V15 ; note du poste (nom, emplacement, série) au lieu de « DÉMO UNIQUEMENT » ; écrans « Poste non enregistré », « Administrateur », « Codes PIN » dans la même carte `.signin` | Authentification réelle exigée par la spec §3 ; composants existants, pas de nouveau style |
| `index.html` (étape 2, mode réel) | Bloc « PONT API · étape 2 » : catalogue, zones, clients, fiches ouvertes, tournées, tickets KDS et totaux chargés depuis `/api/v1/cormier/pos/bootstrap` (actualisation toutes les 20 s) ; Envoyer, Hold, Lancer, statut KDS et nouveau client envoyés au serveur ; `totals()` renvoie les totaux du serveur ; le stockage local ne garde plus clients, fiches, tickets ni catalogue ; badge « V15.7 » et nom du poste dans la barre d'état au lieu de « DÉMO » et « Poste de démonstration » | Données réelles, calculs côté serveur |
| `index.html` (étape 2d, mode réel) | Bloc « PONT API · étape 2d » : « Valider le paiement » envoie les lignes au serveur dans leur devise ; facture et fiches clôturées viennent du serveur ; remise, retrait de taxes, zone envoyés au serveur ; « Clôturer » : clôture automatique au solde | Calculs, rendu et numéro de facture côté serveur |
| `index.html` (étape 3a, mode réel) | Bloc « PONT API · étape 3a » : état de la caisse et journal des encaissements venant du serveur ; formulaires d'assignation, entrée/sortie, tiroir et fermeture envoyés au serveur ; écran Caisse : boutons « Assigner et ouvrir la caisse », « Entrée / sortie », « Ouvrir le tiroir », « Réassigner » (styles existants), car l'assignation de la maquette se faisait depuis l'écran de connexion de démonstration ; notifications de démonstration retirées | Caisse réelle (D-017) |
| `index.html` (étape 3b, mode réel) | Bloc « PONT API · étape 3b » : soldes, statut et relevé des comptes (CL) venant du serveur ; « Mettre sur compte », « Compte prépayé », ouverture de compte, encaissement de créance et suspension envoyés au serveur | Comptes de crédit réels (D-018) |
| `index.html` (étape 3c, mode réel) | Bloc « PONT API · étape 3c » : annulation de ligne, de commande ou de ticket et transfert envoyés au serveur ; fenêtre « Autorisation » (responsable + PIN, ou « Demander à distance ») avec les composants existants ; demandes reçues par les responsables dans les notifications avec Approuver / Refuser ; « Transférer la fiche » propose tous les clients, pas seulement ceux qui ont une fiche | Annulations et transferts réels (D-019) |
| `index.html` (étape 3d, mode réel) | Bloc « PONT API · étape 3d » : part d'addition payée via `/payments` ; « Courtoisie » de la fenêtre ligne et « Rembourser » d'une facture clôturée envoyés au serveur avec la fenêtre « Autorisation » ; bloc « Nouvel ajout » masqué quand le panier est vide | Partage, courtoisie, avoir réels (D-020) ; place pour la fiche |
| `index.html` (étape 4a, mode réel) | Bloc « PONT API · étape 4a » : Stock (par emplacement), Mouvements, Déductions ventes et Fiches techniques remplis par `/stock` ; alerte « Stock à vérifier » après Envoyer / Lancer ; transformations, réceptions, comptages, demandes internes, pertes, production, achats et fournisseurs vides en mode réel et leurs actions « pas encore reliées » ; Food cost réduit au coût théorique des déductions ; Production vide avec message ; unité « botte » affichée « u » (unités NodeDR) ; fiche à 0 HTG affichée « — (inclus) » au lieu de « Infinity % » | Stock réel en lecture (D-021) ; écritures aux étapes 4b–4e |
| `index.html` (étape 4b, mode réel) | Bloc « PONT API · étape 4b » : demandes internes (boutons Approuver, Rejeter, Préparer, Expédier, Confirmer la réception), « Déclarer une perte », « Valider l'inventaire » (fenêtre Autorisation), « Perte confirmée / Sans perte » et pertes du jour depuis l'API ; avis « Contrôler le lot » dans les notifications ; page Production sans lots affichée sans « NaN % » ; carte « Repas du personnel et courtoisies » de démonstration remplacée par un message (étape 4c) | Store réel (D-022) |
| `index.html` (panier vide, démo et réel) | Le bloc « Nouvel ajout · 0 article / Touchez un produit » n'est plus affiché quand le panier est vide ; il apparaît avec le premier article | Demande de Ricardo (29/11/2026) : place pour la fiche |
| `index.html` (en-tête de fiche, démo et réel) | En-tête **repliable** : une ligne (client, chambre, zone, serveur, type) ; le bouton ▾ ouvre zone / chambre / serveur. Le menu Chambre affiche la chambre du client même sans ASI PMS (plus de « Sans chambre » contradictoire) | Demande de Ricardo (29/11/2026, choix A) : libérer de la place pour les commandes |
| `index.html` (étape 2, actions pas encore reliées) | Remboursement, courtoisie sur une ligne, modification de note après envoi, compte chambre, partage de l'addition, ticket à emporter, client depuis ASI PMS : message « pas encore relié au serveur, rien n'a été enregistré » | Aucune opération locale qui serait perdue ; branchées à l'étape 2d/3 |
| `askText` | Type `pin` (champ masqué, 4 à 8 chiffres) | Saisie d'un code PIN par l'administrateur sans l'afficher |

## Étapes
| Étape | Contenu | Statut |
|---|---|---|
| 0 | Maquette servie par l'application (`/` → `/rms/index.html`), même origine que l'API, polices locales, application installable | Fait (29/11/2026) |
| 1 | Connexion réelle : PIN par profil sur appareil enregistré (D-007), session serveur, verrouillage/changement d'utilisateur ; suppression du sélecteur de profils fictifs | Fait (29/11/2026) — les données métier restent celles de la démonstration jusqu'à l'étape 2 |
| 2 | POS : catalogue, clients, comptes ouverts, zones, envoi/Hold/ajouts, KDS, paiements et facture depuis l'API | En cours — 2a–2c faits le 29/11/2026 (catalogue, clients, fiches, envoi/Hold/Lancer, KDS) ; 2d faite le 29/11/2026 (encaissement HTG/USD, remise, exonération, clôture, facture, zone) ; étape 3 faite le 30/11/2026 sauf compte chambre (ASI PMS, F-070) |
| 3 | Caisse, commandes, clients/crédits, notifications et centre d'approbations | Fait (30/11/2026) : caisse 3a, crédits 3b, annulations/transferts 3c, partage/courtoisie/avoir 3d ; reste compte chambre (ASI PMS) |
| 4 | Stocks, recettes, production, achats, fournisseurs, food cost | En cours — 4a faite le 30/11/2026 (déduction à l'envoi, écrans stock en lecture) ; 4b faite le 30/11/2026 (demandes internes, pertes, comptages, sort des annulations) ; reste 4c fiches techniques, production et food cost, 4d transformations, 4e achats, fournisseurs et réceptions |
| 5 | Rapports, finance, équipe/accès, paramètres, appareils, imprimantes, intégrations | À faire |
| 6 | Modules NodeDR sans équivalent dans la maquette, habillés V15, validation Ricardo | À faire |
| 7 | Retrait de l'ancienne interface NodeDR | À faire |

Pendant la migration, l'ancienne interface NodeDR reste accessible par ses adresses (`/dashboard`, `/pos`, …) pour les écrans pas encore migrés.
