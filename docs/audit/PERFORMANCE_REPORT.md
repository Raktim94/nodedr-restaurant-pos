# Performance — 30 novembre 2026

Aucune mesure. Pas de score de charge, pas d'`EXPLAIN`, pas de profil mémoire.

## Constats de lecture, pas des benchmarks

- Le shell RMS est un fichier d'environ 470 Ko de script, reparsé à chaque affichage de vue. Acceptable pour un poste local. Pas optimisé.
- Le cache ASI est rafraîchi toutes les 3 minutes côté serveur. Le navigateur recharge le bootstrap toutes les 20 secondes (`livePoll`) si l'onglet est visible.
- Food cost interroge le serveur à l'ouverture de l'écran, pas à chaque carte du tableau de bord.

## Non fait

Index manquants, N+1, pagination des listes NodeDR. Rien n'a été changé au nom de la performance dans cette passe.
