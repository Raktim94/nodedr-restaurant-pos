# Cormier RMS — Décisions

## D-001 — Base NodeDR OrderRestro, pas de réécriture
- Date : 28/11/2026 · Décideur : Ricardo Emmanuel Michel
- Fork de `Raktim94/nodedr-restaurant-pos` ; stack conservée ; licence AGPL-3.0-only respectée.
- Statut : VALIDÉE.

## D-002 — Stratégie de branches
- `master` miroir upstream ; `main` stable Cormier ; `develop` intégration ; `feature/*` par module.
- Statut : VALIDÉE.

## D-003 — Devise comptable : HTG
- Date : 28/11/2026 · Décideur : Ricardo Emmanuel Michel
- Devise principale et comptable : **HTG**.
- Chaque paiement est enregistré dans sa devise d'origine (HTG ou USD) avec le taux de change figé au moment du paiement.
- Conversion vers HTG pour comptabilité, rapports consolidés, dashboard et export QuickBooks.
- Rapports séparés par devise conservés (caisse, rapport X/Z).
- Statut : VALIDÉE.

## D-004 — Fiscalité JBS et crédits : retrait manuel des taxes sous permission
- Date : 28/11/2026 · Décideur : Ricardo Emmanuel Michel
- Pas d'exonération automatique liée au type de client ou au mode de paiement.
- Un utilisateur autorisé peut retirer la TCA et/ou le service charge sur une commande ou une ligne.
- Règles :
  - Permission dédiée (`tax.exempt`), attribuée par rôle, désactivée par défaut.
  - Motif obligatoire (courtoisie JBS, crédit entreprise, repas employé, autre + commentaire).
  - Validation superviseur (PIN) si l'utilisateur n'a pas la permission.
  - Montant de taxe initial conservé et montant retiré enregistré.
  - Audit log : utilisateur, approbateur, date, ancienne/nouvelle valeur, motif.
  - Rapport « Taxes retirées » par motif, utilisateur et période.
- Calcul côté backend uniquement.
- Statut : VALIDÉE. Traitement légal à confirmer avec le comptable ; le système l'outille sans le présumer.

## D-005 — Mémoire projet : CLAUDE.md + docs/cormier/ (Devia non adopté)
- Date : 28/11/2026 · Décideur : Ricardo Emmanuel Michel
- Source de vérité unique : `CLAUDE.md` + `docs/cormier/`.
- Devia non adopté (doublon, projet jeune, conflit possible avec `AGENTS.md`). Inspiration possible de ses checklists OWASP ASVS 5.0 / WCAG 2.2 pour `SECURITY.md`, avec un check CI maison.
- Statut : VALIDÉE.

## D-006 — Production et transformation : file « À transformer », sans réajustement manuel
- Date : 29/11/2026 · Décideur : Ricardo Emmanuel Michel · Référence : `specs/PRODUCTION_TRANSFORMATION.md` (projet).
- Transformation en cuisine principale, cour de réception (poisson, lambi, écrevisses, cabri) et bar (jus).
- Onglet Stocks → **À transformer** : file de travail (pas un second stock). Validation d'un lot : débit du brut, crédit des sorties au coût réel ; l'écart reste visible comme écart de rendement.
- Tolérance de rendement ± 3 points par défaut, réglable par recette ; hors tolérance : motif + validation Floor Manager/Direction ; celui qui saisit ne valide pas.
- Langouste et poisson à l'once : vente au poids réel, pas de transformation.
- Base technique : `ProductionEntry` / `ProductionLine` NodeDR.
- Statut : VALIDÉE (valeurs par défaut à vérifier).

## D-007 — Plateforme, postes et exploitation
- Date : 29/11/2026 · Décideur : Ricardo Emmanuel Michel
- Web responsive uniquement ; tablettes partagées avec changement d'utilisateur par PIN, sessions distinctes et tracées.
- Appareils enregistrés avec numéro de série physique unique ; chaque action liée à l'appareil et à la session.
- Fonctionnement sur réseau local sans Internet ; sauvegarde distante chiffrée (Contabo) en plus de la locale.
- Permissions et validations contrôlées côté backend ; le frontend n'est jamais la source de vérité.
- Statut : VALIDÉE.

## D-008 — Impression centralisée (à implémenter)
- Date : 29/11/2026 · Décideur : Ricardo Emmanuel Michel
- Imprimantes réseau/USB (Epson TM-U220, Bixolon SRP-350 Plus III, ESC/POS) déclarées et routées par centre ; file d'impression persistante côté serveur local avec reprise et secours ; réimpression tracée avec mention DUPLICATA/COPIE.
- Base NodeDR : `KitchenStation.printerName`, service KOT ESC/POS.
- Statut : VALIDÉE — non implémentée.

## D-009 — Autorisations : centre d'approbations
- Date : 29/11/2026
- Opérations sensibles → demande au Floor Manager et/ou à la Direction ; pas d'auto-approbation ; refus motivé ; une approbation = une exécution, 15 min.
- En discussion : PIN du manager présent sur l'appareil du serveur, enregistré comme la même approbation.
- Statut : EN DISCUSSION.

## D-010 — Accès, heure de service, KDS et facture (prototype V15.5/V15.6)
- Date : 29/11/2026 · Décideur : Ricardo Emmanuel Michel
- Personne ne modifie ses propres accès ; l'Admin IT ne modifie ni la Direction ni un autre admin.
- Droits sensibles (pièces d'identité complètes, données financières, prix, exonération de taxes) accordés par un autre profil que la Direction → validation Direction seule ; demandeur et bénéficiaire exclus ; exécution unique.
- Audit avant/après pour fiches et permissions.
- Heure de service saisie HH:mm, enregistrée date + heure ; dépassée de plus de 60 min → lendemain.
- KDS trié par échéance (heure souhaitée, sinon commande + 20 min), retard calculé sur l'échéance.
- Fiche envoyée modifiable par le serveur de la commande, le Floor Manager ou la Direction.
- Après encaissement complet : facture affichée ; originale imprimée une fois, puis copies « COPIE » tracées ; reçu pour paiement partiel.
- Statut : VALIDÉE — à implémenter dans NodeDR.

## D-011 — Zones de service : implémentation
- Date : 29/11/2026 · Proposition Claude, à valider via la PR `feature/customer-pos`.
- Table `service_zones` par branche, configurable par l'admin (`tables.manage`) ; zones par défaut Plage, Terrasse, Restaurant, Bar, Chambre créées à la demande.
- `orders.serviceZoneId` facultatif ; la table reste facultative pour tous les types de commande.
- Changement de zone par `PATCH /orders/:id` (même règle d'édition que la table) : lignes et paiements inchangés ; historique dans l'audit log (`order.zone_changed`, zone d'origine et de destination) plutôt qu'une table dédiée.
- Une zone déjà utilisée est désactivée, jamais supprimée.
- Code Cormier isolé (`modules/service-zones`, `packages/types/src/cormier.ts`) pour faciliter les fusions upstream.
- Statut : PROPOSÉE.

## D-014 — Dépôt rangé pour Cormier
- Date : 29/11/2026 · Proposée par Claude, à valider par Ricardo (PR `chore/cleanup-nodedr`).
- Supprimés (inutiles pour Cormier, restent disponibles dans `master` et chez NodeDR) : installateurs CasaOS, Windows MSIX et Debian, `prompts/`, `llms.txt`, `CITATION.cff`, bouton Sponsor, workflows de publication NodeDR (images Docker, Android, MSIX, .deb, test d'installation) et fusion automatique Dependabot (Ricardo fusionne lui-même).
- Déplacés dans `docs/nodedr/` : README et documents NodeDR de la racine. Restent à la racine les fichiers légaux et ceux qu'ils citent (`LICENSE`, `COPYRIGHT`, `NOTICE`, `MAINTAINERS.md`, `CONTRIBUTING.md`, `TRADEMARK_POLICY.md`).
- Gardés : `updater/` et `install.sh` (référencés par le code et `docker-compose.yml`), `mobile/` (future application Cormier), workflow `ci.yml`.
- Fusion upstream : un fichier supprimé ici que NodeDR modifie donne un conflit « modifié/supprimé » → garder la suppression ; les fichiers déplacés suivent les changements (détection des renommages de Git).
- Statut : PROPOSÉE.

## Décisions en attente
- Intégrations : version ASI PMS + documentation API ; QuickBooks Online ou Desktop.
- PIN sur place en complément du centre d'approbations (D-009).
- Répartition du service charge 5 % et des pourboires.
