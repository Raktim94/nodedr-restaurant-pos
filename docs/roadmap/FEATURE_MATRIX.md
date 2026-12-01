# Matrice ORO / propositions → Cormier RMS

Statuts : existant vérifié (test ou parcours déjà vu), existant non testé, partiel, simulé, absent, bloqué, non pertinent.
« Vérifié » ici signifie : le chemin existe et un test ou un parcours de cette semaine l'a touché. Le reste du dépôt NodeDR n'a pas été rejoué en e2e pendant la phase 0.

Effort : S (un écran ou un libellé), M (un parcours), L (module). Priorité Cormier : maintenant / ensuite / plus tard / non.

## Explorers

| Fonction | Source | Statut | Preuve | Écart | Avis | Priorité | Effort |
|---|---|---|---|---|---|---|---|
| Menu page designer | ORO | Absent | Shell : catégories fixes dans `index.html` | Pas d'éditeur de pages | Reporter. Le catalogue et les catégories suffisent. | plus tard | L |
| Menu items | ORO | Partiel | Menu du shell + API menu NodeDR ; indisponible `avail` | Le shell et NodeDR ne sont pas le même écran | Conserver le catalogue Cormier. Ne pas ouvrir l'admin NodeDR au personnel. | maintenant | — |
| Pizza & Sub | ORO | Absent | Pas de builder | Produits composés non demandés par le cahier | Rejeter tant que la carte ne l'exige pas. Les notes de cuisson couvrent le cas simple. | non | L |
| Service items | ORO | Partiel | D-023 règle `none` (prestation sans stock), `stockRule` | Bouton présent, parcours peu revu | Conserver. Une prestation ne doit pas créer d'alerte stock. | ensuite | S |
| Shifts | ORO | Partiel | D-017 session de caisse ; modèle Prisma `Shift` NodeDR | Quart de travail ≠ session de caisse | Conserver la caisse. Ne pas fusionner avec la paie. | maintenant | — |
| Attributes | ORO | Partiel | Modificateurs NodeDR dans `orders.service.ts` ; le shell utilise des notes | Les suppléments ne sont pas des articles de stock dans le shell | Améliorer plus tard si un supplément doit avoir un prix et un stock. Les notes restent le geste du jour. | ensuite | M |
| Multipliers | ORO | Partiel | Quantité au POS | Pas d'unité vendue différente (oz déjà sur certains articles) | Conserver la quantité. Ne pas ajouter un moteur d'unités sans carte réelle. | plus tard | M |
| Void reason | ORO | Partiel | `REASONS` en dur ; D-022 côté `cormier-void.service.ts` | Motifs non éditables par la direction | Conserver la liste validée. La rendre configurable est utile, pas urgent. | ensuite | M |
| Payout reason | ORO | Partiel | Sortie de caisse : motif obligatoire, `cash/move` | Motifs libres, pas une liste | Conserver. Une liste fermée peut attendre. | maintenant | — |
| Cooking instructions | ORO | Partiel | Note produit avant envoi (`inote`) | Retirée du dialogue de void, à votre demande | Conserver la note **avant** l'envoi. Ne pas la remettre sur le void. | maintenant | — |
| Course | ORO | Absent | Heure souhaitée de service seulement | Pas d'ordre entrée / plat / dessert | Reporter. L'heure de service couvre le resort pour l'instant. | plus tard | M |
| Coupons & discounts | ORO | Partiel | Remise fiche, plafond 20 %, `discounts.unlimited` (D-015). Coupons NodeDR dans `orders.service.ts` | Pas de coupon code sur le shell | Conserver les remises Cormier. Ne pas brancher les coupons NodeDR sans règle (qui paie, cumul, taxe). | ensuite | M |
| Default prices | ORO | Partiel | Prix catalogue, changement journalisé dans le shell | Le shell peut changer le prix en local démo | Conserver le prix serveur. Tout changement de prix réel doit rester `menu.price` + audit. | maintenant | — |
| Price lists | ORO | Absent | Un prix, un taux USD | Pas de grille datée (happy hour, groupe) | Reporter. Une seule carte tant que la direction n'a pas deux tarifs. | plus tard | L |
| Gift card browser | ORO | Non pertinent | Modèle `GiftCard` NodeDR | Pas au cahier Cormier prioritaire | Rejeter pour la phase resort. | non | — |
| Store session history | ORO | Partiel | Sessions de caisse, rapport Z | Historique multi-jours peu exposé | Améliorer avec les fiches clôturées. | ensuite | M |
| Closed tickets | ORO | Partiel | `CLOSED`, écran Factures | En mode réel, dépend du bootstrap | Conserver. Vérifier qu'une fiche de la veille reste cherchable. | maintenant | S |
| Cash drawer reports | ORO | Partiel | Rapport X/Z, D-017 | Écart = comptage saisi, pas un fichier comptable certifié | Conserver. | maintenant | — |
| Image gallery | ORO | Non pertinent | Images déjà sur les tuiles | Pas de bibliothèque | Rejeter. | non | — |
| Attendance history | ORO | Partiel | `Attendance` NodeDR ; pointage du shell (`CLOCK`) local | Pas relié à la paie | Reporter jusqu'à un besoin RH. | plus tard | M |
| Work hour calculation | ORO | Absent côté Cormier | Heures fictives dans le rendement personnel (`perfV` le dit) | Ne pas payer avec ces heures | Rejeter pour la paie. Le texte du shell doit rester « fictif ». | non | — |
| Customer Explorer | ORO | Partiel | Clients, crédit, relevé, recherche | Recherche = liste chargée, pas un explorateur serveur paginé | Conserver et fiabiliser les soldes avant d'ajouter des écrans. | maintenant | M |

## Rapports ORO

| Rapport | Statut | Preuve | Avis |
|---|---|---|---|
| Sales, itemwise, category, employee | Partiel | `reportSheet` : ventes, product mix, catégorie, serveur | Conserver. Les chiffres viennent des fiches chargées, pas d'une pièce DGI. |
| Hourly | Partiel | Barres par heure dans `repFocus` | Déjà là en résumé. Le rapport nommé « par heure » n'est pas une ligne du catalogue. Utile, petit ajout. |
| Shiftwise | Partiel | Filtre session | Conserver. |
| Sales balance / key statistics / end of day | Partiel | Résumé de période + caisse | Le DSR unique n'existe pas. À assembler **après** que les totaux fiche = paiements sur une base de test. |
| Payment detailed, payment received, card/custom | Partiel | Paiements par mode, ventilation HTG/USD, `PAYLOG` | Conserver. USD et HTG restent séparés ; la colonne HTG est la contre-valeur au taux figé (D-003). |
| Sales exception | Absent | Voids et remises existent à part | Utile ensuite : une seule liste des gestes sensibles (void, remise > 20 %, exonération, remboursement). |
| Sales tax, tax exempt | Partiel | Colonnes service et TCA ; exonération D-004 | Conserver. Le rapport d'exonérations (qui, motif, justificatif) manque encore. |
| Delivery summary | Non pertinent | Take-away seulement | Rejeter tant qu'il n'y a pas de livraison. |
| Open ticket summary | Partiel | Fiches ouvertes, âge `opened` | Conserver. |
| Customer payment / account | Partiel | Relevé, crédits | Conserver. |
| Void item | Partiel | Rapport Annulations | Conserver. |
| Void payment | Absent | Pas d'annulation d'un paiement sans remboursement | Ne pas l'inventer. Le remboursement D-020 est le geste. |
| Discount | Partiel | Rapport Remises | Conserver. |
| Payout | Partiel | Mouvements de caisse | Le rapport nommé « sorties » n'est pas isolé. Petit ajout. |
| Payroll, weekly payroll | Non pertinent | — | Rejeter tant que les RH ne le demandent pas. Les heures du rendement sont fictives. |
| Trac tips | Partiel | Pourboire sur la fiche, champ `tip` | Conserver le montant. La règle de partage n'est pas décidée : ne pas répartir. |
| Server productivity | Simulé en partie | `perfV` mélange ventes réelles et temps fictifs | Ne pas s'en servir pour manager. Garder les ventes par serveur, qui elles sont réelles. |
| Employee attendance | Absent (shell) | Modèle NodeDR | Reporter. |
| Staff bank | Absent | Sens ORO inconnu | Rejeter jusqu'à une définition. |
| Gift card reports | Non pertinent | — | Rejeter. |
| Journal | Partiel | Audit serveur + journal navigateur dans Paramètres | Améliorer : montrer le journal serveur, pas d'abord le navigateur. |
| Session summary | Partiel | Rapport de session | Conserver. |

## Permissions ORO (ne pas copier les cases cochées)

| Permission ORO | Chez Cormier | Avis |
|---|---|---|
| Hold | `hold` puis `launch`, stock seulement au lancement (D-021) | Conserver |
| Reopen Ticket | Non prévu. Facture clôturée jamais modifiée (D-019) | Rejeter la réouverture. Avoir / remboursement seulement. |
| Drawer Pull / Pay Out | `cash/move`, motif | Conserver |
| lock_drawer | Non isolé | Reporter |
| Force Close Store / Open_Close_Store | Fermeture de caisse, pas de « store » au sens ORO | Conserver la caisse. Ne pas ajouter un verrou de magasin sans définition. |
| Perform Administrative Task / Manager Task | Rôles Direction, Floor, Admin IT séparés | Conserver la séparation. L'admin IT n'a pas la caisse ni le food cost. |
| Split Ticket | Partage = paiement partiel (D-020), pas une deuxième fiche | Conserver. Ne pas créer deux factures. |
| Void Cooked Item / Void Kitchen Sent Item | D-022 selon le motif | Conserver |
| Authorize Tickets | Demandes 15 min, une fois, pas d'auto-approbation | Conserver le centre actuel |
| Generate / View Gift Cards | Absent du besoin | Rejeter |
| Void Ticket | Void de commande, motif obligatoire | Conserver. Plus de champ note. |
| Shut Down | Non pertinent (appli web) | Rejeter |
| Refund | D-020, `refunds.process` | Conserver |
| Add Discount | D-015, > 20 % approuvé | Conserver |
| Booking | Absent | Reporter (réservations plage) seulement si demandé |
| Edit other user's tickets / Modify Printed Ticket | Transfert et notes ; facture close figée | Ne pas permettre d'éditer une facture imprimée. |
| Create New Ticket / Settle Ticket | Compte + encaissement | Conserver |
| Transfer Ticket | `POST /transfer` | Conserver |
| Void Payments | Non. Remboursement à la place | Rejeter |
| Manage Table Layout | Tables non obligatoires (D-011) | Rejeter comme obligation. Zones seulement. |
| Kitchen Display | KDS statuts | Conserver. Impression physique simulée (D-008). |
| View Back Office | Accueil Direction | Conserver |

Contrôles déjà côté serveur : void, transfert, courtoisie, remboursement, remise, exonération, crédit, caisse, stock. Le shell peut cacher un bouton ; le refus utile est le code HTTP. Les tests e2e de permissions n'ont pas été relancés en phase 0.

## Idées hors captures

| Idée | Statut | Avis |
|---|---|---|
| Business date | Absent | Utile. La journée resort ne finit pas à minuit. À décider (heure de bascule) avant de l'implémenter. |
| Financial reconciliation | Partiel | Indispensable avant de parler de pièce comptable certifiée. |
| Daily closing control | Partiel | La fermeture de caisse existe. Une validation Direction séparée n'est pas écrite. |
| Period lock | Absent | Après le rapprochement, pas avant. |
| Credit aging | Partiel | `aging()` dans le shell et comptes D-018. À vérifier sur données serveur, pas sur le seed. |
| Stock movement explorer | Partiel | Écran Mouvements. |
| Price change history | Partiel | Audit shell ; à confirmer côté serveur pour un prix réel. |
| Employee activity | Partiel | Audit incomplet à l'écran. |
| Profitability / waste | Partiel | D-024 food cost. Rapport de marge du shell = coût des lignes chargées. |
| Report builder / scheduler | Simulé | « Non planifié ». Ne pas marquer Actif. |
| Saved reports / drill-down | Partiel | Fiche cliquable. Pas de favori. |
| Integration monitor | Partiel | Carte Intégrations honnête. Pas de moniteur d'erreurs. |
