# Cormier RMS — Décisions

## D-001 — Base NodeDR OrderRestro, pas de réécriture
- Date : 28/11/2026 · Décideur : Ricardo Emmanuel Michel
- Fork de `Raktim94/nodedr-restaurant-pos` ; stack conservée ; licence AGPL-3.0-only respectée.
- Statut : VALIDÉE.

## D-002 — Stratégie de branches
- `master` miroir upstream ; `main` stable Cormier ; `develop` intégration ; `feature/*` par module.
- Statut : VALIDÉE.

## D-003 — Devise comptable : HTG
- Date : 28/11/2026 · Décideur : Ricardo Emmanuel Michel
- Devise principale et comptable : **HTG**.
- Chaque paiement est enregistré dans sa devise d'origine (HTG ou USD) avec le taux de change figé au moment du paiement.
- Conversion vers HTG pour comptabilité, rapports consolidés, dashboard et export QuickBooks.
- Rapports séparés par devise conservés (caisse, rapport X/Z).
- Statut : VALIDÉE.

## D-004 — Fiscalité JBS et crédits : retrait manuel des taxes sous permission
- Date : 28/11/2026 · Décideur : Ricardo Emmanuel Michel
- Pas d'exonération automatique liée au type de client ou au mode de paiement.
- Un utilisateur autorisé peut retirer la TCA et/ou le service charge sur une commande ou une ligne.
- Règles :
  - Permission dédiée (`tax.exempt`), attribuée par rôle, désactivée par défaut.
  - Motif obligatoire (courtoisie JBS, crédit entreprise, repas employé, autre + commentaire).
  - Validation superviseur (PIN) si l'utilisateur n'a pas la permission.
  - Montant de taxe initial conservé et montant retiré enregistré.
  - Audit log : utilisateur, approbateur, date, ancienne/nouvelle valeur, motif.
  - Rapport « Taxes retirées » par motif, utilisateur et période.
- Calcul côté backend uniquement.
- Statut : VALIDÉE. Traitement légal à confirmer avec le comptable ; le système l'outille sans le présumer.

## D-005 — Mémoire projet : CLAUDE.md + docs/cormier/ (Devia non adopté)
- Date : 28/11/2026 · Décideur : Ricardo Emmanuel Michel
- Source de vérité unique : `CLAUDE.md` + `docs/cormier/`.
- Devia non adopté (doublon, projet jeune, conflit possible avec `AGENTS.md`). Inspiration possible de ses checklists OWASP ASVS 5.0 / WCAG 2.2 pour `SECURITY.md`, avec un check CI maison.
- Statut : VALIDÉE.

## D-006 — Production et transformation : file « À transformer », sans réajustement manuel
- Date : 29/11/2026 · Décideur : Ricardo Emmanuel Michel · Référence : `specs/PRODUCTION_TRANSFORMATION.md` (projet).
- Transformation en cuisine principale, cour de réception (poisson, lambi, écrevisses, cabri) et bar (jus).
- Onglet Stocks → **À transformer** : file de travail (pas un second stock). Validation d'un lot : débit du brut, crédit des sorties au coût réel ; l'écart reste visible comme écart de rendement.
- Tolérance de rendement ± 3 points par défaut, réglable par recette ; hors tolérance : motif + validation Floor Manager/Direction ; celui qui saisit ne valide pas.
- Langouste et poisson à l'once : vente au poids réel, pas de transformation.
- Base technique : `ProductionEntry` / `ProductionLine` NodeDR.
- Statut : VALIDÉE (valeurs par défaut à vérifier).

## D-007 — Plateforme, postes et exploitation
- Date : 29/11/2026 · Décideur : Ricardo Emmanuel Michel
- Web responsive uniquement ; tablettes partagées avec changement d'utilisateur par PIN, sessions distinctes et tracées.
- Appareils enregistrés avec numéro de série physique unique ; chaque action liée à l'appareil et à la session.
- Fonctionnement sur réseau local sans Internet ; sauvegarde distante chiffrée (Contabo) en plus de la locale.
- Permissions et validations contrôlées côté backend ; le frontend n'est jamais la source de vérité.
- Statut : VALIDÉE.

## D-008 — Impression centralisée (à implémenter)
- Date : 29/11/2026 · Décideur : Ricardo Emmanuel Michel
- Imprimantes réseau/USB (Epson TM-U220, Bixolon SRP-350 Plus III, ESC/POS) déclarées et routées par centre ; file d'impression persistante côté serveur local avec reprise et secours ; réimpression tracée avec mention DUPLICATA/COPIE.
- Base NodeDR : `KitchenStation.printerName`, service KOT ESC/POS.
- Statut : VALIDÉE — non implémentée.

## D-009 — Autorisations : centre d'approbations
- Date : 29/11/2026
- Opérations sensibles → demande au Floor Manager et/ou à la Direction ; pas d'auto-approbation ; refus motivé ; une approbation = une exécution, 15 min.
- En discussion : PIN du manager présent sur l'appareil du serveur, enregistré comme la même approbation.
- Statut : EN DISCUSSION.

## D-010 — Accès, heure de service, KDS et facture (prototype V15.5/V15.6)
- Date : 29/11/2026 · Décideur : Ricardo Emmanuel Michel
- Personne ne modifie ses propres accès ; l'Admin IT ne modifie ni la Direction ni un autre admin.
- Droits sensibles (pièces d'identité complètes, données financières, prix, exonération de taxes) accordés par un autre profil que la Direction → validation Direction seule ; demandeur et bénéficiaire exclus ; exécution unique.
- Audit avant/après pour fiches et permissions.
- Heure de service saisie HH:mm, enregistrée date + heure ; dépassée de plus de 60 min → lendemain.
- KDS trié par échéance (heure souhaitée, sinon commande + 20 min), retard calculé sur l'échéance.
- Fiche envoyée modifiable par le serveur de la commande, le Floor Manager ou la Direction.
- Après encaissement complet : facture affichée ; originale imprimée une fois, puis copies « COPIE » tracées ; reçu pour paiement partiel.
- Statut : VALIDÉE — à implémenter dans NodeDR.

## D-011 — Zones de service : implémentation
- Date : 29/11/2026 · Proposition Claude, à valider via la PR `feature/customer-pos`.
- Table `service_zones` par branche, configurable par l'admin (`tables.manage`) ; zones par défaut Plage, Terrasse, Restaurant, Bar, Chambre créées à la demande.
- `orders.serviceZoneId` facultatif ; la table reste facultative pour tous les types de commande.
- Changement de zone par `PATCH /orders/:id` (même règle d'édition que la table) : lignes et paiements inchangés ; historique dans l'audit log (`order.zone_changed`, zone d'origine et de destination) plutôt qu'une table dédiée.
- Une zone déjà utilisée est désactivée, jamais supprimée.
- Code Cormier isolé (`modules/service-zones`, `packages/types/src/cormier.ts`) pour faciliter les fusions upstream.
- Statut : PROPOSÉE.

## D-012 — Caisse centrée sur la fiche + bouton Remise
- Date : 29/11/2026 · Décideur : Ricardo Emmanuel Michel (validé sur la maquette V15.7).
- Profil Caissier : arrivée sur les **fiches ouvertes** ; une fiche affiche ses lignes, sa zone et les options (ajout d'articles, remise, encaissement) ; le menu seulement sur demande. Les autres profils gardent le POS avec le menu.
- Remise directement visible dans la fiche. Dans NodeDR, la remise du panneau d'encaissement est réservée à `discounts.apply` (pas encore de validation par un responsable : à traiter avec D-009).
- Statut : VALIDÉE.

## D-013 — POS V15.7 : extensions Cormier dans des tables séparées
- Date : 29/11/2026 · Proposée par Claude, à valider par Ricardo.
- Les données propres à Cormier restent hors des tables NodeDR pour garder les fusions upstream simples : `cormier_menu_meta` (famille Restaurant/Bar/Plage, sous-catégorie, illustration, week-end, unité, inclus), `cormier_customer_profiles` (code, type, chambre, pièce d'identité, plafond), `cormier_rounds` (tournées CMD, Hold, clé d'idempotence).
- Une fiche ouverte = une commande NodeDR `OPEN` liée au client, sans table ; une tournée = un envoi, ses tickets cuisine/bar sont les KOT NodeDR. Les lignes et tickets passent par `OrdersService` (disponibilité, temps réel).
- Totaux de fiche calculés par le serveur : service 5 % sur le net, TCA 10 % sur net + service (règle de la maquette). Prix catalogue HT, taxe NodeDR à 0 %. Taux USD provisoire `CORMIER_USD_RATE` (132 par défaut) jusqu'au module multidevise (F-020, D-003).
- Envois simultanés sur une même fiche sérialisés par client sur le serveur local (TEST 02) ; numéros CMD uniques par établissement.
## D-014 — Dépôt rangé pour Cormier
- Date : 29/11/2026 · Proposée par Claude, à valider par Ricardo (PR `chore/cleanup-nodedr`).
- Supprimés (inutiles pour Cormier, restent disponibles dans `master` et chez NodeDR) : installateurs CasaOS, Windows MSIX et Debian, `prompts/`, `llms.txt`, `CITATION.cff`, bouton Sponsor, workflows de publication NodeDR (images Docker, Android, MSIX, .deb, test d'installation) et fusion automatique Dependabot (Ricardo fusionne lui-même).
- Déplacés dans `docs/nodedr/` : README et documents NodeDR de la racine. Restent à la racine les fichiers légaux et ceux qu'ils citent (`LICENSE`, `COPYRIGHT`, `NOTICE`, `MAINTAINERS.md`, `CONTRIBUTING.md`, `TRADEMARK_POLICY.md`).
- Gardés : `updater/` et `install.sh` (référencés par le code et `docker-compose.yml`), `mobile/` (future application Cormier), workflow `ci.yml`.
- Fusion upstream : un fichier supprimé ici que NodeDR modifie donne un conflit « modifié/supprimé » → garder la suppression ; les fichiers déplacés suivent les changements (détection des renommages de Git).
- Statut : PROPOSÉE.

## D-015 — Encaissement Cormier : registre propre, clôture unique vers NodeDR
- Date : 29/11/2026 · Proposée par Claude, à valider par Ricardo.
- Les paiements d'une fiche sont enregistrés dans `cormier_payments`, chacun dans sa devise avec le taux du moment (D-003) et son équivalent HTG. Paiements partiels possibles, même avant la fin du service ; on peut encore ajouter des articles après un acompte.
- Facture d'une fiche (`cormier_order_billing`) : remise (`discounts.apply` ; au-delà de 20 % : `discounts.unlimited`), retrait TCA et/ou service (`tax.exempt`, motif + justificatif, D-004), pourboire. Totaux calculés par le serveur uniquement.
- Quand le solde atteint 0 (à 0,50 HTG près), dans la même transaction que le dernier paiement : numéro de facture `F-RMS-####` séquentiel par établissement, commande NodeDR passée à `PAID` avec ses paiements en HTG (un par mode, rendu déduit), déduction du stock NodeDR une seule fois. Même clé de requête = aucun doublon.
- Modes reliés : Cash HTG, Cash USD, carte, MonCash, NatCash, chèque, virement. Carte, mobile et virement ne peuvent pas dépasser le solde ; le rendu se fait en HTG sur espèces.
- Taux USD : `cormier_exchange_rates`, modifiable avec `settings.manage`, historisé et audité ; `CORMIER_USD_RATE` seulement s'il n'y a encore aucun taux.
- Nouvelle permission `tax.exempt` (Propriétaire, Administrateur, Responsable de salle par défaut).
- Statut : PROPOSÉE.

## D-016 — Versions construites par GitHub, installées à la main
- Date : 29/11/2026 · Validée par Ricardo dans la conversation (« sur mon Mac et Git, puis je gère avec Cormier »).
- Le Mac de Ricardo construit et essaie chaque PR (construction locale). GitHub construit les images d'une **version** seulement quand Ricardo publie une release `cormier-vX.Y.Z` sur `main` (workflow « Cormier release », amd64), publiées sur `ghcr.io/ricardoemichel-eng/cormier-rms-*`.
- Le serveur Cormier ne construit rien : `deploy/cormier/cormier-version.sh install|rollback|export|import|status`. Sauvegarde de la base avant chaque installation ; retour arrière = version + base d'avant ; transport possible par clé USB (images + somme SHA-256).
- Aucun déploiement automatique (règle CLAUDE.md).
- Statut : VALIDÉE.

## D-017 — Caisse Cormier (sessions en HTG et USD)
- Date : 30/11/2026 · Proposée par Claude, à valider par Ricardo.
- Une session par caisse (« Caisse 1 », mode caisse centrale ; le modèle accepte plusieurs caisses plus tard). Ouverture, assignation et réassignation : nouvelle permission `cash.manage` (Propriétaire, Administrateur, Responsable de salle).
- Fonds, attendu et comptage séparés en HTG et en USD. Attendu = fonds + paiements espèces (rendu déduit) + entrées − sorties. Chaque paiement est rattaché à la session ouverte ; **pas d'espèces encaissées caisse fermée** (carte, MonCash, etc. restent possibles).
- Entrée / sortie d'espèces et ouverture du tiroir sans vente : caissier assigné ou `cash.manage`, motif obligatoire, journalisé.
- Fermeture (rapport Z) : caissier assigné ou `cash.manage` ; un écart exige un motif **et** un détenteur de `cash.manage` (en attendant le centre d'approbations à distance).
- Statut : PROPOSÉE.

## D-018 — Comptes de crédit et prépayés ; TCA des courtoisies JBS au cas par cas
- Date : 30/11/2026 · Règle JBS validée par Ricardo (« C, cas par cas ») ; mise en œuvre proposée par Claude.
- **Courtoisie JBS : aucune règle fiscale automatique.** La TCA (et le service) ne sont retirés que fiche par fiche, avec motif et justificatif, par un détenteur de `tax.exempt` (D-004). Mettre une fiche sur un compte JBS ne change pas les taxes.
- Comptes : entreprise, crédit personnel, courtoisie JBS, employé, prépayé. Grand livre `cormier_account_entries` en HTG (imputations et paiements) ; solde = imputations − paiements ; un prépayé a un solde négatif (avoir).
- Ouvrir, suspendre, réactiver un compte : nouvelle permission `credit.manage` (Propriétaire, Administrateur, Responsable de salle, Comptable).
- Mise sur compte : compte suspendu = refus ; compte bloqué (impayé de plus de 30 jours) ou dépassement de plafond = `credit.manage` requis ; prépayé = jamais au-delà de l'avoir. Plafond 0 = sans plafond.
- Paiement d'une créance ou acompte prépayé : référence obligatoire ; les espèces vont dans la caisse ouverte (attendu de caisse, rapport X).
- Compte chambre (ASI PMS) : toujours bloqué (F-070).
- Statut : PROPOSÉE (sauf la règle JBS, VALIDÉE).

## D-019 — Annulations approuvées et transferts entre clients
- Date : 30/11/2026 · Proposée par Claude (comportement de la maquette V15.7), à valider par Ricardo ; transfert demandé par Ricardo (« changer ou transférer la commande à un autre client en cas d'erreur »).
- **Approbation** : un détenteur de `orders.cancel` valide, soit avec son PIN sur le même appareil, soit depuis son appareil (demande valable 15 minutes, utilisable une seule fois, pour exactement la même action ; on ne s'approuve pas soi-même). Un responsable connecté agit sans demande.
- **Annulation (void)** : panier et commande en Hold = libre ; article envoyé = approbation + motif de la liste. La ligne reste sur la fiche, barrée avec son motif ; le ticket de cuisine passe « Annulé » quand toutes ses lignes le sont. Perte enregistrée si la cuisine avait commencé (en préparation, prêt, servi) ou si le motif confirme un produit jeté, sauf motif « conservé / réaffecté » (valorisation au module stock, étape 5). *Remplacé par D-022 (perte, sans perte ou « À vérifier » selon le motif).*
- **Facture clôturée** : jamais modifiée ; remboursement / avoir (étape suivante).
- **Transfert** : toute la fiche vers un autre client (sa fiche, ou elle devient la sienne) ou des lignes vers un client qui a déjà une fiche. Sans paiement sur l'une des deux fiches : libre ; avec un paiement : approbation. Les paiements et tickets suivent une fiche entière ; une remise ou exonération de la fiche source n'est pas reprise.
- Statut : PROPOSÉE.

## D-020 — Partage de l'addition, courtoisie sur une ligne, remboursement et avoir
- Date : 30/11/2026 · Proposée par Claude (comportement de la maquette V15.7), à valider par Ricardo.
- **Partage** : chaque part est un paiement partiel normal de la fiche (même calcul serveur, même facture à la clôture) ; aucune fiche séparée n'est créée.
- **Courtoisie sur une ligne** : approbation `orders.cancel` + motif ; la ligne (ou la quantité choisie, la ligne est alors scindée) passe à 0 HTG, le prix d'origine est conservé pour le rapport des courtoisies ; le service et la TCA sont recalculés par le serveur. Le stock est déduit normalement (produit consommé).
- **Remboursement** sur une facture clôturée : la facture n'est jamais modifiée ; un avoir `AV-####` est créé, motif obligatoire, approbation `refunds.process`, montant plafonné au total facturé moins les remboursements déjà faits, clé d'idempotence. Modes : Cash HTG (caisse ouverte obligatoire, sortie dans l'attendu et le rapport X), carte, MonCash, ou « Avoir client » (crédit sur le compte du client, obligatoire).
- Statut : PROPOSÉE.

## D-021 — Stock déduit à l'envoi, par emplacement, sans bloquer le service
- Date : 30/11/2026 · Choix de Ricardo (« à l'envoi », « envoyer + alerte ») ; mise en œuvre proposée par Claude.
- Les ingrédients d'un plat sont déduits **quand la tournée part en cuisine ou au bar** (ou au « Lancer » d'un Hold), et non plus à la clôture de la facture. La clôture ne déduit plus rien (sauf reprise d'une déduction échouée, sans doublon).
- Ils sortent de l'**emplacement de stock qui porte le nom du centre de préparation** du plat (Cuisine principale, Cuisine petit-déj., Bar, Grill). Le total de l'article (NodeDR : `currentStock`, lots, mouvements) et la quantité de l'emplacement baissent ensemble.
- **Le service n'est jamais bloqué** : stock insuffisant → emplacement négatif ; fiche technique ou emplacement manquant → rien n'est déduit pour ce plat. Dans les trois cas, l'envoi réussit, le serveur voit « Stock à vérifier » et l'alerte est journalisée (`cormier.stock_alert`).
- Annulation avant préparation (Nouveau, Accepté) : les ingrédients reviennent à leur emplacement. Après le début de la préparation : rien ne revient (perte ou réaffectation, D-019). Courtoisie : le stock reste déduit (produit servi).
- Une ligne déduite une seule fois (`cormier_stock_usage`, unique par ligne et ingrédient) : renvoi, double « Lancer » ou clôture ne déduisent jamais deux fois.
- Coûts (coût moyen, valeur des déductions) visibles seulement avec `inventory.manage` ou `reports.financial.view`.
- Statut : VALIDÉE (règles de Ricardo) ; détails de mise en œuvre PROPOSÉS.

## D-022 — Mouvements du store et sort des articles annulés
- Date : 30/11/2026 · Cas du « poisson gâté » soulevé par Ricardo ; règles reprises de la maquette V15.7, mise en œuvre proposée par Claude.
- **Article annulé après le début de la préparation** (en préparation, prêt, servi), selon le motif :
  - « Produit jeté / détruit » → perte immédiate ;
  - « Correction facturation (produit servi) », « Courtoisie direction », « Produit conservé / réaffecté » → pas de perte ;
  - tout autre motif (ex. « Problème qualité », « Client a changé d'avis ») → **À vérifier** : un détenteur de `stock.approve` choisit « Perte confirmée » ou « Sans perte », avec une justification.
  - Une perte **reclasse** ce que la vente avait déjà déduit (aucune nouvelle sortie de stock) : elle apparaît dans « Pertes du jour » avec sa valeur.
  - Motif qualité : avis « Contrôler le lot » au store, à la direction, au responsable de salle et au chef.
  - Avant préparation : les ingrédients reviennent (D-021). Ceci remplace la règle « perte si la cuisine avait commencé » de D-019.
- **Demande interne DI-####** : demande (`stock.request`) → approbation par une autre personne (`stock.approve`) → préparation puis expédition par le store (`inventory.manage`, stock suffisant à la source) : le stock passe dans « En transit » → réception par le demandeur ou un responsable, partielle possible. Refus avec motif obligatoire. Le total de l'article ne change pas, seuls les emplacements bougent.
- **Perte déclarée** (casse, expiration, qualité…) : `stock.request`, `stock.approve` ou `inventory.manage` ; jamais plus que la quantité de l'emplacement ; le total baisse.
- **Comptage d'un emplacement** : saisi par le store ou un responsable, validé par un détenteur de `stock.approve` (lui-même, PIN sur place ou demande à distance) ; chaque écart devient un ajustement INV-#### (emplacement et total).
- Nouvelles permissions : `stock.request` (chef, cuisine, barman, store, responsable de salle) et `stock.approve` (responsable de salle ; direction et administrateur ont tout).
- Statut : PROPOSÉE.

## D-023 — Règles de stock des plats et lots de production
- Date : 30/11/2026 · Comportement de la maquette V15.7, mise en œuvre proposée par Claude.
- **Règle de stock d'un article du menu** (bouton de « Menu et prix ») : *recette* (ingrédients et quantités par portion, dans l'unité du stock), *article direct* (un seul article de stock, ex. bière) ou *prestation sans stock*. Modification réservée à `menu.price`, justification obligatoire. Chaque version (avant, après, qui, quand, pourquoi) est gardée dans le journal d'audit (`cormier.stock_rule`). Une prestation sans stock se vend sans déduction et sans alerte.
- **Lot de production PR-####** (sauces, marinades, jus…) : `production.record` ou `inventory.manage`, quantité et date d'expiration obligatoires. Les intrants sortent de l'emplacement de la préparation (refus si l'emplacement n'en a pas assez : on n'invente pas de stock) ; la préparation y entre au coût des intrants (coût moyen pondéré).
- **Pas de double déduction** : un plat dont la recette utilise une préparation déduit la préparation, jamais ses ingrédients bruts une seconde fois (TEST 16).
- « Prévu » du jour = quantité cible de la préparation (`parLevel` NodeDR) ; « Produit », « Consommé », « Perte » = mouvements du jour.
- Coûts des lots visibles seulement avec `inventory.manage` ou `reports.financial.view` (le chef voit les quantités).
- Statut : PROPOSÉE.

## D-024 — Food cost réel par département
- Date : 30/11/2026 · Formules du cahier des charges (§13) ; méthode proposée par Claude ; **remises réparties et courtoisies à part validées par Ricardo le 30/11/2026**.
- **Département** = emplacement de stock du centre de préparation (Cuisine principale, Grill, Bar = beverage cost, Cuisine petit-déj.). Un article dont le centre n'a pas d'emplacement est compté dans « Autres ».
- **Ventes nettes** : lignes envoyées sur la période, encore sur la note, au prix facturé hors taxes et hors service ; **la remise de la fiche est répartie au prorata** des lignes de la fiche. Les lignes offertes et annulées ne sont pas des ventes.
- **Food cost théorique** = coût recette des lignes vendues (quantités et coûts figés à l'envoi) ÷ ventes nettes × 100.
- **Food cost réel** = ce qui est réellement sorti de l'emplacement pour la vente ÷ les mêmes ventes × 100 : ingrédients des lignes envoyées (moins ce qui est revenu), annulées après préparation, pertes déclarées, et écarts des comptages INV-#### (un manquant constaté est une consommation, un surplus la réduit). Transferts et production sont internes et ne sont pas comptés deux fois.
- **Courtoisies à part** (food cost « net ») : le coût des lignes offertes sort bien du stock mais n'entre ni dans les ventes ni dans le réel comparé au théorique ; il est affiché sur sa propre ligne par département (décision de la direction, pas dérive de la cuisine). Les repas du personnel suivront la même règle.
- Pour chaque département : courtoisies, pertes et écart d'inventaire valorisés. **Plus gros écarts** : quantité théorique vs réelle par article et emplacement (hors courtoisies), valorisée au coût moyen.
- Périodes : aujourd'hui, semaine (du lundi), mois, à l'heure d'Haïti. Réservé à `inventory.manage` ou `reports.financial.view`. Calcul serveur uniquement.
- Statut : VALIDÉE.

## D-025 — Transformations et rendements
- Date : 30/11/2026 · Règles de la maquette V15.7 ; mise en œuvre proposée par Claude.
- **Fiche de transformation** (ex. poisson entier → filets 55 % + fumet 25 %) : produit brut, emplacement, sorties avec rendement standard et clé de coût, tolérance (± 3 points par défaut), délai maximum. Les 9 fiches de la maquette sont des valeurs de démonstration **à faire valider par Cormier** (rendements, clés, tolérances).
- **Saisie** (TR-####) : chef / cuisine (`production.record`), store (`inventory.manage`), barman pour le Bar seulement. Le brut doit être **à l'emplacement de la transformation** (sinon demande interne au store d'abord) ; ce qui est déjà saisi ou préparé pour une demande n'est plus disponible. Hors tolérance : motif obligatoire. Le stock ne bouge pas à la saisie.
- **Validation par une autre personne** (`stock.approve` ou `production.post`) ; hors tolérance, un détenteur de `stock.approve` (PIN ou à distance) si le valideur ne l'a pas. Rejet avec motif. À la validation : le brut sort de l'emplacement à sa valeur de stock, les sorties y entrent avec ce coût **réparti selon les clés** (arrondi sur la dernière sortie, total exact), au coût moyen pondéré ; la perte physique est enregistrée pour information à 0 HTG (son coût est déjà dans les sorties : aucune double déduction).
- Rendement : mesuré sur les sorties dans l'unité du brut ; écart en points (ou en % relatif si les unités diffèrent, ex. citron → jus). Rendement réel sous la tolérance → avis « Rendement faible » au chef et à la direction.
- Réglages (tolérance, délai, lieu) : `stock.approve` ou `production.post`, historisés dans l'audit.
- Délai d'attente affiché = heures depuis la dernière entrée du brut (réception, transfert, stock initial) en attendant les réceptions de l'étape 4f.
- Statut : PROPOSÉE.

## D-026 — Fournisseurs et réceptions de marchandises
- Date : 30/11/2026 · Règles de la maquette V15.7 ; réutilisation des réceptions NodeDR ; proposée par Claude.
- **Réception BR-####** par le store (`inventory.manage`), au **Store central**, avec ou sans bon de commande. Le traitement NodeDR est réutilisé (lot et date limite → lot de stock, coût moyen pondéré, quantités reçues du bon) ; il est légèrement étendu pour ranger la marchandise dans un emplacement et tourner dans la même transaction que l'enregistrement Cormier.
- Avec bon : livré, refusé, accepté = livré − refusé ; jamais plus que le reste à recevoir ; bon « Réception partielle » puis « Clôturé ». Prix = prix du bon sauf prix facturé saisi.
- Sans bon : prix saisi ou, à défaut, coût moyen actuel.
- **Écart de prix** : prix facturé > 5 % au-dessus du prix de référence (prix du bon, sinon coût moyen) → réception acceptée mais statut « Écart de prix » et avis aux achats et à la direction.
- **Une facture fournisseur n'est jamais réceptionnée deux fois** (même fournisseur, même numéro).
- Statut : « Écart de prix », sinon « À rapprocher » (facture saisie) ou « Facture attendue ». Le rapprochement facture et les paiements viennent à l'étape 4f-2.
- Fournisseurs : catégorie, devise, conditions, délai, note (table Cormier en plus du fournisseur NodeDR) ; dette = factures non payées (4f-2) ; alerte facture échue ou écart de prix récent.
- Statut : PROPOSÉE.

## D-027 — Demandes d'achat, cotations, bons de commande, factures et paiements fournisseurs
- Date : 30/11/2026 · Choix de Ricardo (articles + quantités ; bon sans cotation possible mais signalé ; comptable hors caisse) ; mise en œuvre proposée par Claude.
- **Demande d'achat DA-####** (`purchase.manage`) : département, priorité, budget estimé facultatif, **lignes article + quantité** (unité de l'article). Réutilise `purchase_requests` NodeDR ; métadonnées Cormier à part.
- **Approbation** (`purchase.approve`, jamais par le demandeur) ; rejet avec motif obligatoire. `purchase.approve` n'est donné à aucun rôle par défaut (Direction/Administrateur l'ont en tant que propriétaires) ; à attribuer explicitement.
- **Cotations CT-####** facultatives (`purchase.manage`) : fournisseur, prix unitaire par article, délai, conditions ; comparées de la moins chère à la plus chère.
- **Bon de commande BC-####** (`purchase.manage`) : depuis la cotation choisie, ou **sans cotation** (fournisseur + prix saisis) → bon marqué « Sans cotation » dans Achats. La demande passe « Commandée » ; un bon par demande. La réception reste celle de D-026.
- **Facture fournisseur** (`accounting.manage`, comptable) : saisie sur une réception (une facture par réception ; numéro unique par fournisseur) ; **rapprochée** si l'écart avec la valeur reçue ≤ max(1 HTG, 0,5 %), sinon réception « Écart facture » et écart affiché. Échéance saisie ou calculée selon les conditions du fournisseur (« 15 jours », « 30 jours », comptant = jour même).
- **Paiement fournisseur** (`accounting.manage`) : virement, chèque, espèces (trésorerie), MonCash ; partiel possible, jamais au-delà du reste ; **hors caisse du POS** (aucun mouvement de tiroir). Dette fournisseur = factures non soldées.
- Écran : le comptable voit Fournisseurs (réceptions à facturer, factures à payer) ; module ajouté au rôle Comptable de la maquette.
- Idempotence : clé `clientRequestId` sur demande, cotation, bon, facture et paiement ; numérotation sous verrou.
- Validé par Ricardo le 30/11/2026 : seuil de rapprochement 0,5 % (min. 1 HTG) conservé ; `purchase.approve` réservé à la Direction et à l'Administrateur ; le comptable voit Fournisseurs.
- Statut : VALIDÉE.

## Décisions en attente
- Intégrations : version ASI PMS + documentation API ; QuickBooks Online ou Desktop.
- PIN sur place en complément du centre d'approbations (D-009).
- Répartition du service charge 5 % et des pourboires.
