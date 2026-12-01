# Corrections — full-system-repair

| ID | Correction | Fichier | Test | Résultat | Statut | Commit |
|---|---|---|---|---|---|---|
| C1 | `repRows` ignore l'historique de démo en mode réel. `repFocus` vérifie produit, lignes, client. | `apps/web/public/rms/index.html` | Syntaxe `new Function` ; parcours navigateur avant le correctif de date. | Page Rapports construite. La date 30/11 n'a pas été revue dans le navigateur après `localDay`. | Corrigé | `816c3a5` |
| C2 | Totaux du jour depuis les fiches réelles. Plus de lecture du client de démo `c3`. | même fichier | Même contrôle de syntaxe. | Tableau de bord affiché lors du parcours précédent. | Corrigé | `816c3a5` |
| H1 | Bandeau réel : caisse, lecture ASI, taux. La simulation reste sur `?demo=1`. | même fichier | Syntaxe. Pas de nouveau clic après édition. | Copié dans le conteneur web. | Corrigé | `816c3a5` |
| H2 | L'aperçu dit qu'il additionne les paiements et qu'aucun fichier n'est produit. | même fichier | Syntaxe. | Mensonge retiré. Export toujours absent (R1). | Partiel | `816c3a5` |
| H3 | Variable locale `pool` avant `request()`. | `asi-stay.service.ts` | Image backend déjà en service (lectures ASI). `tsc` global non relancé. | Présent dans le commit. | Corrigé dans le source | `816c3a5` |
| M1 | `localDay` pour les fiches et les périodes de rapport. | `index.html` | Syntaxe. Navigateur encore vu en 01/12 avant ce correctif. | À revérifier à l'écran. | Corrigé, validation visuelle ouverte | `816c3a5` |
| H4 | Texte JBS : « Aucune exonération automatique ». | `index.html` | `rms-business-claims` | 3/3 | Corrigé | `4faee9f` |
| H5 | Cartes Intégrations branchées sur l'état réel. | `index.html` | même test | 3/3 | Corrigé | `4faee9f` |
| M4 | Pastille « Non planifié » en mode réel. | `index.html` | même test | 3/3 | Corrigé | `4faee9f` |

Aucune fonction retirée. Aucune règle métier ajoutée. Aucune donnée supprimée.
