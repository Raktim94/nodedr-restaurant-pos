# Problèmes — full-system-repair

## Corrigés dans les commits de la soirée

| ID | Criticité | Module | Description | Cause | Impact | Commit |
|---|---|---|---|---|---|---|
| C1 | P0 | Rapports | La page Rapports laissait le HTML de Finance. | `HIST` de démo lu après `liveClear`. | Écran faux, exception. | `816c3a5` |
| C2 | P0 | Tableau de bord | Back office vide pour Direction. | Lecture de `CB('c3')` absent en mode réel. | Module inaccessible. | `816c3a5` |
| H1 | P1 | Bandeau | « 2 charges en file » et simulation alors que la lecture ASI est réelle. | Texte fixe. | Décision opératoire sur une donnée fausse. | `816c3a5` |
| H3 | P1 | ASI | `TS2531` sur `this.pool`. | Rétrécissement TypeScript perdu. | Build strict cassé. | `816c3a5` |
| M1 | P2 | Rapports | « Aujourd'hui » passait au lendemain après 19 h (Haïti). | `toISOString` en UTC. | Mauvais jour de caisse. | `816c3a5` |
| H2 | P1 | Rapports | Voir / PDF / Excel / CSV montraient le même total comme si c'était le rapport choisi. | Maquette non reliée. | Fausse pièce comptable. Le texte le dit maintenant. L'export n'existe pas. | `816c3a5` |
| H4 | P1 | Paramètres | « Règle fiscale JBS à valider » alors que D-018 est validée. | Libellé de maquette resté. | Le personnel pouvait croire l'exonération automatique encore ouverte. | `4faee9f` |
| H5 | P1 | Intégrations | File ASI, menu QR en ligne, deux clés API. | Cartes statiques. | Intégration déclarée à tort. | `4faee9f` |
| M4 | P2 | Rapports | Envois automatiques marqués « Actif ». | Aucun planificateur. | Fausse exploitation. | `4faee9f` |

## Restants

| ID | Criticité | Module | Description | Pourquoi ce n'est pas corrigé ici |
|---|---|---|---|---|
| R1 | P1 | Rapports | Pas de DSR, product mix Direction, PDF, Excel, CSV réels. | Construire un faux fichier violerait la consigne. Le format comptable n'est pas tranché. |
| R2 | P1 | ASI | Compte chambre (écriture folio) non implémenté. F-070. | Écriture externe interdite sans interface autorisée. |
| R3 | P1 | QuickBooks | Non connecté. F-071. | Version Online ou Desktop non choisie. |
| R4 | P1 | Imprimantes | File navigateur, statut simulé. Epson U220 et Bixolon non testés sur le matériel. | Pas d'imprimante accessible dans cette session. |
| R5 | P2 | Tableau de bord | Food cost de la carte = « — » en mode réel. | Le pourcentage réel est sur l'écran Food cost. L'afficher ici sans calcul serveur inventerait un chiffre. |
| R6 | P2 | Clients | L'en-tête de fiche ne montre que le dernier serveur. | Chaque tournée garde son auteur. Changer l'affichage est une décision d'écran, pas un bug de stock. |
| R7 | P2 | Audit | Paramètres montre d'abord le journal du navigateur. | Brancher le journal serveur demanderait un écran et un filtre, pas un collage. |
| R8 | P2 | Hors ligne | Pas de rejeu si le serveur local est éteint. E2E `sync-offline` à 0/12 le 29/11, non relancé. | Reprendre ce test exige une base isolée. |
| R9 | P2 | Sauvegarde | Scripts présents, aucune sauvegarde ni restauration exécutée ce soir. | Une restauration d'essai touche une base. Autorisation requise. |
| R10 | P2 | Documentation | `PROJECT_STATUS` dit encore F-070 « obtenir la doc » sans distinguer la lecture de test. | Formulation à valider par Ricardo. |
| L1 | P3 | Rapports | L'onglet chambres affiche aussi « Envois automatiques ». | Mise en page, pas une fausse donnée financière. |
| L2 | P3 | Finance | L'en-tête parle de créances sur l'onglet chambres. | Idem. |
| L3 | P3 | Navigation | Groupe sidebar « Résultats » inutilisé. | Pas de fonction perdue : les écrans sont dans les cinq tuiles. |
| S1 | P1 | Sécurité | Le mot de passe SQL de lecture a circulé dans le chat de mise au point. | Le révoquer se fait sur SQL Server, pas dans Git. Valeur non recopiée. |

Total détecté dans ces deux passes : 18. Corrigés dans le code : 9 (H2 partiellement : le mensonge est retiré, l'export reste absent et compte dans R1). Restants : 14 lignes ci-dessus, dont H2/R1 se recouvrent. Comptage exécutif : 9 corrigés, 13 restants ouverts (R1 à R10, L1 à L3, S1), H2 clos comme libellé et rouvert comme R1 pour l'export.
