# Exigences des jeux

Retour à la [documentation](../README.md)

## 1. Objet
Ce document fixe ce que chaque jeu CAPSLOCK doit respecter pour être accepté dans le catalogue. Il sert de liste de contrôle avant de valider le document de conception (GDD) d'un jeu, et avant de merger un jeu.

Aucun jeu n'est choisi pour l'instant. Chaque GDD est créé à partir du modèle GAME-0000.

## 2. Emplacements des trois jeux
Le sujet demande trois jeux originaux de genres différents (section 02-F). Chaque emplacement démontre une partie du SDK.

| Emplacement | Exemples de genres (sujet) | Ce que le jeu doit démontrer | Jeu | Statut |
|---|---|---|---|---|
| Action en temps réel | Course, arène, sport | Joystick ou gyroscope, synchronisation rapide, vibration | À choisir | ⏳ |
| Soirée | Quiz, dessin à deviner, bluff | Saisie de texte, dessin, votes, informations privées | À choisir | ⏳ |
| Tour par tour | Cartes, plateau, stratégie | Changement de manette en cours de partie, gestion des tours, reconnexion | À choisir | ⏳ |
| Bonus (4ᵉ jeu) | Libre | — | Facultatif | ⏳ |

> [!WARNING]
> **Couverture du SDK**
>
> Les trois jeux ensemble doivent utiliser **tous** les composants de manette (section 02-D) et toutes les fonctions du SDK (section 02-E). Vérifie la [matrice de couverture](#5-matrice-de-couverture-du-sdk) à chaque nouveau GDD.

## 3. Exigences communes
| ID | Exigence | Prio. | Source |
|---|---|---|---|
| GR-01 | Le jeu est original : aucun clone, aucun personnage, nom ou univers protégé. | M | 01-C |
| GR-02 | Le jeu a au moins un élément original clair, écrit dans son GDD. | M | 01-C |
| GR-03 | Graphismes, sons et musiques sont originaux ou sous licence libre, et listés avec leur auteur et leur licence dans le fichier de crédits du jeu. | M | 01-C |
| GR-04 | Règles, gameplay, niveaux, graphismes et sons sont conçus par l'équipe. Aucun jeu ou modèle tout fait n'est intégré tel quel. | M | 02-F |
| GR-05 | Le jeu utilise une bibliothèque existante pour l'affichage et la physique, et **uniquement le SDK** pour le lien avec la console. | M | 02-F |
| GR-06 | Le jeu est un paquet avec un manifeste valide (nom, version, joueurs, composants de manette, fonctions d'accessibilité). | M | 02-E |
| GR-07 | Le jeu prend en charge les options d'accessibilité du SDK : modes daltoniens, taille des textes, ralentissement, sous-titres des sons importants, désactivation des clignotements et des vibrations. | M | 03-A |
| GR-08 | Le jeu déclare ses fonctions d'accessibilité dans son manifeste ; le catalogue les affiche. | M | 03-A |
| GR-09 | L'information n'est jamais portée par la seule couleur (couleur + forme ou motif). | M | 03-A |
| GR-10 | Chaque commande par capteur (gyroscope, accéléromètre) a une alternative tactile. | M | 03-A |
| GR-11 | Les zones tactiles des manettes font au moins 44 × 44 px. | M | 03-A |
| GR-12 | Le jeu gère l'arrivée, le départ et la reconnexion d'un joueur en cours de partie. | M | 02-C, 02-E |
| GR-13 | Le jeu gère le changement d'hôte sans arrêter la partie. | M | 02-C |
| GR-14 | Le jeu respecte l'autorité du serveur : il déclare dans le manifeste les types de composants de manette qu'il utilise (`controllerComponents`) (voir [ADR-0008](../adr/ADR-0008-authority-split.md)). | M | 03-B |
| GR-15 | La logique du jeu a des tests unitaires (règles, scores, fin de partie). | M | 03-B |
| GR-16 | Les textes saisis par les joueurs passent par le filtre de la plateforme avant l'affichage. | M | 01-C |
| GR-17 | Le jeu fonctionne en français et en anglais. | S | Décision d'équipe |
| GR-18 | Le jeu a une fiche de règles pour la documentation utilisateur. | M | 03-C |

### Exigences du jeu jouable sans la vue
Au moins un des trois jeux respecte aussi ces exigences.

| ID | Exigence | Prio. | Source |
|---|---|---|---|
| GR-NV-01 | Le jeu est jouable du début à la fin sans voir l'écran. | M | 03-A |
| GR-NV-02 | Toute information utile est lue à voix haute (synthèse vocale sur la console) ou rendue lisible par le lecteur d'écran du téléphone. | M | 03-A |
| GR-NV-03 | Les manettes de ce jeu fonctionnent avec VoiceOver (iOS) et TalkBack (Android). | M | 03-A |
| GR-NV-04 | Le jeu ne demande aucun geste précis dans le temps (pas de réflexe). | S | GAG |
| GR-NV-05 | Le parcours complet (rejoindre, jouer, voir le résultat) est testé à l'aveugle par un membre de l'équipe. | M | 03-A |

Conseil : un rendu en HTML (DOM) est lisible par les lecteurs d'écran ; un rendu dans un canvas ne l'est pas.

## 4. Liste de contrôle d'un jeu
À cocher avant de valider un GDD :
- [ ] Emplacement du sujet choisi et fonctions du SDK démontrées listées.
- [ ] Élément original écrit (GR-02).
- [ ] Règles identifiées (`R-01`…) et testables.
- [ ] Manettes décrites pour chaque moment du jeu.
- [ ] Messages et validation serveur décrits (GR-14).
- [ ] Déconnexion, reconnexion et changement d'hôte décrits (GR-12, GR-13).
- [ ] Tableau d'accessibilité complet (GR-07 à GR-11).
- [ ] Bibliothèque de rendu choisie et justifiée.
- [ ] Matrice de couverture du SDK mise à jour (section 5).

À cocher avant de merger un jeu :
- [ ] Manifeste valide (GR-06).
- [ ] Tests de logique au vert (GR-15).
- [ ] Ressources créditées (GR-03).
- [ ] Fiche de règles écrite (GR-18).
- [ ] Testé sur un vrai iPhone et un vrai téléphone Android.

## 5. Matrice de couverture du SDK
La colonne « Attendu dans » indique l'emplacement que le sujet associe à chaque fonction. Les trois colonnes de jeux se remplissent quand les jeux sont choisis. À la fin, chaque ligne a au moins un ✅.

| Fonction | Attendu dans | Jeu d'action | Jeu de soirée | Jeu au tour par tour |
|---|---|---|---|---|
| Boutons | — | | | |
| Croix directionnelle | — | | | |
| Joystick virtuel | Action | | | |
| Zone tactile libre | — | | | |
| Saisie de texte | Soirée | | | |
| Choix multiple | Soirée (votes) | | | |
| Dessin au doigt | Soirée | | | |
| Gyroscope / accéléromètre | Action | | | |
| Vibration | Action | | | |
| Changement de manette en cours de partie | Tour par tour | | | |
| Messages privés | Soirée | | | |
| Gestion des tours | Tour par tour | | | |
| Scores et succès | Tous | | | |
| Reconnexion en cours de partie | Tour par tour | | | |
| Jouable sans la vue | Au moins un | | | |
