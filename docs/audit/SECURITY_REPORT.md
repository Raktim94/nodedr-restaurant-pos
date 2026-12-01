# Sécurité — 30 novembre 2026

Ce n'est pas un pentest OWASP complet. Aucun scan de dépendances (`pnpm audit`) n'a été lancé dans cette passe.

## Contrôles vus

- `.gitignore` ignore `.env`, `.env.local`, `.env.*.local`. Aucun secret n'a été ajouté aux commits `816c3a5` et `4faee9f`.
- Les mots de passe `Password123!` des tests e2e sont des identifiants de bac à sable.
- Mots de passe applicatifs : hachage NodeDR existant (bcrypt dans le module utilisateurs). Non retesté ce soir.
- Sessions : cookie `/auth/me`, déconnexion `POST /auth/logout`. Expiration et révocation n'ont pas été rejouées.
- ASI : compte SQL en lecture, pas d'écriture dans le service. Adresse, téléphone, PIN et date de naissance non sélectionnés. Noms non journalisés par le service.
- Pièce d'identité : chiffrement au repos (`5bf91ab`), tests `id-doc` dans les 18 unitaires de ce soir.
- Autorisations sensibles (void, remise au-delà de 20 %, écart de caisse, crédit au-delà du plafond) : refus serveur documentés dans le code (`APPROVAL_REQUIRED`, `CASH_VARIANCE_APPROVAL`, `CREDIT_LIMIT`). Non rejoués en e2e ce soir.
- XSS : les libellés revus passent par `esc()`.
- SQL ASI : texte fixe, pas de saisie caissier concaténée.
- 2FA : prévu au cahier, pas vérifié comme actif sur ce poste.

## À révoquer

Le mot de passe du compte SQL de lecture a été collé dans un chat de mise au point. Le considérer comme exposé à cette session de travail. Le remplacer sur SQL Server avant tout usage autre que l'essai en cours. Ne pas le remettre dans Git ni dans un rapport.

## Non vérifié ce soir

CSRF, IDOR, CORS, limite de débit, SSRF, téléchargement de fichiers, `pnpm audit`, élévation de privilège par essai réel.
