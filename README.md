# Ronda – prototype

Trois fichiers : `index.html`, `engine.js` (règles + IA), `app.js` (écrans + connexion).

## Essayer tout de suite (seul contre l'IA)
Ouvre `index.html` dans un navigateur, tape ton prénom, puis « Jouer seul contre l'IA ».

## Jouer à plusieurs téléphones
Les invités doivent ouvrir la même page depuis Internet, donc il faut la mettre en ligne (gratuit, ce ne sont que des fichiers) :
- **Netlify Drop** : va sur app.netlify.com/drop et glisse le dossier `ronda`.
- **GitHub Pages** : mets les trois fichiers dans un dépôt et active Pages.

Ensuite : l'hôte ouvre la page, choisit le nombre de places, « Créer une table et inviter », puis « Inviter sur WhatsApp ».
Chaque invité ouvre le lien, tape son prénom et rejoint. Au-delà des places, on arrive en spectateur.
L'hôte lance la partie ; les places vides sont jouées par l'IA. Si un invité part, l'IA le remplace et il peut revenir avec le même lien.

## Appel WhatsApp
Dans le salon, l'hôte colle une fois le lien de son groupe WhatsApp. Le bouton « Appel » ouvre alors le groupe pour tout le monde ; chacun lance l'appel depuis WhatsApp.

## Mise en relation
Par défaut, le serveur public gratuit de PeerJS. Pour utiliser le sien : ajouter `?signal=hote:port` à l'adresse.
