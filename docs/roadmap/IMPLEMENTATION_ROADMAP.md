# Feuille de route révisée — après phase 0

Rien dans cette liste n'est autorisé à être développé par ce document. Chaque lot attend un oui explicite.

Ordre : d'abord ce qui évite une fausse lecture, ensuite ce qui rapproche les chiffres, ensuite seulement les nouveautés ORO.

## Indispensable

| Lot | Contenu | Dépend de | Critère d'acceptation | Retour arrière |
|---|---|---|---|---|
| A | Titre Finance selon l'onglet. Masquer « Envois automatiques » sur l'onglet Chambres. Retirer le libellé mort `g4`. | Rien | Chambres n'affiche plus « créances » ni la liste d'emails. Aucun écran ne disparaît. | Revenir au commit précédent. |
| B | En-tête : « Ouvert par » (créateur ou première tournée) et serveur de chaque commande. Le sélecteur reste l'assigné. | Rien | Deux serveurs sur la même fiche se voient. Le dernier envoi ne remplace pas l'ouvreur. | Revenir au commit. |
| C | Base de test vide, puis e2e billing, stock, void, caisse. | Votre accord pour une base isolée | Les tests cités passent. La base d'essai ASI n'est pas touchée. | Jeter la base de test. |
| D | Rapprochement d'une journée : somme des fiches, somme des paiements, caisse, remises, taxes. Écart affiché, pas masqué. | C | Un jeu de ventes connu retombe sur les mêmes totaux. | — |

## Utile

| Lot | Contenu | Dépend de |
|---|---|---|
| E | Rapport exonérations (qui, motif, justificatif) et liste des gestes sensibles. | D |
| F | Ventes par heure comme rapport du catalogue, à partir des fiches. | D |
| G | Journal d'audit serveur dans Paramètres, à la place du journal navigateur. | C |
| H | Motifs de void éditables par la direction, sans changer le lien motif → stock (D-022). | Votre liste de motifs |
| I | Journée commerciale (heure de bascule). | Vous fixez l'heure |

## Optionnel, plus tard

Menu page designer, grilles tarifaires, coupons, suppléments prix+stock, cours de service, réservations, présences, pourboires répartis, cartes cadeaux, livraison, paie, planificateur d'emails, QuickBooks, écriture ASI.

## Déjà suffisant — ne pas refaire

Hold sans stock, void selon motif, paiements mixtes HTG/USD, crédits et prépayés, JBS sans exo automatique, food cost D-024 sur son écran, lecture ASI, KDS statuts, transferts de stock, achats D-027.

## Stabilisation encore devant la production

Les lots A et B sont petits et sûrs. Ils ne rendent pas l'application prête. La production attend le lot C et D, le changement du mot de passe SQL, une impression réelle, et une sauvegarde testée. Décision actuelle inchangée : **NOT READY FOR PRODUCTION**.
