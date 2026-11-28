# Cormier RMS — Sécurité et protection des données

Complète `SECURITY.md` et `SECURITY-AUDIT-REPORT.md` de NodeDR. Référentiels : OWASP ASVS 5.0, WCAG 2.2 (accessibilité) — check CI maison prévu (D-005).

## Données personnelles
- Collecte minimale : pièce d'identité uniquement si nécessaire (crédit, chambre).
- Numéro de pièce : 4 derniers caractères affichés ; numéro complet chiffré, accès par permission « données personnelles ».
- Aucune donnée réelle de client en développement ou staging.
- Consentement enregistré pour WhatsApp et marketing.

## Accès
- Rôles Cormier (Direction, Admin IT, Caissier, Serveur, Chef cuisine, Barman, Responsable store, Responsable achats, Comptable, Floor Manager), moindre privilège.
- 2FA obligatoire pour Direction, Admin IT, Comptable.
- PIN superviseur pour annulations, remises hors seuil, retrait de taxes, écarts de caisse.
- Limitation des tentatives de connexion ; sessions expirantes.

## Infrastructure
- PostgreSQL jamais exposé sur Internet ; VLAN dédié POS/KDS.
- Accès distant par VPN/HTTPS uniquement.
- Secrets hors Git (`.env`, Docker secrets) ; `INTEGRATION_SECRET_KEY` distinct de `JWT_SECRET` en production.
- Sauvegardes chiffrées, clé conservée hors du serveur.
- Mises à jour de dépendances suivies (Dependabot / `pnpm audit`).

## Audit
- Journal en écriture seule pour les rôles applicatifs.
- Jamais : mots de passe, secrets, numéros complets de pièce ou de carte.
