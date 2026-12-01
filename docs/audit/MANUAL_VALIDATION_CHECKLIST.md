# Validation manuelle — essai local

Adresse : `http://localhost:1995/rms/index.html`. Rechargement forcé. Compte Direction déjà ouvert, ou PIN du poste. Ne pas copier de nom de client dans un fichier du dépôt.

- [ ] Le bandeau ne dit pas « 2 charges en file ».
- [ ] Tableau de bord : chiffre du jour, pas 186 400 HTG fictif.
- [ ] Rapports s'ouvre et n'affiche pas Finance en dessous. Période du jour civil haïtien.
- [ ] Onglet Chambres : occupées, départ, USD et HTG. Aucune écriture dans ASI.
- [ ] Paramètres : courtoisie JBS = aucune exonération automatique.
- [ ] Intégrations : QuickBooks non connecté, menu QR non relié.
- [ ] Encaissement d'un petit montant Cash HTG sur une fiche de test, puis la même clé ne double pas (si vous répétez, le serveur doit refuser le doublon).
- [ ] Hold d'un plat, vérifier que le stock de l'emplacement n'a pas baissé, puis Lancer.
- [ ] Void avant préparation : retour stock. Void après, motif « jeté » : perte sans deuxième sortie. Motif « client a changé d'avis » : ligne « À vérifier », pas une perte automatique.
- [ ] Caisse fermée : espèces refusées.
- [ ] Compte chambre proposé à l'encaissement : refusé.
- [ ] Food cost : pourcentages serveur, pas le 32,6 % de la maquette.
- [ ] Imprimante : le ticket reste « Simulée ». Ne pas cocher cette ligne comme une impression réelle.

Chaque case cochée l'est par une personne, pas par cet audit.
