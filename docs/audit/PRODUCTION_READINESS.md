# Préparation production — 30 novembre 2026

**NOT READY FOR PRODUCTION.**

Prêt pour une vérification manuelle de l'essai local : `http://localhost:1995/rms/index.html`.

Conteneurs au moment du contrôle : `cormier-rms-web` (port 1995), `cormier-rms-backend` (santé ok), `cormier-rms-postgres` (connexions acceptées).

## Bloque une ouverture au public ou à la comptabilité

- Exports de rapports non comptables.
- Écriture ASI absente.
- QuickBooks absent.
- Imprimantes non reliées au matériel.
- Sauvegarde non exécutée.
- E2E non relancés après les correctifs du shell.
- Secret SQL de lecture à changer.
- Données de seed encore dans la base d'essai.
- Le shell servi par le conteneur web vient d'un `docker cp`. Recréer le conteneur sans reconstruire l'image perd cette copie. Le fichier du dépôt, lui, contient les correctifs (`4faee9f`).

## Peut être vérifié maintenant

Lecture des chambres, tableau de bord du jour, encaissement hors compte chambre, caisse, food cost, annulation avec motif, hold puis lancement.
