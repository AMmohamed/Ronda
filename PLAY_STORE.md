# Publier Ronda sur Google Play

## Version 1.0.0 : déjà prête
`ronda-1.0.0.aab` (à envoyer sur la Play Console) et `ronda-1.0.0-test.apk` (à installer directement sur un téléphone Android pour essayer) ont été construits et signés avec la clé d'envoi.
Les étapes 1 et 2 ne servent que pour les mises à jour suivantes.

## 1. Ajouter la clé d'envoi dans GitHub (une seule fois, pour les mises à jour)
Dépôt > Settings > Secrets and variables > Actions > New repository secret. Crée 4 secrets avec les valeurs fournies à part (fichiers `KEYSTORE_BASE64.txt` et `mots-de-passe-cle.txt`) :
- `KEYSTORE_BASE64`
- `KEYSTORE_PASSWORD`
- `KEY_ALIAS` (ronda-upload)
- `KEY_PASSWORD`

Garde aussi `ronda-upload.keystore` et ses mots de passe en lieu sûr (ex. Google Drive privé) : sans eux, plus de mise à jour possible (récupérable seulement via une demande de réinitialisation à Google).

## 2. Construire l'appli
Onglet Actions > « Appli Android » > Run workflow. Après ~10 min, télécharge « ronda-aab » en bas de la page du build : il contient `app-release.aab`.
Chaque nouveau build a un numéro de version plus grand, prêt pour une mise à jour.

## 3. Créer l'appli dans la Play Console
- Nom : Ronda · Langue par défaut : français · Jeu · Gratuit.
- Politique de confidentialité : https://ammohamed.github.io/Ronda/privacy.html
- Accès à l'appli : tout est accessible sans identifiant.
- Annonces : non. Classification du contenu : jeu de cartes, sans argent réel.
- Sécurité des données : aucune donnée collectée ni partagée par l'éditeur (le prénom reste sur le téléphone et n'est envoyé qu'aux autres joueurs de la table).
- Public cible : 13 ans et plus (recommandé, évite les règles « Familles »).

## 4. Test fermé obligatoire (compte personnel créé après le 13/11/2023)
Tests > Test fermé : envoie le .aab, ajoute au moins 12 testeurs (adresses Gmail), qui doivent rester inscrits 14 jours d'affilée. Ensuite, demande l'accès à la production depuis le tableau de bord.

## Fiche Play Store
**Description courte (80 caractères max)**
La Ronda marocaine entre amis : 4 joueurs, IA, appel WhatsApp à côté.

**Description complète**
Retrouve la Ronda comme à la maison, avec le jeu espagnol de 40 cartes et les règles marocaines.

• Joue à 4 en deux équipes, avec tes amis ou contre l'IA qui remplace les places vides.
• Invite tes amis par WhatsApp : ils rejoignent la table en un clic, même sans installer l'appli. Les suivants regardent en spectateurs.
• Bonte, Missa, Ronda, 2 Rondas et Tringa : annonce-les… ou cache-les, au risque de te faire dénoncer !
• Le distributeur choisit sa façon de distribuer et peut faire dmss.
• Dernière prise pleine de suspens : un 12 rapporte 10 points !
• Score en Rchoom, comme sur la table du café.
• Lance l'appel WhatsApp à côté pour discuter en direct.

Pas de compte, pas de publicité. Les téléphones se connectent directement entre eux.
