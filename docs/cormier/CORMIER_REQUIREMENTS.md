# Cormier RMS — Cahier des charges

Client : Cormier Plage Resort, Cap-Haïtien · Responsable : Ricardo Emmanuel Michel
Base : NodeDR OrderRestro (AGPL-3.0-only). Ne pas reconstruire : réutiliser, adapter, documenter, tester.

## 1. Modules
Dashboard · POS · Customers · Kitchen · Bar · Inventory · Recipes · Production · Food Cost · Procurement · Suppliers · Finance · Reports · Integrations · Users · Administration · Audit Log · Notifications · Mobile · Backup & Recovery. Tous communiquent entre eux.

## 2. Customer Management (entité centrale du POS)
- **Identification** : nom, téléphone, email (facultatif), permis, passeport/pièce, chambre, identifiant unique. Données sensibles masquées, accès restreint, collecte minimale.
- **Types** : passage, hébergé, régulier, entreprise, crédit personnel, employé, VIP, courtoisie JBS.
- **Comptes** : ouvert la journée ou plusieurs jours, paiement immédiat, plusieurs serveurs et commandes par compte, historiques consommations/paiements, solde disponible/dû, plafond, statut.
- **Zones** : Plage, Terrasse, Restaurant, Bar, Chambre. Table jamais obligatoire. Changement de zone sans perte de commandes.
- **ASI PMS** : clients hébergés, chambres occupées, transfert des consommations autorisées vers le compte hôtel, sans doublon, statut du séjour vérifié. Pas d'écriture directe en base.

## 3. POS
Recherche/création rapide de client ; commande sans table, par chambre, par zone ; sur place, takeaway, delivery ; commande ouverte, modification, ajout, transfert, fusion, split ; réimpression ; historique ; recherche par ticket ou client ; produits indisponibles ; remises, annulations, remboursements, pourboires, promotions.
Interface : client actif, chambre/zone, serveur, catégories, produits, panier, commandes ouvertes/récentes, paiement, solde dû, statut de préparation. Recherche d'un compte par nom, téléphone, chambre ou numéro.

## 4. Paiements et facturation
- **Modes** : cash USD, cash HTG, carte, MonCash, NatCash, chèque, virement, crédit personnel, crédit entreprise, compte chambre ASI PMS, prépayé, courtoisie JBS.
- **Multidevise** : HTG/USD, taux configurable et historisé, devise principale configurable, plusieurs devises par facture, montant en devise d'origine, conversion vers devise comptable, rendu de monnaie, différences de change, arrondis cohérents, rapports par devise.
- **Facturation** : paiements mixtes et partiels, split par article/quantité, fusion, remises employé/commerciales, plafond, remboursements, acomptes, historique.
- **Comptes de crédit** (personnel, entreprise, chambre, JBS, prépayé) : solde, plafond, historique, ouverture, échéance, responsable, statut, relevé, paiements reçus.
- **Fiscalité** : TCA configurable, service charge (5 %), taxes incluses ou non, plusieurs taxes par produit, exonérations, catégories fiscales, historique, autorisation superviseur. Aucune exonération présumée par mode de paiement (voir D-004).

## 5. Caisses
Caisse centrale ou caisses indépendantes ; ouverture, fonds par devise, fermeture, rapports par shift et caissier, cash in/out, comptage, écart avec motif obligatoire, validation superviseur, rapports X et Z, historique, détail par mode et par devise.

## 6. Cuisine et bar
- Centres : cuisine principale, cuisine petit-déjeuner, bar, grill. Produit associé à un ou plusieurs centres, routage automatique, KDS et impression.
- KDS : New, Accepted, Preparing, Ready, Served, Cancelled ; temps, priorité, client, chambre/zone, serveur, notes, allergies, modificateurs, quantités, réimpression, distinction nouvelle commande / ajout.
- Contrôles : motif d'annulation, superviseur, historique, utilisateur, horodatage, indisponibilités, notification « prêt » au serveur.
- Imprimantes : Epson TM-U220, Bixolon SRP-350 Plus III, ESC/POS, USB et réseau, tiroirs-caisses. Tests réels obligatoires.

## 7. Inventaire
- Emplacements configurables : store central, cuisine principale, cuisine petit-déjeuner, bar, chambres/housekeeping.
- Fiche produit : nom, code, SKU, code-barres, catégorie, unités achat/consommation et facteur, fournisseur, prix, devise, coût moyen, min/max, disponible, lot, expiration, emplacement.
- Mouvements : initial, réception, sortie, transfert, retour, ajustement, consommation, production, perte, expiration, casse, courtoisie, repas personnel — chacun avec utilisateur, date, emplacement, référence, motif.
- Demandes internes : Draft → Pending Approval → Approved/Rejected → Preparing → Dispatched → Received (ou Cancelled).
- Inventaires : quotidien/hebdo/mensuel, par département ou catégorie, double comptage facultatif, théorique vs réel, écarts en quantité et valeur, justification, validation.
- Valorisation : CMP, historique, lots, FIFO si pertinent, par emplacement et globale.
- Alertes : stock faible, rupture, surstock, expiration proche/dépassée, écart, demande non traitée.

## 8. Recettes
Recettes de plats et cocktails, sous-recettes, préparations intermédiaires, combos, portions, rendement, unités et conversions (kg/g, L/ml, bouteille/portions, caisse/carton/unités, personnalisées), coût par ingrédient et total, prix, marge, versions. Rendement : brut, net, pertes, %, coût réel par portion. Modifications importantes historisées et approuvées. Une vente déduit chaque ingrédient.

## 9. Production
Journalière, planifiée, par lot ; prévu, produit, consommé ; coût, pertes, restes, invendus, repas personnel, offerts, courtoisies, expiration. Aucune double déduction production / sous-recette / vente.

## 10. Food Cost
Indicateurs : food cost théorique et réel, beverage cost, coût par recette et portion, marges par produit et département, écarts, pertes, repas personnel, courtoisies, prix recommandé, historique.
- Théorique = coût théorique des ingrédients vendus / ventes nettes × 100
- Réel = consommation réelle valorisée / ventes nettes × 100
- Consommation réelle = stock initial + achats + transferts entrants − stock final − transferts sortants (ajustements documentés)
- Écart = réelle − théorique ; Marge brute = ventes nettes − coût des produits vendus

## 11. Achats et fournisseurs
Demande → approbation → cotations → comparaison → sélection → bon de commande → réception → contrôle qualité → rapprochement facture → paiement. Priorité, département, budget, réceptions partielles, dettes, retours, notes de crédit, historique des approbations. Contrôle de réception (commandé/livré/accepté/rejeté, prix, qualité, expiration) avec alerte d'écart.
Fournisseurs : fiche, contacts, produits, conditions, devise, historiques achats/prix, factures, paiements, dettes, retours, évaluation, délais, qualité, fiabilité. Alertes : hausse de prix, retard, facture échue, réappro, budget, écart.

## 12. Dashboard et rapports
- Dashboard : CA, ventes par département/devise/mode, commandes, clients, panier moyen, food/beverage cost, marge, stock, créances, dettes, écarts de caisse, pertes, courtoisies, performance, budgets. Filtres de période, département, serveur, caisse, devise, établissement ; comparaisons N-1 et budget.
- Rapports ventes (daily sales, product mix, catégorie, département, serveur, paiements, devises, remises, voids, remboursements, taxes, service charge), stocks (mouvements, valorisation, consommation, écarts, transferts, inventaire, pertes, expirés), food cost, finance (relevés client, crédits perso/entreprise, JBS, chambres, fournisseurs, impayés, caisses, écarts, **taxes retirées**).
- Formats PDF, Excel, CSV, impression ; envois automatiques planifiés.

## 13. Utilisateurs, audit, sécurité
- Profils : Direction, Admin IT, Caissier, Serveur, Chef cuisine, Barman, Responsable store, Responsable achats, Comptable, Floor Manager. Permissions voir/créer/modifier/approuver/annuler/exporter/imprimer/rapports/finances/données personnelles, par rôle et par utilisateur.
- Audit : connexions, transactions, annulations, remboursements, remises, prix, taxes, recettes, ajustements, approbations, fermetures de caisse — utilisateur, action, objet, horodatage, ancienne/nouvelle valeur, motif, référence. Journaux protégés.
- Sécurité : 2FA, sessions, HTTPS distant, limitation des tentatives, segmentation réseau, sauvegardes chiffrées, secrets hors Git, PostgreSQL jamais exposé.

## 14. Intégrations
ASI PMS (priorité haute), QuickBooks (version à identifier, mapping de comptes configurable, sans doublon), site web Cormier (menu publié sous contrôle, rien de sensible), menu QR (FR/EN/Créole), WhatsApp (API officielle, consentement), API REST versionnée.

## 15. Infrastructure
Serveur local Cormier (frontend, backend, PostgreSQL, KDS, impression) ; serveur Contabo (sauvegarde chiffrée, supervision, démo, test). Fonctionnement sans Internet. Sauvegardes quotidiennes chiffrées, locales et distantes, rétention, intégrité, tests de restauration. Multi-établissement sans mélange des transactions. Mobile pour serveurs, direction, store, floor manager.

## 16. UI/UX
Professionnelle, tactile, responsive, accessible, light/dark, identité Cormier (logo non modifié). Sidebar : Overview, POS, Customers, Orders, Kitchen Display, Inventory, Recipes, Production, Food Cost, Procurement, Suppliers, Finance, Reports, Team, Integrations, Settings. Langues : français, anglais, créole haïtien, traduction centralisée.
