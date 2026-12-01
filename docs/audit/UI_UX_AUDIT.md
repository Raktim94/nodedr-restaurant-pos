# UI / UX — 30 novembre 2026

Design non modifié. Seuls des textes faux et deux plantages ont été touchés.

## Vérifié dans le code, et pour une partie dans le navigateur plus tôt dans la soirée

- Direction : cinq espaces, tableau de bord, Finance, Rapports, onglet chambres ASI.
- Rapports ne remplace plus la vue par une exception.
- Bandeau Direction en mode réel sans mention de file de charges.
- Intégrations et JBS alignés sur les décisions.
- Les boutons PDF / Excel / CSV ont une action : ils ouvrent un aperçu ou un toast. Cette action ne produit pas le document. Ce n'est plus présenté comme un fichier réel.
- Imprimantes : l'écran dit qu'aucun ticket physique n'est envoyé.

## Non revu après la dernière copie

- Période de rapport au 30/11 heure d'Haïti (le navigateur montrait encore 01/12 avant `localDay`).
- Bandeau après le correctif H1 : pas de nouveau clic.
- Largeurs tablette et mobile, défilement, focus clavier : non reparcourus ce soir.
- Console navigateur : non relue après la copie de 22 h.

## À contrôler à la main

Ouvrir `http://localhost:1995/rms/index.html` en navigation privée ou avec rechargement forcé, compte Direction. Liste dans `MANUAL_VALIDATION_CHECKLIST.md`.
