# Audit fonctionnel Cormier RMS — 30 novembre 2026

Statuts utilisés : fonctionnelle et testée (unitaires ou parcours déjà vu), fonctionnelle partiellement, simulée, non implémentée, bloquée, validation humaine requise. Aucune ligne n'est « cassée » après C1 et C2. Les e2e historiques ne sont pas rejoués : une fonction n'est « testée » ce soir que si la commande figure dans `TEST_REPORT.md`.

Lecture des décisions D-003 à D-027, du cahier des charges, du shell `apps/web/public/rms/index.html` (mode réel `LIVE`) et des services `cormier-pos`.

Légende : **Opérationnel** = écran réel et persistance serveur. **Partiel** = règle serveur en place, écran ou cas incomplet. **Simulé** = le geste existe dans la maquette, pas dans la base. **Non implémenté** = pas de parcours. **Cassé** = le parcours réel échoue.

## Synthèse

| Fonction | État | Preuve |
|---|---|---|
| POS et comptes clients | Partiel | Création, zone, pièce chiffrée, fiche ouverte : `POST /customers`, bootstrap. Compte multi-jours : la fiche reste ouverte tant que le solde n'est pas nul (D-015). Pas de recherche unique « téléphone ou chambre » côté serveur au-delà de la liste chargée. |
| Commandes sur plusieurs jours | Partiel | Rien ne clôture la fiche à minuit. L'historique Rapports du jour filtre par date locale ; la fiche elle-même reste. Pas de test e2e « nuit passée » relancé ici. |
| Plusieurs serveurs | Partiel | Chaque tournée enregistre `createdById`. L'en-tête de fiche affiche le serveur de la dernière tournée (`srv`), pas la liste des serveurs. |
| Paiements mixtes et partiels | Opérationnel | `POST /customers/:id/payments`, plusieurs lignes, solde, clôture à 0,50 HTG près, idempotence. Pont `livePok`. Compte chambre refusé dans `LIVE_PAY_METHODS`. |
| USD et HTG | Partiel | Chaque paiement garde sa devise et le taux du moment (D-003). Taux modifiable `POST /rates` avec `settings.manage`. Devise comptable HTG. Le module « devise principale configurable » du cahier n'existe pas : HTG est fixé. |
| Split | Partiel | D-020 : le partage est un paiement partiel, pas une nouvelle fiche. L'écran d'encaissement le permet. Pas de split qui crée deux additions. |
| Merge | Partiel | Le transfert de fiche entière (`POST /transfer`) réunit les tournées chez le client de destination. Pas d'autre fusion. |
| Void avant / après préparation | Opérationnel | `cormier-void.service.ts` : avant `PREPARING` le stock revient ; après, le sort dépend du motif (D-022). Approbation PIN ou demande 15 min. |
| Stock selon le motif de void | Opérationnel | Jeté → perte sans nouvelle sortie. Servi, courtoisie direction, conservé → pas de perte. Autre motif → « À vérifier » (`stock.approve`). |
| Hold sans déduction | Opérationnel | `sendRound` retourne avant toute déduction si `hold` est vrai (vers la ligne 638). La déduction part au `launch`. |
| Recettes, transformations, sous-recettes | Partiel | Règle recette / article direct / sans stock (D-023). Lot de production sans double déduction. Transformation TR : le stock ne bouge qu'à la validation (D-025). Les 9 fiches de rendement sont des valeurs de démo, encore à valider par Cormier. |
| Transferts de stock | Opérationnel | Demande interne DI, transit, réception partielle (D-022). Le total article ne change pas. |
| Food cost et beverage cost | Opérationnel | `GET /stock/foodcost`, écran Food cost branché. Bar = beverage cost. La carte du tableau de bord n'affiche pas ce pourcentage en mode réel. |
| Crédits et prépaiements | Opérationnel | Comptes, plafond, blocage 30 jours, prépayé plafonné à l'avoir, espèces dans la caisse ouverte (D-018). |
| Courtoisie JBS | Partiel | Mettre une fiche sur un compte JBS ne retire pas la taxe (D-018, validée). L'écran Paramètres disait encore « règle à valider » : corrigé. La courtoisie d'une ligne (prix à 0, stock déduit) est `POST /comp`. |
| Taxes et exemptions | Opérationnel | Service 5 % et TCA 10 % calculés par le serveur. Retrait manuel, motif et justificatif, `tax.exempt` (D-004). Aucun retrait parce que le mode est JBS. |
| Centre d'autorisations | Partiel | Demandes `orders.cancel`, PIN ou appareil du responsable, 15 min, une fois, pas d'auto-approbation. Pas un centre unique pour tous les types d'accords (caisse, stock, remise ont leurs propres contrôles). |
| Approbateurs multiples | Partiel | Tout détenteur de la permission peut trancher. Pas de quorum « deux signatures ». La spec n'exige pas un quorum. |
| Permissions par utilisateur | Opérationnel côté NodeDR | `userPermissionOverride` dans `users.service.ts`, test `permission-overrides-rbac.spec.ts` (non relancé ce soir). Le shell RMS lit `liveUserPerms` renvoyées par `/auth/me`. |
| Ouverture et fermeture de caisse | Opérationnel | `cash/open`, `move`, `close`. Espèces refusées caisse fermée. |
| Écarts de caisse | Opérationnel | Motif obligatoire et `cash.manage` si l'écart n'est pas nul (D-017). |
| Imprimantes cuisine et bar | Simulé | File locale du navigateur, statut « Simulée ». Aucun ESC/POS n'est envoyé. L'écran le dit. |
| KDS et routage | Partiel | Statuts New → Served via `POST /tickets/:id/status`. Le centre vient de la station du plat. L'impression physique n'accompagne pas le ticket. |
| Appareils et tablettes partagées | Partiel | Poste enregistré, PIN, session (`cormier-stations`, e2e documenté 7/7 le 29/11, non relancé). Gestion des appareils du shell : stockage local du navigateur. |
| ASI PMS | Partiel | Lecture des chambres, dates, solde USD, équivalent HTG, alerte départ si solde > 0. Écriture du compte chambre : non implémentée, et refusée à l'encaissement. |
| QuickBooks | Non implémenté | Bouton : toast « en attente de la version ». F-071 bloqué. L'écran Intégrations ne dit plus qu'un export existe. |
| DSR et Product Mix | Partiel | Le Floor Manager a un product mix sur les fiches du jour (quantités). Le catalogue Direction ouvre le même total de paiements pour chaque titre, y compris Daily Sales. Pas de DSR serveur. |
| Historique et audit | Partiel | Actions métier journalisées côté serveur (audit Nest / tables Cormier). L'écran Paramètres montre d'abord le journal local du navigateur (`cormier-rms-audit-v12`), pas le journal complet du serveur. |
| Sans Internet | Partiel | Le POS parle au serveur local. Il n'y a pas de file qui rejoue des ventes si ce serveur est éteint. Le test e2e `sync-offline` était à 0/12 le 29/11, non relancé. |
| Sauvegarde et restauration | Partiel | Scripts `deploy/cormier/backup-offsite.sh` et `restore-test.sh` (D-007, D-016). Aucune sauvegarde n'a été lancée ni restaurée dans cette passe. |

## Corrections de cette passe

Un libellé contredisait une règle déjà validée, et l'écran Intégrations présentait des connexions qui n'existent pas.

- Paramètres : « Courtoisie JBS · Règle fiscale à valider » devient « Aucune exonération automatique » (D-018).
- Intégrations en mode réel : ASI selon la configuration réelle, QuickBooks « Aucun export », Menu QR et site « Non relié », plus de « 2 charges en file » ni « 2 clés actives ».
- Envois automatiques de rapports en mode réel : « Non planifié » au lieu de « Actif ».

Aucune règle nouvelle. Aucune intégration simulée pour la faire passer pour réelle.

## Test exécuté

`node --test apps/web/lib/rms-business-claims.test.ts` : 3/3 passés (règle JBS, intégrations sans fausse connexion, envois non planifiés). Syntaxe des trois scripts de `index.html` : acceptée. Les e2e Cormier et la suite backend complète n'ont pas été relancés.
