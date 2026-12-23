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

## Langues
Français, anglais, espagnol, darija (en lettres arabes) et arabe, au choix sur l'écran d'accueil. L'arabe et la darija s'affichent de droite à gauche. Chaque appareil affiche la partie dans sa propre langue : l'hôte peut jouer en français avec des invités en darija ou en anglais. Les textes sont dans `i18n.js`.

## Cartes et historique
Deux visuels de cartes, au choix de chaque joueur sur son appareil (accueil ou bouton 🃏 en partie) : espagnoles (dessinées comme la baraja, dans `cards.js`) ou classiques. L'historique complet de la partie (📜) ne s'ouvre qu'entre deux donnes ; tant qu'un joueur le consulte, la donne suivante attend.

## Salon
L'hôte choisit son coéquipier (bouton « Coéquipier ») et peut donner un nom à chaque équipe. Deux joueurs ne peuvent pas avoir le même prénom à une table.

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
D'une donne à l'autre, sans dmss, les cartes repartent dans l'ordre de la ramasse, paquet par paquet (tas de l'équipe du distributeur dessous). Chaque dmss est un vrai mélange à l'américaine : un seul garde beaucoup de l'ordre, il en faut 6 ou 7 pour un paquet vraiment aléatoire. Le distributeur peut en faire autant qu'il veut.

## Compte des cartes
En fin de donne, l'équipe qui a ramassé le plus de cartes marque la différence avec l'autre équipe (ex. 24 contre 16 : 8 points).

## Bonte
Rejouer la valeur que l'adversaire vient de poser sans rien ramasser : 1 point. Pas de Bonte si sa carte a ramassé (règle de Med du 22/12). Les Bontes s'enchaînent : 5 pour la 2e de suite, 10 pour la 3e ; chacune reprend la carte d'avant et tout ce qu'elle avait pris.

## Annonces (Ronda, 2 Rondas, Tringa)
Après chaque distribution, chacun est libre d'annoncer sa combinaison avant de jouer sa première carte : Ronda (une paire) 1 point, 2 Rondas 2 points, Tringa 5 points. Quand tout le monde a joué une carte, la plus forte annonce remporte tous les points annoncés.
Une combinaison non annoncée peut être dénoncée par l'équipe adverse (bouton « Ronda cachée ? ») dès que deux de ses cartes ont été jouées : les points vont alors à l'équipe qui dénonce. Une fausse dénonciation donne 1 point à l'autre équipe.

Les points d'annonce et de dénonciation ne sont ajoutés au score qu'à la fin de chaque distribution, quand toutes ses cartes ont été jouées. La valeur de chaque annonce est alors dévoilée, joueur par joueur. Après la dernière carte du tour, on a encore 3 secondes pour dénoncer une Ronda cachée ; le tour n'est fini qu'après.

## Dernière prise
En fin de donne, le dernier à avoir pris ramasse les cartes restantes et gagne un bonus selon la carte de cette prise : avec un 1, rien ; avec un 12, 10 points ; avec une autre carte, 5 points. Même règle pour les deux équipes, sauf si c'est le coéquipier du distributeur qui finit : alors personne n'a de bonus.
Au dernier tour, une bannière indique qui a fait la dernière prise pour l'instant ; la dernière carte se joue au ralenti, puis la fin de donne est révélée étape par étape.

Le distributeur joue toujours la dernière carte de la donne : s'il ramasse avec un 1, son équipe perd 5 points (sans descendre sous 0).

## Score en Rchoom
Un bâtonnet vaut 5 points, une pierre vaut 1 point. La partie se joue en 41 points.
