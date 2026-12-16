# Ronda – prototype

Trois fichiers : `index.html`, `engine.js` (règles + IA), `app.js` (écrans + connexion).

## Essayer tout de suite (seul contre l'IA)
Ouvre `index.html` dans un navigateur, tape ton prénom, puis « Jouer seul contre l'IA ».

## Jouer à plusieurs téléphones
Les invités doivent ouvrir la même page depuis Internet, donc il faut la mettre en ligne (gratuit, ce ne sont que des fichiers) :
- **Netlify Drop** : va sur app.netlify.com/drop et glisse le dossier `ronda`.
- **GitHub Pages** : mets les trois fichiers dans un dépôt et active Pages.

Ensuite : l'hôte ouvre la page, « Créer une table et inviter », puis « Inviter sur WhatsApp ».
Chaque invité ouvre le lien, tape son prénom et rejoint. Au-delà des places, on arrive en spectateur.
L'hôte lance la partie ; les places vides sont jouées par l'IA. Si un invité part, l'IA le remplace et il peut revenir avec le même lien.

## Appel WhatsApp
Dans le salon, l'hôte colle une fois le lien de son groupe WhatsApp. Le bouton « Appel » ouvre alors le groupe pour tout le monde ; chacun lance l'appel depuis WhatsApp.

## Mise en relation
Par défaut, le serveur public gratuit de PeerJS. Pour utiliser le sien : ajouter `?signal=hote:port` à l'adresse.

## Règles de distribution
On joue toujours à 4, en deux équipes (partenaires face à face). La table est vide au départ.
Le distributeur change à chaque donne. Avant chaque distribution (4 cartes chacun, puis 3, puis 3), il peut faire « dmss » pour mélanger, puis il choisit :
- une carte à lui, puis à son partenaire, puis à l'adversaire de droite, puis à celui de gauche ;
- ou une carte à chacun dans le sens inverse des aiguilles d'une montre.
Les cartes sont prises une par une sur le paquet : la méthode change vraiment qui reçoit quoi.
D'une donne à l'autre, les cartes ramassées sont reprises sans être mélangées : seul le dmss les mélange.

## Compte des cartes
En fin de donne, l'équipe qui a ramassé le plus de cartes marque la différence avec l'autre équipe (ex. 24 contre 16 : 8 points).

## Score en Rchoom
Un bâtonnet vaut 5 points, une pierre vaut 1 point. La partie se joue en 41 points.
