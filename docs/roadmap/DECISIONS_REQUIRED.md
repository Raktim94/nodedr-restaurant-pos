# Décisions à prendre

Phase 0. Aucune de ces lignes n'est implémentée.

## Oui / non suffisent

| # | Question | Avis | Si vous dites oui |
|---|---|---|---|
| 1 | Corriger le titre Finance quand l'onglet est Chambres ? | Oui. Le solde ASI n'est pas une créance du restaurant. | Lot A |
| 2 | Cacher « Envois automatiques » sur l'onglet Chambres ? | Oui. Ce bloc n'a rien à voir avec ASI. Aucun email ne part. | Lot A |
| 3 | Retirer le libellé « Résultats » (`g4`) qui n'est dans aucun menu ? | Oui. Aucun écran n'est dedans. | Lot A |
| 4 | Afficher qui a **ouvert** la fiche, et laisser chaque commande avec son serveur ? | Oui, c'est ce que vous venez de décrire. | Lot B |
| 5 | Changer le mot de passe SQL de lecture ? | Oui, de votre côté, après l'essai. Pas dans Git. | Vous, sur SQL Server |
| 6 | Lancer les e2e sur une base vide, séparée de l'essai ASI ? | Oui, quand vous l'autorisez. | Lot C |

## À trancher plus tard, pas maintenant

| # | Question | Pourquoi ce n'est pas décidé |
|---|---|---|
| 7 | Heure de fin de journée commerciale | Sans heure, on ne code pas la business date. |
| 8 | Deux tarifs (groupe, soir) ou un seul prix | Les grilles ORO attendent cette réponse. |
| 9 | Un supplément a-t-il un prix et un stock, ou seulement une note | Les attributes ORO. |
| 10 | Partage des pourboires | Le montant est enregistré. La répartition ne l'est pas. |
| 11 | Réouverture d'une facture | La règle actuelle l'interdit (D-019). Un avoir suffit, sauf si vous changez la règle. |
| 12 | QuickBooks Online ou Desktop | F-071. |
| 13 | Écriture du folio ASI | F-070. Interdit tant que ce n'est pas spécifié. |
| 14 | Cartes cadeaux, paie, livraison, éditeur de pages | Non demandés par le resort pour l'ouverture. Avis : ne pas les faire. |

## Permissions

La liste ORO (hold, void cooked, refund, discount, settle, transfer…) est une **liste de gestes**, pas les droits de vos employés. Les dix profils Cormier restent la référence. On n'ajoute pas un rôle « Manager2 » ni « Data entry ».

Quand vous voudrez le lot A, le lot B, ou les deux, dites-le. Rien d'autre ne partira en même temps.
