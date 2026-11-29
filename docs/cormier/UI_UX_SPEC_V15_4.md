# Cormier RMS — Spécification UI/UX contractuelle V15.4

**Destinataire :** Claude / équipe de développement • **Référence :** Cormier_RMS_V15_4.zip • **Date :** 29 novembre 2026

## 1. Directive impérative

Reproduire **à l'identique** le prototype validé. Ne pas proposer une nouvelle direction artistique, changer de design system, remplacer les icônes, réorganiser les parcours ni simplifier les écrans. Le passage à React/Next.js/NodeDR ou au backend final est une migration technique, pas une refonte UI. Conserver les composants, le DOM utile, les dimensions, les états, les classes, l'ordre de la cascade et les comportements responsive.

Hiérarchie de référence :

1. Le fichier `index.html` du ZIP V15.4 est la source normative de tous les écrans, modèles HTML, icônes SVG, styles et interactions.
2. L'annexe CSS ci-dessous est la copie intégrale du style original dans son ordre d'origine. Les règles tardives V3–V15 prennent le dessus sur les premières. Ne pas interpréter les anciennes règles comme le résultat final.
3. Le présent document décrit les règles d'UX et les vérifications. En cas d'écart, le rendu exact de la V15.4 prime, sauf changement explicitement approuvé par Ricardo.

Référence interactive : https://cormier-rms-v15-2-demo.astralarrow64.chatgpt.site (peut évoluer ; l'archive V15.4 reste la référence figée).

Empreintes SHA-256 des fichiers de référence :

| Fichier | SHA-256 |
|---|---|
| index.html | `3686c6e046b7fe4c91b189eb691c943b2af785b703a400a54892a0de20e7a525` |
| logo.png | `b01e67d6d9b6040fa10e3789adf6829de51463fe9e844553354000f311a794bc` |
| logo-mark.png | `05611df4794e5e727d9c3b7a3e554e57e510dc5d7175d15bffd1c59f21fe4f15` |

## 2. Identité visuelle et tokens

Interface métier d'un resort balnéaire : claire, sobre, rapide, tactile, non décorative. Fond de page très clair légèrement bleuté, cartes blanches, bleu océan pour actions et sélection, sable pour certains avatars/indicateurs, bleu nuit réservé aux accents et toasts. Pas de dégradés marketing, or, illustration hero, glassmorphism ou nouveau logo.

| Token | Clair | Sombre |
|---|---|---|
| bg / panel | #FFFFFF / #FFFFFF | #0B0B0D / #151517 |
| canvas | #F7F9FC | #101114 |
| soft | #F4F5F7 | #1E1E22 |
| line | #E8E9ED | #26262A |
| ink / mut | #18181B / #52525B | #F4F4F5 / #A1A1AA |
| blue / bluek | #0077B6 / #FFFFFF | #48B8E8 / #03045E |
| bsoft | #E3F4FB | #0F2A3A |
| sand / sandink | #F2D9B7 / #5A4320 | #3A3122 / #F2D9B7 |
| ok / warn / err | #16865A / #A86F00 / #C73A3A | #4CCF94 / #F0C14A / #FF7B7B |

Constantes : navy #03045E, sky #00B4D8, foam #CAF0F8. Rayon standard 12 px. Ombre carte `0 1px 2px rgba(15,23,42,.045)`. Police Geist 400/500/600/700 (UI) et Tenor Sans (marque et certains titres), fallbacks Inter/system-ui et Georgia. Charger les polices originales ; pour le LAN hors connexion les héberger localement avec leurs licences. Corps 15px/1.5. Titres de page effectifs `.hd h1` Geist 650, clamp(24px,2.1vw,30px), tracking -0.035em. Ne pas uniformiser les titres qui utilisent Tenor Sans. Chiffres tabulaires pour montants et quantités. Reprendre les SVG existants `IC` et les illustrations `art()`, sans substituer d'emojis ou de bibliothèque visuellement différente.

## 3. Composition globale et navigation

- Connexion d'abord, jamais une page dashboard publique. Écran blanc sur tous thèmes, carte centrale max 450px (conteneur), bord #edf0f3, rayon 24px, ombre discrète, logo-mark original 80×62, marque 19px, titre 29px, horloge 43px et date secondaire. En V15.4 le choix de profils est explicitement fictif ; pour la production conserver l'esthétique et rétablir l'authentification réelle côté serveur sans PIN intégré au HTML. Ne pas inventer des comptes réels.
- Après connexion, ouvrir l'espace adapté au rôle. Shell pleine largeur par défaut, menu gauche en drawer fermé : largeur min(310px, 100vw - 40px), overlay, bouton fermer, groupes repliables, logo, rôle et profil. Épinglage sur desktop dès 901px : sidebar 286px. Pas de sidebar permanente forcée. Les entrées autorisées seules sont visibles ; préserver accès individuels, état actif et raccourcis.
- Barre haute sticky, fond panel, bord inférieur, titre et sous-titre, bouton menu, accueil de l'espace, mode POS plein écran si pertinent, recherche Ctrl K, cloche avec badge rouge, langue, avatar et verrouillage/changement d'utilisateur. Barre d'état basse sur desktop ; navigation inférieure mobile.
- Direction : page « Bienvenue, Direction » et tuiles d'espaces, onglets Direction (espaces/tableau de bord) ; 3 colonnes, max 1200px, puis 2 et 1. Les espaces Chef/Barman sont opérationnels, pas un dashboard financier par défaut.
- Préserver les onglets, panneaux, modales, toasts, labels et composants natifs. Ne pas déplacer les actions importantes dans un menu caché.

## 4. Catalogue des composants

| Composant | Référence / rendu |
|---|---|
| Carte | .card : panel, bord line, rayon 12, padding 18 (13 mobile), ombre faible |
| Bouton primaire | .btn bleu, texte contrasté, rayon 8, hauteur min 42, 14px, graisse 600 |
| Secondaire | .btn.g blanc/panel + bord ; .btn.o contour ; .btn.r rouge ; disabled opacity .45 |
| Champ | input.f / select.f : bord line, rayon 8, min 44, 14px ; focus bleu ; labels .l 14px |
| Onglets | .tabs fond soft, rayon 10, padding 4 ; actif panel, ombre légère, graisse 600 |
| Badge | .chip rayon 6, padding 3×8, 12px ; vert/ambre/rouge/bleu/sable selon état |
| Tableau | .stack : th soft 12px/600, padding 11×12 ; td padding 12, chiffres à droite |
| KPI | .kpi min 116, icône 36×36 fond bsoft, montant 19–27px |
| Modale | .dlg : largeur max 560 (large selon appel), 92vh max, rayon effectif 14, padding 24, scroll interne, footer avec séparation et actions |
| Confirmation rapide | .approval-popup : haut droite, max 430px, bord bleu, rayon 16, padding 18, z100 |
| Toast | .toast bleu nuit, texte blanc, emphase foam, rayon 12, animation courte |
| Recherche globale | #pal / .palbox : overlay, boîte max 620px, catégories/résultats, clavier et focus |
| Avatar | .av cercle sable, 38px ; comptes 32px ; KDS variante bleue 22px |

Les cases à cocher de gestion des accès V15.4 réutilisent les styles de la maquette, deux colonnes modules/permissions, motif obligatoire ; sur petit écran les colonnes s'empilent.

## 5. POS — parcours à préserver au pixel près

Source `V.pos`, `sendOrder`, `ACT`, `scheduleField`, `generalNoteField`, `routeKitchenTickets`, `payHTML` et `splitHTML`.

- Ouverture sans client sélectionné : panneau droit « Nouvelle commande », bouton Nouveau client et Choisir un client existant. Pas de table imposée à Cormier ; la clé est le compte client et éventuellement chambre ASI PMS.
- Familles Restaurant / Bar / Plage, catégories et recherche ; bandeau comptes ouverts, sélection, zone, chambre, serveur assigné, type de service. Conserver navigation et mode liste/image prévus par famille.
- Desktop : grille principale menu + folio droit 380px, 340px à ≤1200px, écart effectif 16px ; mode focus 355px minimum ou 31% pour folio. Cartes produit .prod et catégories .ctile, rayon 11px, illustration SVG ratio 16/10, titre 14px, prix et bouton + 34×34, badge quantité. Produit indisponible atténué/grisé et non sélectionnable.
- Folio .order sticky à 78px avec scroll interne ; en-tête client bleu clair, avatar et identifiants ; zone/chambre/serveur sous forme de pills ; groupes Nouvelle commande puis CMD initiale et ajouts. Quantité +/- 42×42 desktop et 44×44 mobile. Prix affiché en HTG, USD selon règles.
- Panier : actions, Hold, Envoyer ; bas de fiche total clair et valeur due bleue 23px. Hold ni débit, ni envoi cuisine, ni facturation, lancement manuel. Pas de changement de prix historique.
- Bouton **Heure et note** : heure souhaitée seulement (input time, HH:mm, vide = dès que prêt), note générale 300 caractères, affichée sur fiche et tous centres concernés. Heure de commande réelle séparée et enregistrée. Chaque article conserve sa propre note (liste de notes + texte libre 80 caractères) et heure souhaitée. Éditer une fiche déjà envoyée via son menu ; mettre à jour tickets actifs, pas les tickets servis/annulés. Ne pas déclencher Hold automatiquement.
- Menu article : notes cuisine, quantité concernée, raison, transfert vers compte, offrir, Void. Champs alignés, actions séparées avec styles existants. Sur mobile transfert pleine ligne et deux actions côte à côte. Ne jamais exiger un second Void après approbation ; exécution automatique. La perte dépend du motif et de l'état physique, pas seulement de l'annulation : correction facture sans perte, produit jeté confirmé = perte, cas ambigus = revue responsable.
- Paiement : mécanismes multi-devise, plusieurs moyens, paiements partiels, split, crédit/PMS ; ne pas modifier le parcours ou les labels du prototype. Empêcher clôture d'un Hold actif. Les vrais moyens et règles fiscales seront confirmés par Cormier.

## 6. KDS, autorisations et périphériques

- KDS `V.kds` : colonnes par état, 4 desktop large, 2 tablette/desktop étroit, 1 téléphone. Cartes .tk avec bord gauche de 4px cyan, vert prêt, rouge retard. CMD, délai, station, client/zone/chambre, serveur avatar, heure commandée et heure souhaitée, note générale, articles/quantités/notes et boutons état. Garder la distinction station Bar et Cuisine/Grill/Petit-déjeuner. Priorité : affichage des commandes à traiter, pas des statistiques.
- Approbations `supHTML`, `authHTML`, `syncApprovalPopup` : popup responsable habilité, approuver/refuser avec justification ou reporter. Centre d'autorisations persistant, notification et historique ; pas d'auto-approbation. La maquette simule profils et validation, la production impose autorisation serveur et session révoquable.
- Imprimantes `printerCard` : station, modèle, LAN/USB, IP ou file, secours, état, test, file/reprise, réimpression marquée COPIE. Ne pas prétendre à une impression réelle tant que l'intégration n'est pas validée.
- Appareils `deviceCard` : Device ID RMS, nom/série/modèle/emplacement, dernière session, utilisateur, historique, configuration. Ne pas exposer secrets dans l'interface.

## 7. Écrans par domaine (reprendre les modèles originaux)

| Route | Modèle source | Contenu à conserver |
|---|---|---|
| overview | V.overview / directionTabs / overviewDashboard | Accueil Direction, espaces, dashboard |
| workspace | V.workspace | Espace par rôle, modules et accès |
| pos | V.pos | Catalogue, comptes, fiche, paiement |
| orders | V.orders | Commandes ouvertes et factures, recherche et tri |
| customers | V.customers / roomsV | Comptes, crédits, chambres ASI, historique |
| cash | V.cash | Caisse, fonds, journal, demandes d'addition, X/Z |
| kds | V.kds | Tickets par centre et état |
| inventory | V.inventory / stockMain / movV / dedV / toTrV / transV / recvV / countV | Stocks, transferts, transit, déductions, transformations, réceptions, comptage |
| recipes | V.recipes | Fiches techniques, ingrédients, quantités et coûts autorisés |
| production | V.production | Production, lots, pertes, sort physique des Void |
| menu | V.menu | Catalogue, prix, disponibilité, règles de stock et routage |
| procurement / suppliers | V.procurement / V.suppliers | Demandes, bons, réception et fournisseurs |
| foodcost / finance / reports | V.foodcost / V.finance / V.reports | Analyse, rapports, marges, créances, exports |
| team | V.team / ACT.editaccess | Matrice rôle, utilisateur, modules, droits sensibles, historique et rétablissement |
| parametres | V.parametres | Devises, taxes, matériel, audit |
| devices / printers / integrations | V.devices / V.printers / V.integrations | Gestion technique et statut des intégrations |

Reprendre les templates `V.*` et les modales `ACT.*` de l'archive, y compris les sous-écrans non détaillés ici. Les données du prototype sont fictives. Remplacer les données par des réponses API sans altérer la présentation. Ne pas créer de fausses métriques en production.

## 8. Responsive obligatoire

| Largeur | Comportement |
|---|---|
| >1200px | POS deux colonnes 380px folio, KDS 4 colonnes, KPI 4 |
| 901–1200px | POS folio 340px, KDS 2, KPI 2, drawer épinglable |
| 721–900px | POS une colonne avec sélecteur menu/panier/comptes, KDS 2, drawer overlay |
| ≤720px | Top compact, bottom nav 64px et safe area, pas de status bar, grille produits 2, KDS 1, POS en vues distinctes |
| ≤600px | Tables stack en cartes avec libellés data-l, tuiles Direction une colonne |
| ≤480px | Connexion compacte, modales et formulaires adaptés, champs article empilés |

Préserver les media queries de l'annexe, y compris hauteur d'écran ≤740px, print, reduced motion, focus visible, sticky scroll, aria labels, focus clavier du drawer et fermeture Escape. Tester téléphone 390×760, tablette 800×760 (comme responsive-preview.html), desktop 1440×900 et 1920×1080. Ne pas réduire la totalité du bureau par zoom sur téléphone.

## 9. Configuration et intégration — limites

- Les valeurs métier (taxes, service charge, taux, tarifs, moyens de paiement, recettes, unités, stocks, seuils et accès définitifs) seront fournies après vérification avec Cormier. Ne pas figer les données fictives comme décisions finales.
- Respecter les droits métier côté serveur, les sessions et la séparation des tâches. Le sélecteur de profils et les overrides localStorage sont uniquement des outils de démonstration.
- Ne jamais intégrer de mot de passe, PIN réel, token ou clé dans le HTML, le bundle ou ce document. Conserver les assets de marque, pas les secrets.
- Ne pas lier la validation design à la disponibilité d'ASI PMS, QuickBooks, imprimantes ou serveur : afficher honnêtement les états et erreurs. Les intégrations réelles ne sont pas encore validées.

## 10. Validation de conformité avant livraison

- Comparer à l'archive de référence le même écran, thème, rôle, données et viewport ; utiliser captures côte à côte et comparaison visuelle/pixel si disponible. Ne pas comparer des données différentes.
- Aucun changement non approuvé de palette, typographie, logo, icônes, espacements, placements, densité, états, navigation, libellés, responsive ou modales. Vérifier les styles calculés, pas seulement les premiers tokens.
- Parcours : login → Direction → POS → client → panier → heure/note → Hold/Envoyer → KDS → Void selon motif → manager → paiement/rapport ; stock/transfert partiel ; modification d'accès employé et restauration ; appareil et impression simulée.
- Captures desktop, tablette, téléphone des écrans principaux et de leurs états vides, rempli, erreur, autorisation et modal. Vérifier absence d'overflow, boutons tactiles, texte lisible, focus et contraste.
- Les tests V15.4 (39 groupes) sont une base de régression logique, pas une certification visuelle ou production. Ajouter tests visuels à la migration. Présenter à Ricardo toute divergence avant de la valider.

## 11. Instructions finales pour Claude

Utiliser le ZIP V15.4 et ce document ensemble. Extraire le CSS intact dans une feuille dédiée, transposer les templates en composants en préservant DOM/classnames, conserver les deux PNG et les SVG ; isoler l'état et les API du style. Ne pas remplacer le design par un thème shadcn/Tailwind standard. Si TypeScript/React est choisi, réutiliser les classes existantes et adapter uniquement les événements. Exécuter les tests de régression et les comparaisons visuelles. Toute nouvelle vue doit reprendre les composants existants et demander validation si elle impose un changement visuel.

## Annexe A — CSS original complet (normatif)

La cascade suivante est reproduite exactement, y compris les overrides et règles responsive. Copier le contenu entre les balises style dans la feuille CSS si le framework le permet.

```html
<style>
/* VOICE: a shipped POS/RMS app for a beach resort — calm, fast, touch-first.
   IDEA: one connected system, many doors: each staff member unlocks with a PIN and lands in their own workspace.
   PICTURE: the POS: category rail, illustrated menu tiles, open-account strip, live guest folio.
   COLOUR and TYPE: tokens from docs/cormier/DESIGN.md — warm neutral surfaces, ocean blue for action, sand for the active guest, navy only on login and toasts; Geist UI, Tenor Sans brand.
   LAYOUT: sidebar + top bar + status bar on desktop; drawer + bottom tabs on phone. */
:root{color-scheme:light dark;
--bg:light-dark(#FFFFFF,#0B0B0D);--panel:light-dark(#FFFFFF,#151517);--soft:light-dark(#F4F5F7,#1E1E22);
--line:light-dark(#E8E9ED,#26262A);--ink:light-dark(#18181B,#F4F4F5);--mut:light-dark(#52525B,#A1A1AA);
--navy:#03045E;--blue:light-dark(#0077B6,#48B8E8);--bluek:light-dark(#fff,#03045E);--bsoft:light-dark(#E3F4FB,#0F2A3A);--sky:#00B4D8;--foam:#CAF0F8;
--sand:light-dark(#F2D9B7,#3A3122);--sandink:light-dark(#5A4320,#F2D9B7);
--ok:light-dark(#16865A,#4CCF94);--warn:light-dark(#A86F00,#F0C14A);--err:light-dark(#C73A3A,#FF7B7B);--r:12px}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 Geist,Inter,system-ui,sans-serif;overflow-x:clip}
h1,h2,h3{margin:0;line-height:1.15;font-weight:600}
h1{font-family:"Tenor Sans",Georgia,serif;font-weight:400;font-size:30px;line-height:1.1;text-wrap:balance}h2{font-size:21px}h3{font-size:17px}
button,input,select{font:inherit;color:inherit}button{cursor:pointer;border:0;background:none}
:focus-visible{outline:2px solid var(--sky);outline-offset:2px}
svg.i{width:18px;height:18px;flex:none;stroke:currentColor;fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.hide{display:none!important}
/* login */
#login{min-height:100vh;display:flex;justify-content:center;background:var(--bg)}
.lbrand{background:var(--navy);color:#fff;padding:48px;display:flex;flex-direction:column;justify-content:space-between;position:relative;overflow:hidden}
.lbrand b{font-family:"Tenor Sans",serif;font-weight:400;font-size:44px;line-height:1}
.lbrand p{color:var(--foam);max-width:34ch;margin:10px 0 0}
.lbrand svg.sea{position:absolute;left:0;right:0;bottom:0;width:100%;height:46%}
.lbrand .lfoot{position:relative;font-size:13px;color:var(--navy);font-weight:500}
.lpane{padding:40px clamp(20px,5vw,64px);display:flex;flex-direction:column;justify-content:center;gap:18px}
.users{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.utile{display:flex;align-items:center;gap:10px;padding:12px;border-radius:12px;border:1px solid var(--line);background:var(--panel);text-align:left;min-height:64px}
.utile:hover{border-color:var(--sky)}.utile b{display:block;font-size:14px}.utile small{color:var(--mut);font-size:12px}
.av{width:38px;height:38px;border-radius:50%;background:var(--sand);color:var(--sandink);display:grid;place-items:center;font-weight:600;font-size:13px;flex:none}
.pinbox{max-width:340px}
.dots{display:flex;gap:14px;justify-content:center;margin:16px 0}
.dots i{width:16px;height:16px;border-radius:50%;border:2px solid var(--line)}.dots i.on{background:var(--blue);border-color:var(--blue)}
.dots.bad{animation:shake .3s}@keyframes shake{25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}
.pad{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.pad button{height:62px;border-radius:14px;background:var(--panel);border:1px solid var(--line);font-size:22px;font-weight:500}
.pad button:active{background:var(--soft)}
/* shell */
#app{display:grid;grid-template-columns:236px minmax(0,1fr);min-height:100vh}
.side{background:var(--panel);border-right:1px solid var(--line);padding:16px 12px 48px;position:sticky;top:0;height:100vh;overflow-y:auto}
.logo{display:flex;align-items:center;gap:10px;padding:4px 8px 16px;color:var(--navy)}
.logo b{font-family:"Tenor Sans",serif;font-weight:400;font-size:22px;color:light-dark(var(--navy),#fff)}.logo small{display:block;font-size:12px;color:var(--mut)}
.nav a{display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:9px;color:var(--mut);text-decoration:none;font-size:14px;min-height:40px}
.nav a:hover{background:var(--soft);color:var(--ink)}
.nav a.on{background:var(--bsoft);color:light-dark(var(--navy),var(--foam));font-weight:600}
.nav .grp{font-size:12px;font-weight:500;color:var(--mut);padding:14px 10px 4px}
.nav{display:flex;flex-direction:column;gap:5px}
.nav .nav-caption{font-size:11px;letter-spacing:.09em;text-transform:uppercase;font-weight:600;color:var(--mut);padding:12px 10px 5px}
.nav .nav-group{border:0;border-radius:8px}
.nav .nav-trigger,.nav .nav-sub,.nav .nav-switch{width:100%;display:flex;align-items:center;gap:9px;text-align:left;background:transparent;border:0;color:var(--ink);border-radius:8px;padding:10px;min-height:42px;font-size:14px}
.nav .nav-trigger:hover,.nav .nav-sub:hover,.nav .nav-switch:hover{background:var(--soft)}
.nav .nav-trigger.current{background:var(--soft);font-weight:600}
.nav .nav-chevron{margin-left:auto;width:16px;height:16px;transition:transform .15s;flex:none;color:var(--mut)}
.nav .nav-trigger[aria-expanded=true] .nav-chevron{transform:rotate(90deg)}
.nav .nav-children{margin:3px 0 4px 20px;padding-left:8px;border-left:1px solid var(--line)}
.nav .nav-children a,.nav .nav-sub{min-height:36px;font-size:13px;padding:7px 9px;color:var(--mut)}
.nav .nav-sub.on{background:var(--bsoft);color:light-dark(var(--navy),var(--foam));font-weight:600}
.nav .nav-switch{border:1px solid var(--line);margin-top:9px;font-weight:600}
.nav .nav-switch .i{color:var(--blue)}
.nav .nav-switch small{display:block;font-size:11px;font-weight:400;color:var(--mut)}
.nav .nav-trigger:focus-visible,.nav .nav-sub:focus-visible,.nav .nav-switch:focus-visible,.nav a:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
.nav .tag{margin-left:auto;font-size:11px;padding:1px 7px;border-radius:9px;background:var(--soft);color:var(--mut)}
.nav .cnt{margin-left:auto;font-size:11px;padding:1px 7px;border-radius:9px;background:var(--blue);color:var(--bluek)}
.rolecard{margin:14px 4px 0;padding:12px;border-radius:12px;background:var(--soft);font-size:13px;color:var(--mut)}
.rolecard b{color:var(--ink);display:block}
main{display:flex;flex-direction:column;min-height:100vh;padding-bottom:34px}
.top{display:flex;align-items:center;gap:10px;padding:10px 20px;border-bottom:1px solid var(--line);background:var(--panel);position:sticky;top:0;z-index:6}
.top .t{flex:0 1 auto;margin-right:auto}.top .t small{display:block;color:var(--mut);font-size:12px}
.sbtn{display:flex;align-items:center;gap:8px;min-height:40px;padding:0 12px;border-radius:10px;background:var(--soft);color:var(--mut);width:min(380px,32vw);font-size:14px}
.sbtn kbd{margin-left:auto;font:12px Geist,sans-serif;background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:1px 6px}
.ibtn{position:relative;width:40px;height:40px;border-radius:10px;display:grid;place-items:center;color:var(--mut)}.ibtn:hover{background:var(--soft);color:var(--ink)}
.ibtn .badge{position:absolute;top:4px;right:4px;min-width:17px;height:17px;border-radius:9px;background:var(--err);color:#fff;font-size:11px;font-weight:600;display:grid;place-items:center;padding:0 4px}
select.lang{border:1px solid var(--line);background:var(--panel);border-radius:9px;padding:7px 8px;min-height:40px}
.me{display:flex;align-items:center;gap:8px;font-size:13px;padding-left:4px}.me small{color:var(--mut);display:block}
#menuBtn{display:none}
#view{padding:20px 22px 32px;flex:1}
.status{scrollbar-width:none;position:fixed;left:236px;right:0;bottom:0;height:34px;display:flex;align-items:center;gap:18px;padding:0 20px;background:var(--panel);border-top:1px solid var(--line);font-size:12px;color:var(--mut);z-index:5;overflow-x:auto;white-space:nowrap}
.status span{flex:none;display:inline-flex;align-items:center;gap:6px}.status i{flex:none;width:7px;height:7px;border-radius:50%;background:var(--ok)}.status i.w{background:var(--warn)}
.bnav{display:none}
/* common */
.card{background:var(--panel);border:1px solid var(--line);border-radius:var(--r);padding:16px}
.grid{display:grid;gap:14px}.k4{grid-template-columns:repeat(4,minmax(0,1fr))}.k2{grid-template-columns:repeat(2,minmax(0,1fr))}
.kpi{display:flex;gap:12px;align-items:flex-start}
.kpi .ic{width:40px;height:40px;border-radius:12px;background:var(--bsoft);color:var(--blue);display:grid;place-items:center;flex:none}
.kpi small{color:var(--mut);font-size:13px}.kpi b{display:block;font-size:clamp(20px,2.2vw,26px);font-weight:600;margin:1px 0;white-space:nowrap;font-variant-numeric:tabular-nums}.kpi span{font-size:12px;color:var(--mut)}
.up{color:var(--ok)}.dn{color:var(--err)}
.btn{text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 16px;border-radius:10px;background:var(--blue);color:var(--bluek);font-weight:600;white-space:nowrap;transition:background .15s}
.btn.g{background:var(--soft);color:var(--ink)}.btn.o{background:transparent;border:1px solid var(--line);color:var(--ink)}.btn.r{background:var(--err);color:#fff}
.btn.s{min-height:34px;padding:0 11px;font-size:13px;border-radius:8px}.btn.w{width:100%}.btn.xl{min-height:54px;font-size:16px;border-radius:12px}
.btn:disabled{opacity:.45;cursor:not-allowed}
input.f,select.f{width:100%;border:1px solid var(--line);background:var(--panel);border-radius:10px;padding:10px 12px;font-size:16px;min-height:44px}
label.l{display:block;font-size:13px;color:var(--mut);margin:10px 0 4px}
.chip{display:inline-block;font-size:12px;padding:2px 9px;border-radius:99px;background:var(--soft);color:var(--mut);white-space:nowrap}
.chip.ok{background:color-mix(in srgb,var(--ok) 14%,transparent);color:var(--ok)}.chip.wa{background:color-mix(in srgb,var(--warn) 16%,transparent);color:var(--warn)}
.chip.er{background:color-mix(in srgb,var(--err) 14%,transparent);color:var(--err)}.chip.bl{background:var(--bsoft);color:var(--blue)}.chip.sd{background:var(--sand);color:var(--sandink)}
table{width:100%;border-collapse:collapse;font-size:14px}
th{text-align:left;font-weight:500;color:var(--mut);font-size:13px;padding:8px 10px;border-bottom:1px solid var(--line)}
td{padding:10px;border-bottom:1px solid var(--line);vertical-align:middle}
td.n,th.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
tr.click{cursor:pointer}tr.click:hover td{background:var(--soft)}
.hd{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin-bottom:16px;flex-wrap:wrap}.hd p{margin:4px 0 0;color:var(--mut)}
.mock{font-size:12px;color:var(--mut);margin-top:12px}
.bar{height:9px;border-radius:9px;background:var(--soft);overflow:hidden}.bar i{display:block;height:100%;background:var(--blue);border-radius:9px}
.brow{display:grid;grid-template-columns:130px minmax(0,1fr) 110px;gap:10px;align-items:center;padding:6px 0;font-size:14px}.brow .n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px}
.tabs button{padding:8px 14px;border-radius:99px;background:var(--soft);font-size:14px;min-height:38px}.tabs button.on{background:var(--navy);color:#fff}
.src{display:inline-flex;gap:6px;align-items:center;font-size:12px;color:var(--mut);margin-bottom:10px;flex-wrap:wrap}.src code{background:var(--soft);padding:1px 6px;border-radius:6px}
.deny{max-width:460px;margin:60px auto;text-align:center}.deny .ic{width:64px;height:64px;border-radius:20px;background:var(--soft);display:grid;place-items:center;margin:0 auto 14px;color:var(--mut)}
.deny .ic svg{width:28px;height:28px}
/* POS */
.pos{display:grid;grid-template-columns:minmax(0,1fr) 380px;gap:14px;align-items:start}
.rail{display:flex;flex-direction:column;gap:8px;position:sticky;top:78px}
.rail button{display:flex;flex-direction:column;align-items:center;gap:4px;padding:10px 4px;border-radius:12px;background:var(--panel);border:1px solid var(--line);font-size:12px;color:var(--mut);min-height:70px;line-height:1.2;text-align:center}
.rail button svg{width:22px;height:22px}
.rail button.on{background:var(--bsoft);border-color:transparent;color:light-dark(var(--navy),var(--foam));font-weight:600}
.accs{display:flex;gap:8px;overflow-x:auto;scrollbar-width:thin;padding-bottom:6px;margin-bottom:10px;scroll-snap-type:x mandatory}
.accs input{flex:0 0 190px}
.acc{flex:0 0 auto;scroll-snap-align:start;display:flex;align-items:center;gap:8px;padding:7px 12px 7px 7px;border-radius:99px;border:1px solid var(--line);background:var(--panel);text-align:left;min-height:46px;max-width:250px}
.acc .av{width:32px;height:32px;font-size:12px}.acc b{display:block;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.acc small{display:block;font-size:12px;color:var(--mut);white-space:nowrap}
.acc.on{background:var(--bsoft);border-color:transparent}.acc.on b,.acc.on small{color:light-dark(var(--navy),var(--foam))}.acc.on .av{background:var(--panel)}
.acc.new{color:var(--blue);font-weight:600;padding:7px 14px}
.psearch{display:flex;align-items:center;gap:8px;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:0 12px;margin-bottom:12px}
.psearch input{border:0;background:none;min-height:44px;flex:1;font-size:16px;outline:0}
.prods{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}
.prod{position:relative;display:flex;flex-direction:column;border-radius:14px;border:1px solid var(--line);background:var(--panel);text-align:left;overflow:hidden;transition:border-color .15s,transform .1s}
.prod:hover{border-color:var(--sky)}.prod:active{transform:scale(.98)}
.prod .art{aspect-ratio:4/3;display:grid;place-items:center;background:var(--soft)}
.prod .art svg{width:86%;height:86%}
.prod .tx{padding:9px 11px 11px;display:flex;flex-direction:column;gap:2px}
.prod b{font-weight:600;font-size:14px;line-height:1.25}.prod em{font-style:normal;font-size:12px;color:var(--mut)}
.prod .pr{display:flex;justify-content:space-between;align-items:center;margin-top:4px;font-size:14px;font-weight:600;white-space:nowrap}
.prod .plus{width:28px;height:28px;border-radius:8px;background:var(--blue);color:var(--bluek);display:grid;place-items:center;font-size:18px;font-weight:600}
.prod .q{position:absolute;top:8px;right:8px;min-width:26px;height:26px;border-radius:13px;background:var(--blue);color:var(--bluek);font-weight:700;font-size:13px;display:grid;place-items:center;padding:0 6px}
.prod.in{border-color:var(--blue);box-shadow:inset 0 -3px 0 var(--blue)}
.prod.off{opacity:.5;cursor:not-allowed}.prod.off .art{filter:grayscale(1)}
.order{position:sticky;top:78px;display:flex;flex-direction:column;background:var(--panel);border:1px solid var(--line);border-radius:16px;max-height:calc(100vh - 120px);overflow:hidden}
.order .body{overflow:auto;padding:0 16px;flex:1}
.client{background:var(--panel);color:var(--ink);padding:12px 14px;border-bottom:1px solid var(--line)}
.client .r{display:flex;justify-content:space-between;gap:8px;align-items:flex-start}
.client b{font-family:"Tenor Sans",serif;font-weight:400;font-size:21px;line-height:1.1;display:block}
.client small{font-size:12px;opacity:.9}
.client .sels{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
.client select{background:rgba(255,255,255,.6);border:0;border-radius:8px;padding:6px 8px;min-height:36px;color:#3a2a10;font-size:14px}
.sec{display:flex;justify-content:space-between;align-items:center;font-size:13px;color:var(--mut);margin:14px 0 4px;gap:6px}
.line{display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px dashed var(--line);font-size:14px}
.line .nm{flex:1}.line .pr{white-space:nowrap;font-variant-numeric:tabular-nums}
.stp{display:flex;align-items:center;gap:6px}.stp button{width:30px;height:30px;border-radius:50%;background:var(--soft);font-weight:700}.stp button.p{background:var(--blue);color:var(--bluek)}
.foot{border-top:1px solid var(--line);padding:12px 16px;background:var(--panel)}
.tot div{display:flex;justify-content:space-between;padding:2px 0;font-size:14px;font-variant-numeric:tabular-nums}
.tot .big{font-size:19px;font-weight:700;padding-top:6px}
.empty{color:var(--mut);text-align:center;padding:22px 8px;font-size:14px}
.mseg{display:none}
.kmsg{display:flex;gap:8px;align-items:center;justify-content:space-between;background:var(--bsoft);border-radius:8px;padding:8px 10px;margin-bottom:8px}.kmsg b{display:block;font-size:13px}.kmsg small{color:var(--mut);font-size:12px}.kmsg.urg{background:color-mix(in srgb,var(--err) 12%,var(--panel));animation:kpulse 1.2s ease-in-out 3}.kmsg.urg b{color:var(--err)}.kmsg.ack{opacity:.65}@keyframes kpulse{50%{box-shadow:0 0 0 3px color-mix(in srgb,var(--err) 35%,transparent)}}
.rbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.seg{display:inline-flex;background:var(--soft);border-radius:10px;padding:3px;gap:2px}.seg button{height:36px;padding:0 12px;border-radius:8px;font-weight:600;font-size:13px;color:var(--mut)}.seg button.on{background:var(--panel);color:var(--ink);box-shadow:0 1px 2px rgb(0 0 0/.08)}
.drange{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:10px;padding:0 10px;height:42px;background:var(--panel);font-size:14px}.drange svg{width:16px;height:16px;color:var(--mut)}.drange input{border:0;background:transparent;font:inherit;color:var(--ink);font-variant-numeric:tabular-nums;padding:0;min-width:0}.drange input[type=time]{width:74px}.drange span{color:var(--mut)}.drange.on,.fsel.on{border-color:var(--blue);background:var(--bsoft)}
.fsel{height:42px;border:1px solid var(--line);border-radius:10px;padding:0 10px;background:var(--panel);color:var(--ink);font:inherit;font-size:14px;max-width:220px}
.rfocus{margin-top:14px}.rfh{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px}.rfh small{color:var(--blue);font-weight:600;font-size:12px;text-transform:uppercase;letter-spacing:.04em}.rfh h2{margin:2px 0}.rfh p{color:var(--mut);margin:0;font-size:13px}.rx2{display:flex;gap:6px;align-items:flex-start}
.kmini{background:var(--soft);border-radius:10px;padding:12px}.kmini small{color:var(--mut);font-size:12px}.kmini b{display:block;font-size:22px;font-variant-numeric:tabular-nums}.kmini span{color:var(--mut);font-size:12px}.kmini.warn b{color:var(--err)}
.grid.k3{grid-template-columns:repeat(3,minmax(0,1fr))}@media(max-width:1000px){.grid.k3{grid-template-columns:1fr}}
.rfis{margin-top:14px;border-top:1px solid var(--line);padding-top:10px}.rfis summary{cursor:pointer;font-weight:600;padding:4px 0}
.rrel{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:12px;border-top:1px solid var(--line);padding-top:12px}.rrel>span{color:var(--mut);font-size:13px;margin-right:4px}.rrel .chip{cursor:pointer;border:0}
.brow.rb{grid-template-columns:minmax(0,130px) minmax(0,1fr) 96px;padding:5px 0;font-size:13px}.brow.rb small{color:var(--mut);font-size:11px}
.ph{margin:20px 0 6px;display:flex;flex-direction:column;gap:2px}.ph small{color:var(--mut);font-weight:400;font-size:12px}td.bad{color:var(--err);font-weight:600}
.isearch{flex:1 1 300px;min-width:240px;height:42px}
th.sortable{cursor:pointer;user-select:none;white-space:nowrap}th.sortable:hover{color:var(--ink)}.sar{font-size:10px;margin-left:4px;color:var(--mut);opacity:.5}th[aria-sort=ascending] .sar,th[aria-sort=descending] .sar{opacity:1;color:var(--blue)}
.itab mark{background:color-mix(in srgb,var(--warn) 25%,transparent);color:inherit;border-radius:3px;padding:0 1px}.chev{color:var(--mut);font-size:20px}
.mixh{background:var(--soft);border-radius:10px;padding:10px 12px;font-size:14px;font-variant-numeric:tabular-nums}
.ftab .mrow td{background:var(--soft);font-size:13px}
.rvoid{text-decoration:line-through;text-decoration-color:#c73a3a}
.rdoc{max-height:65vh;overflow:auto}.rdf{border-bottom:1px solid var(--line);padding:10px 0}.rdh{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}.rdh span{flex:1;color:var(--mut);font-size:13px}
.rdl{display:flex;justify-content:space-between;gap:10px;font-size:14px;padding:2px 0 2px 12px;font-variant-numeric:tabular-nums}.rdl.rv span{text-decoration:line-through;text-decoration-color:var(--err);color:var(--mut)}
.row3c{display:grid;grid-template-columns:auto auto minmax(0,1fr);gap:8px;margin-top:10px}.row3c .btn:last-child{min-height:52px;font-size:16px}
.tk.hold{opacity:.75;border-left-color:var(--warn);background:repeating-linear-gradient(-45deg,transparent 0 10px,color-mix(in srgb,var(--warn) 6%,transparent) 10px 20px),var(--panel)}
.nt.nl{display:block;font-size:12px;line-height:1.3;margin-top:2px}
.line.void{background:color-mix(in srgb,var(--err) 5%,transparent)}.line.void .vn,.line.void s,.line.void>span:first-child{text-decoration:line-through;text-decoration-color:var(--err);text-decoration-thickness:2px;color:var(--mut)}.line.void s{text-decoration-color:var(--err)}
.lrow.radd{border-top:1px solid var(--line);margin-top:8px}.lrow.iadd{box-shadow:inset 3px 0 0 var(--sky)}
.rsep{justify-content:center!important;font-size:12px;margin:4px 0}.rsep span{border-top:1px dashed #999;border-bottom:1px dashed #999;padding:0 6px}
.pill .pl{font-size:11px;color:var(--mut);margin:0 2px 0 4px}
button.lrow{width:100%;text-align:left;border-radius:8px;cursor:pointer;padding-inline:6px;margin-inline:-6px;width:calc(100% + 12px)}button.lrow:hover{background:var(--soft)}button.lrow:active{background:var(--bsoft)}
.lrow.rhead{border:0;padding-top:10px;padding-bottom:2px;margin-top:4px}
.lnk{display:flex;flex-direction:column;align-items:flex-start;text-align:left;gap:2px;padding:2px 0}.lnk .notebtn{padding:0;min-height:0}
.ng{margin-top:10px}.ng small{font-size:12px;color:var(--mut);font-weight:500}
.lsec{border:1px solid var(--line);border-radius:12px;padding:14px;margin-top:12px}.lsec h3{font-size:15px}
.rlogo{width:96px;height:auto;filter:grayscale(1) contrast(1.3);margin-bottom:6px}
.rowact{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.splits{display:grid;gap:8px}.sp{display:flex;align-items:center;gap:12px;padding:12px 14px;border:1px solid var(--line);border-radius:12px}.sp>div{flex:1}.sp small{display:block;color:var(--mut);font-size:12px}.sp .am{text-align:right;font-weight:700;font-variant-numeric:tabular-nums}.sp .am small{font-weight:400}.sp.paid{background:var(--soft)}
tfoot td{border-top:2px solid var(--line);border-bottom:0}
.famseg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:12px}
.famseg button{display:flex;justify-content:center;align-items:center;gap:8px;min-height:48px;border-radius:12px;border:1px solid var(--line);font-weight:600;font-size:15px;background:var(--panel)}
.famseg button small{font-weight:400;font-size:12px;color:var(--mut)}.famseg button.on{background:var(--ink);color:var(--bg);border-color:var(--ink)}.famseg button.on small{color:inherit;opacity:.7}
.ctiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.ctile{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:10px 10px 12px;border-radius:14px;border:1px solid var(--line);background:var(--panel);text-align:left;min-height:150px;transition:border-color .15s,transform .1s}
.ctile:hover{border-color:var(--sky)}.ctile:active{transform:scale(.97)}
.ctile .cart{width:100%;aspect-ratio:16/10;border-radius:10px;background:light-dark(#F6F7F9,#1E1E22);display:grid;place-items:center;margin-bottom:8px}.ctile .cart svg{width:70%;height:90%}
.ctile b{font-size:15px;line-height:1.2}.ctile small{color:var(--mut);font-size:12px}
.cbar{display:flex;gap:8px;align-items:center;margin-bottom:12px}
.cback{flex:none;width:44px;height:44px;border-radius:12px;border:1px solid var(--line);display:grid;place-items:center;color:var(--ink)}.cback:hover{border-color:var(--sky)}
.cscroll{display:flex;gap:6px;overflow-x:auto;scroll-snap-type:x proximity;scrollbar-width:none;padding:2px}.cscroll::-webkit-scrollbar{display:none}
.cscroll button{flex:none;scroll-snap-align:start;padding:0 14px;min-height:44px;border-radius:12px;border:1px solid var(--line);font-size:14px;white-space:nowrap;background:var(--panel)}
.cscroll button.on{background:var(--blue);color:var(--bluek);border-color:var(--blue);font-weight:600}
.prods.compact{grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:8px}.prods.compact .art{display:none}.prods.compact .prod{min-height:92px}.prods.compact .tx{padding:10px 12px;height:100%;justify-content:space-between}.prods.compact .prod .q{top:6px;right:6px}
.anim{animation:slidein .22s ease}@keyframes slidein{from{opacity:0;transform:translateX(16px)}}
@media(prefers-reduced-motion:reduce){.anim{animation:none}}
.lhead{display:flex;align-items:center;gap:16px;padding-bottom:18px;border-bottom:1px solid var(--line)}.llogo{height:84px;width:auto}.lid b{display:block;font-size:17px}.lid small{color:var(--mut);font-size:13px}
.lpane{width:100%;max-width:940px}
.rail{gap:4px!important}.rail .fams{display:flex;flex-direction:column;gap:4px;padding-bottom:8px;margin-bottom:6px;border-bottom:1px solid var(--line)}
.rail button{flex-direction:row!important;justify-content:space-between;align-items:center!important;min-height:40px!important;padding:8px 10px!important;text-align:left!important;font-size:13px!important;border-radius:10px!important}
.rail button small{font-size:11px;color:var(--mut);font-weight:400}.rail .fams button{font-size:14px!important;font-weight:600}
.rail .fams button.on{background:var(--ink);color:var(--bg)}.rail{max-height:calc(100vh - 120px);overflow-y:auto}
.tog{width:44px;height:26px;border-radius:13px;background:var(--line);position:relative;transition:background .15s}.tog i{position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:left .15s;box-shadow:0 1px 2px rgba(0,0,0,.2)}.tog.on{background:var(--ok)}.tog.on i{left:21px}
.iss{margin:6px 0 0;padding-left:18px;font-size:13px;color:var(--mut)}.iss li{margin:4px 0}
.mtab td{vertical-align:top}
.cname{display:flex;align-items:center;gap:10px}.cname .av{width:36px;height:36px;font-size:13px}.cname b{font-size:16px;font-weight:600;display:block}.cname small{color:var(--mut);font-size:12px}
.pills{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}
.client label.pill{flex-direction:row;font-size:13px;font-weight:400}.client .cname b{font-family:inherit;font-size:16px;line-height:1.25}
.pill{display:inline-flex;align-items:center;gap:2px;background:var(--soft);border-radius:99px;padding:0 4px 0 10px;height:32px;max-width:100%}.pill svg{width:14px;height:14px;color:var(--mut);flex:none}
.client .pill select{border:0;background:transparent;font-size:13px;min-height:30px;padding:0 2px;max-width:150px;color:var(--ink);border-radius:99px}
.otypes{display:flex;gap:6px;overflow-x:auto;margin:-2px 0 12px;scrollbar-width:none}.otypes button{flex:none;padding:6px 12px;border-radius:99px;border:1px solid var(--line);font-size:13px;color:var(--mut);min-height:34px}.otypes button.on{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.tgrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
.repf{display:grid;grid-template-columns:repeat(4,minmax(0,1fr)) minmax(0,2fr);gap:10px}.repf label{display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--mut)}.repf .w2{grid-column:span 2}
.prod .art{background:light-dark(#F6F7F9,#1E1E22)}
.spaces{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.space{display:flex;flex-direction:column;align-items:flex-start;gap:4px;min-height:170px;padding:20px;border-radius:16px;background:var(--panel);border:1px solid var(--line);text-align:left;transition:border-color .15s,transform .1s}
.space:hover{border-color:var(--sky)}.space:active{transform:scale(.985)}
.space .sic{width:44px;height:44px;border-radius:12px;background:var(--bsoft);color:var(--blue);display:grid;place-items:center;margin-bottom:auto}.space .sic svg{width:24px;height:24px}
.space b{font-size:21px;margin-top:14px}.space small{color:var(--mut);font-size:13px;line-height:1.4}.space em{font-style:normal;font-size:12px;color:var(--blue);font-weight:600;margin-top:6px}
.space[data-v=service]{background:var(--blue);color:var(--bluek);border-color:transparent}.space[data-v=service] small,.space[data-v=service] em{color:inherit;opacity:.9}.space[data-v=service] .sic{background:rgba(255,255,255,.18);color:inherit}
.utils{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.utils button{display:flex;align-items:center;gap:10px;padding:12px 14px;border-radius:12px;border:1px solid var(--line);background:transparent;text-align:left;min-height:60px}.utils button:hover{border-color:var(--sky)}
.utils svg{width:20px;height:20px;color:var(--mut);flex:none}.utils b{display:block;font-size:14px}.utils small{display:block;font-size:12px;color:var(--mut)}
.pipe{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}.pipe div{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px;position:relative}.pipe b{display:block;font-size:24px;font-weight:600}.pipe span{font-size:13px;color:var(--mut)}
.rgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.rrow{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 0;border-bottom:1px dashed var(--line);font-size:14px}
.rx{display:flex;gap:4px}.rx button{font-size:12px;padding:3px 8px;border-radius:6px;background:var(--soft);color:var(--mut);min-height:28px}.rx button:hover{color:var(--ink)}
.igrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.icard p{margin:6px 0;color:var(--mut);font-size:14px}.icard small{font-size:12px;color:var(--mut)}
input.rin{width:80px;min-height:36px;padding:4px 8px;font-size:15px;text-align:right}
.home{display:flex;flex-direction:column;gap:18px;width:100%;max-width:880px}
.hhead{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap}
.clock{text-align:right;font-size:34px;font-weight:600;font-variant-numeric:tabular-nums;line-height:1.1}.clock small{font-size:13px;font-weight:400;color:var(--mut)}
.tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.tile{display:flex;flex-direction:column;align-items:flex-start;gap:3px;min-height:122px;padding:16px;border-radius:14px;background:var(--panel);border:1px solid var(--line);text-align:left;transition:border-color .15s,transform .1s}
.tile:hover{border-color:var(--sky)}.tile:active{transform:scale(.98)}.tile svg{width:26px;height:26px;margin-bottom:auto;color:var(--blue)}.tile b{font-size:17px;line-height:1.2}.tile small{color:var(--mut);font-size:13px;line-height:1.3}
.tile.big{grid-column:span 2;background:var(--blue);color:var(--bluek);border-color:transparent}.tile.big svg,.tile.big small{color:inherit;opacity:.92}
.tile[data-v=off]{background:transparent}.tile[data-v=off] svg{color:var(--mut)}
.pinm{max-width:320px;margin:0 auto}.pinm .pad button{height:58px}
details.mock summary{cursor:pointer}
.accb{display:flex;align-items:center;gap:8px;background:var(--bsoft);color:light-dark(var(--navy),var(--foam));border-radius:10px;padding:10px 14px;margin-bottom:14px;font-size:14px}
.alist button:disabled{opacity:.6;cursor:default}
.ctool{display:flex;gap:8px;margin-bottom:12px;align-items:center;flex-wrap:wrap}.ctool .psearch{flex:1 1 220px;margin:0}
.cname{text-align:left;color:inherit;padding:0;flex:1}.cname small{display:block}
.client label{display:flex;flex-direction:column;font-size:11px;gap:2px;font-weight:500}
.pmsw{display:block;margin-top:8px;font-size:12px}
.notebtn{font-size:12px;color:var(--blue);padding:2px 0;min-height:26px;text-align:left}.notebtn.has{color:var(--warn);font-weight:600}
.nt{color:var(--warn)}
.plist{max-height:55vh;overflow:auto;display:flex;flex-direction:column;gap:2px}.plist .g{font-size:12px;color:var(--mut);margin:10px 2px 2px}
.pi{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;text-align:left;min-height:54px}.pi:hover{background:var(--soft)}.pi.on{background:var(--bsoft)}
.pi b{display:block;font-size:14px}.pi small{display:block;font-size:12px;color:var(--mut)}.pi .am{margin-left:auto;font-weight:600;white-space:nowrap;font-size:14px}.pi .am.lk{color:var(--blue)}.pi .av{font-size:12px}
.kb{width:30px;height:30px;flex:none;border-radius:8px;color:var(--mut);font-weight:700;display:grid;place-items:center}.kb:hover{background:var(--soft);color:var(--ink)}
.line.void .nm,.line.void>span:first-child{color:var(--mut)}.line s{color:var(--mut)}
.row3b{display:grid;grid-template-columns:1fr 1fr 1.4fr;gap:8px;margin-top:10px}
.dlg.wide{width:min(900px,100%)}
.payg{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:18px}.psum{background:var(--soft);border-radius:12px;padding:14px}.psum .line{border-color:var(--line)}
.mtiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(122px,1fr));gap:8px}
.mtiles button{border:1px solid var(--line);border-radius:10px;padding:10px;min-height:54px;text-align:left;font-weight:600;font-size:14px;background:var(--panel)}
.mtiles button small{display:block;font-weight:400;font-size:11px;color:var(--mut)}.mtiles button.on{border-color:var(--blue);background:var(--bsoft);color:light-dark(var(--navy),var(--foam))}
.quick{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.tipin{width:90px;border:1px solid var(--line);border-radius:8px;padding:4px 8px;background:var(--panel);text-align:right;font-size:15px}
.alist{display:grid;gap:8px}.alist button{display:flex;flex-direction:column;align-items:flex-start;padding:12px 14px;border:1px solid var(--line);border-radius:12px;text-align:left;font-weight:600;min-height:54px;background:var(--panel)}.alist button small{font-weight:400;color:var(--mut);font-size:12px}.alist button:hover{border-color:var(--sky)}
label.ck{display:flex;align-items:center;gap:10px;color:var(--ink);font-size:15px}label.ck input{width:20px;height:20px}
.receipt{font:13px/1.55 ui-monospace,Menlo,Consolas,monospace;background:#fff;color:#111;padding:18px;border:1px dashed #bbb;max-width:330px;margin:0 auto;text-align:center}.receipt div{display:flex;justify-content:space-between;gap:10px;text-align:left}.receipt .b{font-weight:700}.receipt hr{border:0;border-top:1px dashed #999}
/* KDS */
.kds{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;align-items:start}
.col h3{display:flex;justify-content:space-between;margin-bottom:8px;font-size:16px}
.tk{background:var(--panel);border:1px solid var(--line);border-left:4px solid var(--sky);border-radius:10px;padding:12px;margin-bottom:10px;font-size:14px}
.tk.late{border-left-color:var(--err)}.tk.Ready{border-left-color:var(--ok)}
.tk .h{display:flex;justify-content:space-between;gap:6px;font-weight:600}.tk .m{font-size:12px;color:var(--mut);margin:3px 0 6px}.ksrv{display:inline-flex;align-items:center;gap:6px;background:var(--soft);border-radius:999px;padding:3px 10px 3px 3px;font-size:13px;margin-bottom:8px}.ksrv span:not(.kav){color:var(--mut)}.kav{width:22px;height:22px;border-radius:50%;background:var(--blue);color:var(--bluek);font-size:10px;font-weight:600;display:grid;place-items:center}
.tk ul{margin:0 0 10px;padding-left:18px}.tk .acts{display:flex;gap:6px;flex-wrap:wrap}
/* overlays */
#modal,#pal{position:fixed;inset:0;background:rgba(3,4,40,.45);display:none;align-items:center;justify-content:center;padding:16px;z-index:20}
#modal.on,#pal.on{display:flex}#pal{align-items:flex-start;padding-top:12vh}
.dlg{background:var(--panel);border-radius:16px;width:min(560px,100%);max-height:92vh;overflow:auto;padding:20px;box-shadow:0 20px 48px rgba(3,4,40,.28)}
.dlg .ft{display:flex;gap:8px;justify-content:flex-end;margin-top:16px;flex-wrap:wrap}
.row2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.row3{display:grid;grid-template-columns:2fr 1fr 1.3fr auto;gap:8px;align-items:end}
.palbox{background:var(--panel);border-radius:16px;width:min(620px,100%);box-shadow:0 20px 48px rgba(3,4,40,.28);overflow:hidden}
.palbox input{width:100%;border:0;border-bottom:1px solid var(--line);padding:16px 18px;font-size:17px;background:none;outline:0}
.palres{max-height:52vh;overflow:auto;padding:6px}
.palres .g{font-size:12px;color:var(--mut);padding:8px 10px 2px}
.palres button{display:flex;width:100%;align-items:center;gap:10px;padding:10px;border-radius:10px;text-align:left;font-size:14px}
.palres button:hover,.palres button.hl{background:var(--soft)}.palres button span{margin-left:auto;color:var(--mut);font-size:12px}
.notif{position:fixed;top:60px;right:16px;width:min(360px,calc(100vw - 32px));background:var(--panel);border:1px solid var(--line);border-radius:14px;box-shadow:0 8px 24px rgba(3,4,94,.16);z-index:15;padding:8px}
.notif .it{padding:10px;border-radius:10px;font-size:14px;display:flex;gap:10px}.notif .it.u{background:var(--bsoft)}.notif .it small{color:var(--mut);display:block;font-size:12px}
#toasts{position:fixed;right:16px;bottom:46px;display:flex;flex-direction:column;gap:8px;z-index:30;max-width:min(380px,calc(100vw - 32px))}
.toast{background:var(--navy);color:#fff;padding:12px 14px;border-radius:12px;font-size:14px;box-shadow:0 8px 24px rgba(3,4,94,.16);animation:in .25s ease}.toast b{color:var(--foam)}
@keyframes in{from{transform:translateY(10px);opacity:0}}
@media(prefers-reduced-motion:reduce){.toast,.dots.bad{animation:none}}
.ph ul{columns:2;column-gap:28px;padding-left:18px;margin:10px 0}.ph li{margin:3px 0;break-inside:avoid}
.scroll{overflow-x:auto}
.mx td,.mx th{text-align:center;padding:8px 6px}.mx td:first-child,.mx th:first-child{text-align:left}
.yes{color:var(--ok);font-weight:700}.no{color:var(--line)}
@media(max-width:1200px){.pos{grid-template-columns:minmax(0,1fr) 340px}.kds{grid-template-columns:repeat(2,minmax(0,1fr))}.k4{grid-template-columns:repeat(2,minmax(0,1fr))}.sbtn{width:auto}.sbtn .lbl{display:none}}
@media(max-width:900px){.tgrid{grid-template-columns:1fr}.repf{grid-template-columns:repeat(2,minmax(0,1fr))}.rgrid,.igrid{grid-template-columns:1fr}.pipe{grid-template-columns:repeat(2,minmax(0,1fr))}.tiles{grid-template-columns:repeat(2,minmax(0,1fr))}#app{grid-template-columns:1fr}.side{position:fixed;left:0;top:0;bottom:0;width:270px;z-index:25;transform:translateX(-100%);transition:transform .2s;box-shadow:0 20px 48px rgba(3,4,40,.28)}.side.open{transform:none}#menuBtn{display:grid}.status{left:0}.k2{grid-template-columns:1fr}#login{grid-template-columns:1fr}.lbrand{min-height:220px;padding:28px}.lbrand b{font-size:34px}}
@media(max-width:720px){
.ctiles{grid-template-columns:repeat(2,minmax(0,1fr))}.ctile{min-height:130px}.famseg button{min-height:44px;font-size:14px}
.rail{flex-direction:row!important;max-height:none}.rail .fams{flex-direction:row;border:0;padding:0;margin:0}.rail button{flex:0 0 auto}.llogo{height:60px}
.spaces{grid-template-columns:1fr}.space{min-height:130px}.utils{grid-template-columns:1fr}
.payg{grid-template-columns:1fr}
.ctool .btn.g{display:none}
main{padding-bottom:70px}.top .t small{display:none}.top h2{font-size:18px}.status{display:none}#view{padding:12px}.top{padding:8px 10px}.me div,.lang{display:none}.sbtn{width:40px;padding:0;justify-content:center}.sbtn kbd{display:none}
.bnav{display:flex;position:fixed;left:0;right:0;bottom:0;height:64px;background:var(--panel);border-top:1px solid var(--line);z-index:8;padding-bottom:env(safe-area-inset-bottom)}
.bnav a,.bnav button{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:11px;color:var(--mut);text-decoration:none}.bnav .on{color:var(--blue);font-weight:600}
.pos{grid-template-columns:1fr}.rail{position:static;flex-direction:row;overflow-x:auto}.rail button{flex:0 0 auto;min-width:84px;min-height:58px}
.mseg{display:flex;gap:4px;background:var(--soft);padding:4px;border-radius:12px;margin-bottom:10px;position:sticky;top:57px;z-index:4}
.mseg button{flex:1;min-height:40px;border-radius:9px;font-size:14px;color:var(--mut)}.mseg button.on{background:var(--panel);color:var(--ink);font-weight:600}
.pos[data-mp=acc] .rail,.pos[data-mp=acc] .psearch,.pos[data-mp=acc] .prods,.pos[data-mp=acc] .order{display:none}
.pos[data-mp=acc] .accs{flex-direction:column;overflow:visible}.pos[data-mp=acc] .acc{max-width:none;border-radius:12px}.pos[data-mp=acc] .accs input{flex:auto}
.pos[data-mp=menu] .accs,.pos[data-mp=menu] .order{display:none}
.pos[data-mp=cart] .rail,.pos[data-mp=cart] .center{display:none}.order{position:static;max-height:none}
.prods{grid-template-columns:repeat(2,minmax(0,1fr))}.kds{grid-template-columns:1fr}.ph ul{columns:1}.row3{grid-template-columns:1fr 1fr}.brow{grid-template-columns:90px minmax(0,1fr) 90px}}
@media(max-width:600px){table{font-size:13px}.stack thead{display:none}.stack tr{display:grid;padding-block:10px;border-bottom:1px solid var(--line)}.stack td{display:flow-root;border:0;padding:3px 0;padding-inline-start:8em;text-align:start}.stack td::before{content:attr(data-l);float:inline-start;width:7.5em;margin-inline-start:-8em;white-space:normal;color:var(--mut)}.stack td:empty{display:none}h1{font-size:25px}}
/* RMS V3 — shadcn-inspired component system, native HTML */
:root{--r:12px;--canvas:light-dark(#f7f9fc,#101114);--shadow:0 1px 2px rgba(15,23,42,.045)}
#app>main{background:var(--canvas)}
#view{padding-top:24px}
.hd h1{font-family:Geist,Inter,system-ui,sans-serif;font-weight:650;letter-spacing:-.035em;font-size:clamp(24px,2.1vw,30px)}
.hd p{font-size:14px;line-height:1.5}
.card{box-shadow:var(--shadow);padding:18px;border-radius:var(--r)}
.card h3{font-size:16px;letter-spacing:-.015em;font-weight:650}
.kpi{position:relative;gap:12px;min-height:116px;align-items:flex-start}
.kpi .ic{width:36px;height:36px;border-radius:9px}
.kpi small{font-size:13px;font-weight:500}.kpi b{letter-spacing:-.035em;font-size:clamp(19px,2vw,27px);white-space:normal}
.kpi span{font-size:12px}.kmini{border:1px solid var(--line);background:var(--panel);box-shadow:var(--shadow)}
.kmini b{font-size:24px;letter-spacing:-.03em}
.btn{border-radius:8px;min-height:42px;font-size:14px;box-shadow:0 1px 2px #00000009}
.btn:hover:not(:disabled){filter:brightness(.96)}.btn.g{border:1px solid var(--line);background:var(--panel)}
.btn.s{min-height:36px}.tabs{gap:4px;padding:4px;background:var(--soft);border-radius:10px;width:fit-content;max-width:100%}
.tabs button{border-radius:7px;background:transparent;color:var(--mut);min-height:34px;padding:6px 12px}
.tabs button.on{background:var(--panel);color:var(--ink);box-shadow:0 1px 3px #00000016;font-weight:600}
.chip{font-weight:550;border-radius:6px;padding:3px 8px;font-size:12px}
input.f,select.f{border-radius:8px;font-size:14px;min-height:44px;box-shadow:var(--shadow)}
input.f:focus,select.f:focus,.psearch:focus-within{outline:2px solid color-mix(in srgb,var(--blue) 38%,transparent);outline-offset:1px;border-color:var(--blue)}
label.l{font-weight:550;font-size:14px;color:var(--ink);margin-top:14px}
.dlg{border:1px solid var(--line);border-radius:14px;padding:24px;box-shadow:0 18px 70px #02061733}
.dlg h2{font-size:21px;letter-spacing:-.025em}.dlg .ft{border-top:1px solid var(--line);padding-top:16px;margin-top:22px}
.dlg textarea{border-radius:8px;border:1px solid var(--line);background:var(--panel);padding:12px;font:inherit;color:inherit}
table{font-size:14px}th{background:var(--soft);font-weight:600;font-size:12px;padding:11px 12px}td{padding:12px}
tbody tr:hover td{background:color-mix(in srgb,var(--soft) 48%,transparent)}
tbody tr:last-child td{border-bottom:0}
.table-tools{display:flex;align-items:center;gap:9px;flex-wrap:wrap;margin-bottom:13px}
.table-tools input{flex:1 1 180px;width:auto}.table-tools select{flex:0 1 145px;width:auto}
.table-meta{font-size:12px;color:var(--mut);margin:8px 0 0}
.quickdesk{display:grid;grid-template-columns:repeat(auto-fit,minmax(148px,1fr));gap:10px;margin:0 0 18px}
.quickdesk button{display:flex;align-items:center;gap:10px;background:var(--panel);padding:13px;border:1px solid var(--line);border-radius:10px;min-height:62px;text-align:left;font-size:13px;font-weight:600;box-shadow:var(--shadow)}
.quickdesk button:hover{border-color:var(--blue);background:var(--bsoft)}.quickdesk svg{color:var(--blue)}
.quickdesk small{display:block;color:var(--mut);font-weight:400;font-size:12px}
.demo-label{display:inline-flex;align-items:center;border:1px solid var(--line);background:var(--panel);border-radius:6px;padding:3px 7px;color:var(--mut);font-size:11px;white-space:nowrap}
.pos .center{min-width:0}.pos{gap:16px}
.pos .ctool{padding:10px;background:var(--panel);border:1px solid var(--line);border-radius:10px}
.pos .ctool .psearch{min-width:170px}.pos .ctool .btn{min-height:46px}
.pos .otypes button{min-height:44px;border-radius:8px;background:var(--panel)}
.pos .otypes button.on{background:var(--blue);color:var(--bluek)}
.pos .famseg button{min-height:52px;border-radius:9px}.pos .famseg button.on{background:var(--blue);color:var(--bluek);border-color:var(--blue)}
.pos .ctile,.pos .prod{border-radius:11px;box-shadow:var(--shadow)}
.pos .ctile{min-height:146px}.pos .prod{padding:0}.pos .prod .art{aspect-ratio:16/10}
.pos .prod .tx{flex:1;width:100%;padding:11px}.pos .prod b{font-size:14px;line-height:1.3}
.pos .prod .pr{margin-top:auto;padding-top:7px}.pos .prod .plus{width:34px;height:34px}
.pos .prod.in{box-shadow:inset 0 -3px 0 var(--blue)}
.pos .order{border-radius:12px;box-shadow:0 3px 16px #0f172a0a}
.pos .client{background:var(--bsoft)}.pos .client .pill{background:var(--panel)}
.pos .order .sec{font-size:13px;font-weight:600}.pos .order .line{padding:10px 0}
.pos .order .stp button{width:42px;height:42px;border-radius:8px;font-size:20px}
.pos .order .foot{background:var(--panel);box-shadow:0 -4px 12px #00000006}
.pos .order .tot .big{font-size:23px;letter-spacing:-.03em;color:var(--blue);border-top:1px solid var(--line);margin-top:6px;padding-top:9px}
.pos .foot .btn{min-height:48px;white-space:normal;padding:5px 8px}
#focusBtn{display:none}#app.pos-route #focusBtn{display:grid}
@media(min-width:901px){#app.pos-focus{grid-template-columns:minmax(0,1fr)}#app.pos-focus .side{display:none}#app.pos-focus .status{left:0}#app.pos-focus .pos{grid-template-columns:minmax(0,1fr) minmax(355px,31%)}} 
@media(max-width:900px){#focusBtn{display:none!important}.stock-layout{grid-template-columns:1fr!important}}
@media(max-width:720px){#view{padding:12px}.card{padding:13px}.pos .ctool{padding:8px}.quickdesk{grid-template-columns:1fr 1fr}.pos .order .stp button{width:44px;height:44px}.demo-label{display:none}}
@media print{.table-tools,.quickdesk,#focusBtn,.demo-label{display:none!important}}
/* RMS V4 — left-side sheet / drawer */
#app{grid-template-columns:minmax(0,1fr)}
#app .status{left:0}
#app .side,#app.pos-focus .side{display:flex;flex-direction:column;position:fixed;inset:0 auto 0 0;width:min(310px,calc(100vw - 40px));height:100dvh;z-index:26;padding:16px 14px 24px;transform:translateX(-103%);visibility:hidden;transition:transform .25s cubic-bezier(.22,.61,.36,1),visibility .25s;box-shadow:12px 0 40px #0f172a26;background:var(--panel)}
#app .side.open{transform:translateX(0);visibility:visible}
#app .side .logo{padding-right:0;margin-bottom:6px;border-bottom:1px solid var(--line);padding-bottom:14px}
#app .side .logo>div{flex:1}
#app .side .logo b{font-size:20px}
#app .side .nav{flex:0 0 auto}
#app .side .rolecard{margin-top:auto}
#drawerClose{flex:none;border:1px solid var(--line);width:34px;height:34px;border-radius:8px}
#drawerScrim{position:fixed;inset:0;z-index:25;background:rgba(15,23,42,.38);opacity:0;visibility:hidden;pointer-events:none;transition:opacity .25s,visibility .25s}
#app.drawer-open #drawerScrim{opacity:1;visibility:visible;pointer-events:auto}
#menuBtn{display:grid;flex:none;border:1px solid var(--line);background:var(--panel);width:40px;height:40px}
body.rms-drawer-open{overflow:hidden}
@media(prefers-reduced-motion:reduce){#app .side,#drawerScrim{transition:none}}
@media print{#menuBtn,#drawerScrim,#app .side{display:none!important}}
/* RMS V5 — PIN first, role-specific workspace */
#login{background:var(--canvas);align-items:center}
#login .lpane{max-width:480px;padding:20px}
.signin{width:100%;padding:28px;border:1px solid var(--line);border-radius:18px;background:var(--panel);box-shadow:0 12px 35px #0f172a0c;text-align:center}
.signin .signin-brand{display:flex;align-items:center;justify-content:center;gap:10px;margin-bottom:24px}
.signin .signin-brand img{width:90px;height:auto}.signin .signin-brand b{display:block;font-size:20px;letter-spacing:-.025em}
.signin .signin-brand small{font-size:12px;color:var(--mut)}
.signin h1{font-family:Geist,Inter,system-ui,sans-serif;font-weight:650;font-size:25px;letter-spacing:-.035em}
.signin p{font-size:14px;color:var(--mut);margin:7px 0}
.signin .pad{gap:8px;max-width:290px;margin:0 auto}
.signin .pad button{height:62px;border-radius:10px;font-size:23px}
.signin .pad button[data-v="c"]{font-size:19px}
.signin .pad button[data-v="clear"]{font-size:13px}
.signin .dots{margin:25px 0 17px}
.signin .pin-message{min-height:24px;font-size:13px;color:var(--err)}
.signin .signin-foot{margin-top:18px;padding-top:13px;border-top:1px solid var(--line);display:flex;justify-content:center;gap:12px;align-items:center}
.signin .signin-foot button{font-size:13px;color:var(--blue);font-weight:600}
.signin .signin-note{text-align:center;font-size:12px;color:var(--mut);margin-top:16px}
#app.single-view #menuBtn,#app.single-view #bnav{display:none}
#app.station-view .sbtn,#app.station-view #focusBtn{display:none}
@media(max-width:720px){#app.single-view main{padding-bottom:15px}.signin{padding:22px}.signin .pad button{height:58px}}
/* RMS V6 — direction workspace launcher */
.direction-home{max-width:1200px;margin:0 auto}
.direction-home .spaces{grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
.direction-home .space{min-height:188px;padding:20px;box-shadow:var(--shadow)}
.direction-home .space b{font-size:20px;letter-spacing:-.025em}
.direction-home .space small{font-size:14px}
.direction-home .space em{font-size:13px}
.direction-tabs{margin-bottom:20px}
#dirHomeBtn{display:none}#app.direction-away #dirHomeBtn{display:grid}
@media(max-width:1000px){.direction-home .spaces{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:600px){.direction-home .spaces{grid-template-columns:1fr}.direction-home .space{min-height:140px}}
/* RMS V7 — white full-screen, minimal PIN login */
#login{min-height:100dvh;background:#fff;color:#182231;align-items:center;color-scheme:light}
#login .lpane{width:100%;max-width:450px;padding:24px}
#login .signin{padding:32px 28px 26px;border:1px solid #edf0f3;border-radius:24px;background:#fff;box-shadow:0 16px 60px rgba(15,23,42,.055);color:#182231}
#login .signin-brand{flex-direction:column;gap:10px;margin:0 0 24px}
#login .signin-brand img{width:80px;height:62px;object-fit:contain}
#login .signin-brand div{text-align:center}
#login .signin-brand b{font-size:19px;letter-spacing:-.03em}
#login .signin-brand small{font-size:12px;color:#667085}
#login .signin h1{font-size:29px;font-weight:650;letter-spacing:-.045em}
#login .signin p{font-size:14px;color:#667085;margin:8px 0 0}
#login .signin .signin-clock{font-size:43px;line-height:1.05;font-weight:600;font-variant-numeric:tabular-nums;letter-spacing:-.055em;margin:26px 0 5px;color:#182231}
#login .signin .signin-date{font-size:12px;color:#667085;text-transform:capitalize}
#login .signin .dots{margin:24px 0 3px;gap:13px}
#login .signin .dots i{width:13px;height:13px;border:1.5px solid #cbd5e1;background:#fff}
#login .signin .dots i.on{background:#0077b6;border-color:#0077b6}
#login .signin .pin-message{height:24px;margin:2px 0}
#login .signin .pad{max-width:296px;gap:8px}
#login .signin .pad button{height:58px;border-radius:13px;background:#fff;color:#182231;border:1px solid #e1e7ef;font-size:23px;font-weight:500;box-shadow:0 1px 2px #0f172a06;transition:background .12s,border-color .12s,transform .12s}
#login .signin .pad button:hover{background:#f4f9fc;border-color:#a8cce2}
#login .signin .pad button:active{transform:scale(.96);background:#e4f4fb}
#login .signin .pad button[data-v="c"]{font-size:19px}
#login .signin .pad button[data-v="clear"]{font-size:12px;color:#64748b}
#login .signin .signin-foot{border-top:0;margin-top:18px;padding-top:0}
#login .signin .signin-foot button{width:min(296px,100%);height:45px;border:1px solid #d9e4ed;background:#f7fafd;color:#0077b6;border-radius:12px;font-size:14px;font-weight:600}
#login .signin .signin-foot button:hover{background:#eaf5fb}
#login .signin .signin-note{margin-top:17px;color:#84909e;font-size:11px}
@media(max-width:480px){#login .lpane{padding:15px}#login .signin{padding:24px 18px;box-shadow:none;border:0}#login .signin .pad button{height:54px}}
@media(max-height:740px){#login .signin{padding:20px 22px}#login .signin-brand{margin-bottom:14px}#login .signin .signin-clock{margin-top:14px;font-size:36px}#login .signin .dots{margin-top:16px}#login .signin .pad button{height:49px}}
/* V10 — drawer épinglable sur ordinateur */
#drawerPin{flex:none;border:1px solid var(--line);width:34px;height:34px;border-radius:8px;display:none}
#drawerPin[aria-pressed=true]{color:var(--blue);background:var(--bsoft)}
@media(min-width:901px){
 #drawerPin{display:grid}
 #app.drawer-pinned{grid-template-columns:286px minmax(0,1fr)}
 #app.drawer-pinned .side{position:sticky;inset:0 auto auto 0;top:0;width:286px;height:100dvh;transform:none;visibility:visible;box-shadow:none;transition:none;z-index:7}
 #app.drawer-pinned .status{left:286px}
 #app.drawer-pinned #drawerScrim{visibility:hidden;opacity:0;pointer-events:none;transition:none}
 #app.drawer-pinned .side .logo b{font-size:16px;white-space:nowrap}
 #app.drawer-pinned .side .logo img{width:30px}
 #app.drawer-pinned .side .logo{gap:6px}
 #app.drawer-pinned .sbtn{width:auto}
 #app.drawer-pinned .sbtn .lbl{display:none}
}
.notif{max-height:calc(100dvh - 84px);overflow:auto;width:min(440px,calc(100vw - 24px));right:12px}
.approval-popup{position:fixed;z-index:100;right:16px;top:76px;width:min(430px,calc(100vw - 32px));max-height:calc(100dvh - 96px);overflow:auto;background:var(--panel);border:1px solid var(--blue);border-radius:16px;padding:18px;box-shadow:0 18px 48px #17253c40}
.approval-popup .popup-kicker{color:var(--blue);font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase}
.approval-popup h2{font-size:20px;margin:8px 0}
.approval-popup p{overflow-wrap:anywhere;margin:8px 0;font-size:14px}
.approval-popup .popup-meta{color:var(--mut);font-size:13px}
.approval-popup .popup-actions{display:flex;gap:8px;margin-top:14px;flex-wrap:wrap}
.approval-popup .popup-actions .btn{min-height:44px;flex:1}
.approval-popup .popup-dismiss{display:flex;justify-content:flex-end;margin-top:10px}
.note-preset{min-width:0;margin:10px 0}
.note-preset label.l{margin:0 0 6px}
.note-preset select.f,.line-edit-fields .f{box-sizing:border-box;width:100%;min-width:0;min-height:48px;height:48px}
.dlg textarea.note-text{display:block;width:100%;box-sizing:border-box;min-height:94px;resize:vertical;font-size:14px}
.note-counter{display:block;text-align:right;font-size:12px;color:var(--mut);margin-top:5px}
.schedule-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;background:var(--soft);border-radius:8px;font-size:13px;margin:8px 0}
.schedule-tag{display:block;color:var(--blue);font-size:12px;font-weight:600;margin:4px 0}
.line-edit-fields>div{min-width:0;display:flex;flex-direction:column;justify-content:flex-end}
.line-edit-fields label.l{margin:10px 0 6px;min-height:2.65em;display:flex;align-items:flex-end}
.dlg .line-edit-actions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:stretch;gap:8px}
.dlg .line-edit-actions .btn{width:100%;min-height:46px;height:100%;padding:8px 10px;white-space:normal}
@media(max-width:480px){.line-edit-fields{grid-template-columns:1fr;gap:0}.line-edit-fields label.l{min-height:0;display:block}.dlg .line-edit-actions{grid-template-columns:repeat(2,minmax(0,1fr))}.dlg .line-edit-actions [data-k=xfer]{grid-column:1/-1}}
@media(max-width:720px){.approval-popup{right:12px;top:64px;width:calc(100vw - 24px);max-height:calc(100dvh - 80px)}}
.auth-heading{font-size:12px;text-transform:uppercase;letter-spacing:.08em;color:var(--mut);padding:8px;margin:0}
.auth-card{padding:12px;border:1px solid var(--line);border-radius:12px;margin:4px 0 8px;background:var(--panel)}
.auth-line{display:flex;align-items:flex-start;justify-content:space-between;gap:6px;flex-wrap:wrap}
.auth-card small,.auth-hint{color:var(--mut);font-size:12px}
.auth-card p{font-size:13px;margin:6px 0;overflow-wrap:anywhere}
.auth-buttons{display:flex;gap:8px;margin-top:12px}.auth-buttons button{flex:1;min-height:42px}
.device-id{font-family:ui-monospace,monospace;font-size:11px;overflow-wrap:anywhere;color:var(--mut)}
@media(max-width:720px){.ctool .btn.g{display:inline-flex}.ctool{flex-wrap:wrap}.notif{top:56px}.auth-buttons button{min-height:46px}}
@media(min-width:721px) and (max-width:900px){
.pos{grid-template-columns:1fr}.mseg{display:flex;gap:5px;background:var(--soft);padding:4px;border-radius:12px;margin-bottom:10px}.mseg button{flex:1;min-height:44px;border-radius:9px;color:var(--mut)}.mseg button.on{background:var(--panel);color:var(--ink);font-weight:600}
.pos[data-mp=menu] .order,.pos[data-mp=menu] .accs,.pos[data-mp=cart] .rail,.pos[data-mp=cart] .center,.pos[data-mp=acc] .rail,.pos[data-mp=acc] .psearch,.pos[data-mp=acc] .prods,.pos[data-mp=acc] .order{display:none}
.order{position:static;max-height:none}.pos .ctool{flex-wrap:wrap}.kds{grid-template-columns:repeat(2,minmax(0,1fr))}
}
</style>
```

## Annexe B — Structure du shell originale (normative)

Ce squelette doit rester reconnaissable dans la migration. Les vues sont rendues par les templates sources du ZIP.

```html
<body>
<section id="login">
  <div class="lpane" id="lpane"></div>
</section>

<div id="app" class="hide">
  <button id="drawerScrim" type="button" aria-label="Fermer le menu" tabindex="-1" data-a="navdrawerclose"></button>
  <aside class="side" id="side" role="dialog" aria-modal="true" aria-label="Navigation Cormier RMS" aria-hidden="true" inert>
    <div class="logo"><img src="logo-mark.png" alt="Cormier Plage" width="44" height="34" style="object-fit:contain"><div><b>Cormier RMS</b><small>Cormier Plage Resort</small></div><button id="drawerPin" class="ibtn" type="button" data-a="navpin" aria-label="Épingler le menu latéral" title="Épingler le menu latéral" aria-pressed="false"><svg class="i" viewBox="0 0 24 24"><path d="m16 3 5 5-4 1-3 4v4l-3 1-5-5 1-3h4l4-3 1-4zM8 16l-5 5"/></svg></button><button id="drawerClose" class="ibtn" type="button" data-a="navdrawerclose" aria-label="Fermer la navigation"><svg class="i" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>
    <nav class="nav" id="nav"></nav>
    <div class="rolecard" id="rolecard"></div>
  </aside>
  <main>
    <header class="top">
      <button class="ibtn" id="menuBtn" data-a="navdrawer" aria-label="Ouvrir la navigation" aria-expanded="false" aria-controls="side"><svg class="i" viewBox="0 0 24 24"><path d="M4 4h16v16H4zM9 4v16"/></svg></button>
      <button class="ibtn" id="dirHomeBtn" data-a="dirhome" title="Accueil de votre espace" aria-label="Accueil de votre espace"><svg class="i" viewBox="0 0 24 24"><path d="m3 10 9-7 9 7v10h-6v-6H9v6H3z"/></svg></button>
      <div class="t"><h2 id="ttl">Point de vente</h2><small id="sub">Cormier Plage Resort</small></div>
      <span class="demo-label">DÉMO · V15.2</span>
      <button class="ibtn" id="focusBtn" data-a="posfocus" title="Mode écran POS" aria-label="Mode écran POS" aria-pressed="false"><svg class="i" viewBox="0 0 24 24"><path d="M8 3H3v5M16 3h5v5M21 16v5h-5M3 16v5h5"/></svg></button>
      <button class="sbtn" data-a="pal" aria-label="Rechercher"><svg class="i" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><span class="lbl">Client, chambre, commande, produit…</span><kbd>Ctrl K</kbd></button>
      <button class="ibtn" data-a="bell" aria-label="Notifications"><svg class="i" viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0"/></svg><span class="badge hide" id="badge"></span></button>
      <select class="lang" id="lang" aria-label="Langue"><option value="fr">Français</option><option value="en">English</option><option value="ht">Kreyòl</option></select>
      <div class="me"><span class="av" id="meAv">RM</span><div><b id="meName"></b><small id="meRole"></small></div></div>
      <button class="ibtn" data-a="lock" aria-label="Verrouiller et changer d'utilisateur" title="Verrouiller · retour à l'accueil du poste"><svg class="i" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></button>
    </header>
    <section id="view"></section>
  </main>
  <div class="status" id="status"></div>
  <nav class="bnav" id="bnav"></nav>
</div>
<div id="notif" class="notif hide"></div>
<section id="approvalPopup" class="approval-popup hide" role="dialog" aria-modal="false" aria-label="Demande d'autorisation" aria-live="polite"></section>
<div id="pal" role="dialog" aria-modal="true" aria-label="Recherche"><div class="palbox"><input id="palq" placeholder="Rechercher un client, une chambre, une commande, un produit, un écran" autocomplete="off"><div class="palres" id="palres"></div></div></div>
<div id="modal" role="dialog" aria-modal="true"><div class="dlg" id="dlg"></div></div>
<div id="toasts"></div>
```

