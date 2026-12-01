# Analyse d'écart ORO → Cormier RMS

Date : 30 novembre 2026. Phase 0 seulement. Aucun code applicatif modifié.

Source ORO : intitulés de menus et de permissions vus sur des captures. Ce ne sont pas des spécifications internes. Source Cormier : `docs/cormier/DECISIONS.md` (D-001 à D-027), cahier des charges, shell `apps/web/public/rms/index.html`, services `apps/backend/src/modules/cormier-pos/`, schéma Prisma NodeDR (cartes cadeaux, coupons, présences, quarts).

## Avis, dans l'ordre

### 1. Serveur qui a ouvert la fiche (R6)

Aujourd'hui l'en-tête affiche `a.srv`, et ce champ est le serveur de la **dernière** tournée (`rounds.at(-1)` dans le bootstrap, ligne ~228 de `cormier-pos.service.ts`, et ligne 754 du shell pour la démo). Chaque tournée garde pourtant son auteur (`createdById` / `r.srv`).

À faire quand vous l'autoriserez, sans nouvelle règle d'argent :

- « Ouvert par » = la personne qui a créé le compte, sinon le serveur de la première tournée.
- Chaque commande continue d'afficher son propre serveur.
- La liste déroulante « Serveur » de l'en-tête reste le serveur **assigné** au compte (celui qui encaisse ou suit le client), distinct de l'historique.

Les permissions que vous avez collées (section 4 du cahier ORO) ne sont pas une matrice Cormier. Elles servent de liste à comparer. Ne pas les copier telles quelles : un caissier ORO et un caissier Cormier n'ont pas le même métier (D-012, caisse centrée sur la fiche).

### 2. « L'onglet chambres de Rapports affiche aussi les envois »

Ce n'est pas un envoi de chambres vers ASI. Sous la liste des chambres, le même bloc « Envois automatiques » (ventes du jour par email, food cost le lundi, etc.) reste affiché, parce qu'il est **en dehors** du choix d'onglet dans `fullReportView`. En mode réel la pastille dit « Non planifié » : aucun email ne part. Rien à corriger côté ASI. On peut simplement cacher ce bloc quand l'onglet est « Chambres ».

### 3. L'en-tête Finance sur l'onglet chambres

Oui, il faut le corriger. Le titre « X HTG de créances » est calculé **avant** les onglets (`V.finance`, vers la ligne 1025). Il reste affiché quand on regarde les chambres, alors que le solde ASI n'est pas une créance restaurant (D-018 : le compte chambre est bloqué ; ne pas additionner folio hôtel et addition). Le titre doit suivre l'onglet : créances sur Comptes, chambres sur Chambres.

### 4. Groupe « Résultats »

Il est défini (`g4`) et **n'est pas** dans `GROUPS`. La barre ne l'affiche donc pas comme menu utile ; le libellé traîne. Le retirer ne supprime aucun écran : Finance, Rapports et Food cost sont dans le groupe `g6`. À retirer au prochain lot autorisé.

### 5. Mot de passe SQL

Vous le changez vous-même sur SQL Server après l'essai. Ne pas le coller dans le dépôt. Rien à faire dans Git.

### 6. Ce qui, dans ORO, mérite d'être gardé pour Cormier

Indispensable et déjà en grande partie là : fiches ouvertes, void avec motif, remises avec plafond, caisse, paiements mixtes, clients et crédits, KDS, stock par emplacement. Utile et partiel : rapports par produit, par heure, par employé, exemptions, sorties de caisse, historique de session. À écarter pour l'instant : éditeur visuel de pages, cartes cadeaux, pizza builder, livraison, paie, menu QR « en ligne ». Le détail est dans `FEATURE_MATRIX.md`.

## Ce qu'il ne faut pas copier

- L'interface ORO.
- Les rôles ORO (Administrator, Waiter, Cashier) à la place des dix profils Cormier.
- Une exonération automatique parce qu'un mode de paiement est JBS (D-004, D-018, déjà validé).
- Un plan de tables obligatoire (le compte client est le centre).
- Une écriture ASI ou un export QuickBooks tant que la version et le droit d'écrire ne sont pas décidés.

## Preuves rapides

| Sujet | Où |
|---|---|
| Dernier serveur seulement | `cormier-pos.service.ts` `srv: rounds.at(-1)` |
| Auteur de chaque tournée | `cormierRounds.createdById` |
| Envois sous les chambres | `fullReportView`, bloc `SCHED` après le ternaire des onglets |
| Titre créances toujours visible | `V.finance` h1 avant `finTab` |
| `g4` inutilisé | `L.g4` puis `GROUPS` sans `g4` |
| Food cost serveur | `GET /stock/foodcost`, D-024 |
| Cartes cadeaux, coupons, présences | modèles Prisma NodeDR `GiftCard`, `Coupon`, `Attendance`, `Shift` — pas branchés sur le shell Cormier |
