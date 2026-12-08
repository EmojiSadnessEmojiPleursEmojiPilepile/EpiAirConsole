# Exigences de la plateforme

Retour à la [documentation](../README.md) · Périmètre : [périmètre du projet](SCOPE.md)

## 1. Objet
Ce document liste ce que la plateforme CAPSLOCK doit faire, hors règles des jeux. Chaque exigence a un identifiant, une priorité, sa source dans le sujet et un test d'acceptation. Les issues GitHub et les tests citent ces identifiants.

## 2. Sources
- Sujet EpiAirConsole, sections 01 à 04.
- Slides du module G-PRO-901.

## 3. Priorités
| Priorité | Sens |
|---|---|
| **M** | Obligatoire (exigé par le sujet) |
| **S** | Important (« apprécié » dans le sujet, ou nécessaire à une exigence M) |
| **C** | Bonus |

## 4. Exigences fonctionnelles

### 4.1 Console
| ID | Exigence | Prio. | Source | Test d'acceptation |
|---|---|---|---|---|
| PF-CON-01 | La console est une application web qui s'ouvre en plein écran sur un ordinateur ou une TV connectée. | M | 02-B | Ouvrir l'URL, activer le plein écran, naviguer au clavier. |
| PF-CON-02 | À son ouverture, la console crée un salon et affiche un code court et un QR code. | M | 02-B | Le QR code ouvre la manette avec le code prérempli. |
| PF-CON-03 | L'écran d'attente affiche l'avatar et le pseudo de chaque joueur connecté. | M | 02-B | Trois manettes rejoignent : trois avatars et pseudos apparaissent. |
| PF-CON-04 | L'hôte choisit le jeu et lance la partie. | M | 02-B | Seul l'hôte voit les commandes de choix et de lancement. |
| PF-CON-05 | Le catalogue affiche une fiche par jeu : description, nombre de joueurs, durée, fonctions d'accessibilité. | M | 02-B | Les données de la fiche viennent du manifeste du jeu. |
| PF-CON-06 | Un jeu se lance en un clic depuis le catalogue. | M | 02-B | Test de bout en bout. |
| PF-CON-07 | L'écran de fin de partie affiche le classement et les scores. | M | 02-B | Test de bout en bout. |
| PF-CON-08 | Après une partie, l'hôte rejoue ou change de jeu sans que les joueurs se reconnectent. | M | 02-B | Les sockets des manettes restent ouvertes pendant le changement. |
| PF-CON-09 | La console affiche les classements par jeu. | M | 04-B | Page des classements accessible depuis le catalogue. |
| PF-CON-10 | L'interface de la console existe en français et en anglais. | S | Décision d'équipe | Changement de langue sans rechargement. |
| PF-CON-11 | La console joue un jingle de démarrage et des sons d'interface, avec un réglage du volume. | M | 02-A | Le son se coupe depuis les options. |
| PF-CON-12 | Chaque action de gestion de la console est possible sur l'écran de la console et sur la manette de l'hôte. | M | Décision d'équipe | Pour chaque action : un test depuis la console et un test depuis la manette de l'hôte. |

### 4.2 Salons et temps réel
| ID | Exigence | Prio. | Source | Test d'acceptation |
|---|---|---|---|---|
| PF-RT-01 | Un serveur temps réel relie la console et les manettes d'un même salon. | M | 02-C | Test d'intégration du serveur. |
| PF-RT-02 | Un salon accepte jusqu'à 8 joueurs. Le 9ᵉ reçoit un refus clair. | M | 02-C | Test unitaire du cycle de vie d'un salon. |
| PF-RT-03 | Plusieurs salons fonctionnent en parallèle sur le même serveur, sans échange de messages entre eux. | M | 02-C | Test de charge ; test d'isolation des salons. |
| PF-RT-04 | Un joueur dont le téléphone passe en veille, en arrière-plan ou perd le réseau retrouve sa place (même pseudo, même score). | M | 02-C, 02-H | Couper le réseau 30 s puis le rétablir. |
| PF-RT-05 | La place d'un joueur déconnecté est gardée pendant un délai de grâce de **120 s (proposé)**. | M | 02-C | Test unitaire avec horloge simulée. |
| PF-RT-06 | Le premier joueur qui rejoint le salon devient l'hôte. Si l'hôte quitte le salon, est exclu ou reste déconnecté plus de **10 s (proposé)**, le joueur connecté suivant dans l'ordre d'arrivée devient l'hôte. | M | 02-C | Test unitaire avec horloge simulée ; test de bout en bout. |
| PF-RT-07 | Un salon sans joueur ni console connectés pendant **10 min (proposé)** est fermé automatiquement. | M | 02-C | Test unitaire avec horloge simulée. |
| PF-RT-08 | Si la console se déconnecte, le salon est gardé pendant le délai de grâce. La console récupère le salon en se reconnectant. | S | 02-C | Recharger la page de la console pendant une partie. |
| PF-RT-09 | L'hôte peut exclure un joueur. Un joueur exclu ne peut pas revenir avec la même session. | M | 03-B | Test unitaire. |
| PF-RT-10 | Dans le salon, l'hôte donne son rôle à un autre joueur connecté. Pas pendant une partie. | M | Décision d'équipe | Test unitaire ; transfert refusé pendant une partie. |

### 4.3 Manette sur smartphone
| ID | Exigence | Prio. | Source | Test d'acceptation |
|---|---|---|---|---|
| PF-CTL-01 | La manette s'ouvre dans le navigateur du téléphone, sans installation. | M | 02-H | Ouvrir l'URL sur iOS et Android. |
| PF-CTL-02 | Le joueur rejoint en scannant le QR code ou en saisissant le code du salon. | M | 02-H | Les deux chemins dans un test de bout en bout. |
| PF-CTL-03 | Le joueur choisit son pseudo et son avatar à la connexion, sans compte. | M | 02-G | Test de bout en bout. |
| PF-CTL-04 | Le téléphone affiche la manette décrite par le jeu en cours. | M | 02-D, 02-H | Changement de jeu : la manette change. |
| PF-CTL-05 | La plateforme fournit 7 composants : boutons, croix directionnelle, joystick virtuel, zone tactile libre, saisie de texte, choix multiple, dessin au doigt. | M | 02-D | Un test de composant par élément. |
| PF-CTL-06 | La manette accède au gyroscope et à l'accéléromètre, avec la demande d'autorisation imposée par iOS. | M | 02-H | Test manuel sur iPhone. |
| PF-CTL-07 | La manette fait vibrer le téléphone quand le jeu le demande. Sans support de la vibration, un retour visuel la remplace. | M | 02-H | Test manuel Android ; retour visuel sur iOS. |
| PF-CTL-08 | La manette utilise le plein écran, garde l'écran allumé et verrouille l'orientation quand le navigateur le permet. | M | 02-H | Test manuel ; voir les limites iOS dans [Manettes et SDK](../architecture/CONTROLLERS_AND_SDK.md). |
| PF-CTL-09 | Pas de zoom ni de défilement accidentel sur la manette ; réaction immédiate au toucher. | M | 02-H | Double appui et glissement : la page ne bouge pas. |
| PF-CTL-10 | La manette se reconnecte automatiquement après une veille, un passage en arrière-plan ou une perte de réseau. | M | 02-H | Voir PF-RT-04. |
| PF-CTL-11 | La manette est compatible au minimum avec Safari (iOS) et Chrome (Android). | M | 02-H | Tests de bout en bout émulés + tests manuels. |

### 4.4 SDK et jeux
| ID | Exigence | Prio. | Source | Test d'acceptation |
|---|---|---|---|---|
| PF-SDK-01 | Le SDK écran donne la liste des joueurs (pseudo, avatar) et signale les arrivées et départs. | M | 02-E | Test unitaire du SDK. |
| PF-SDK-02 | Le SDK écran transmet les actions de chaque joueur au jeu. | M | 02-E | Test unitaire du SDK. |
| PF-SDK-03 | Le jeu choisit la manette de tous les joueurs ou d'un seul, et la change en cours de partie. | M | 02-E | Test de bout en bout : vote puis joystick. |
| PF-SDK-04 | Le jeu envoie un message privé à un seul joueur. Les autres téléphones ne le reçoivent pas. | M | 02-E | Test d'intégration : seul le destinataire reçoit. |
| PF-SDK-05 | Le jeu fait vibrer le téléphone d'un joueur. | M | 02-E | Test unitaire du SDK. |
| PF-SDK-06 | Le SDK gère la partie : démarrer, mettre en pause, gérer les tours, enregistrer les scores, débloquer un succès, terminer. | M | 02-E | Tests unitaires par fonction. |
| PF-SDK-07 | Le jeu lit les options d'accessibilité de chaque joueur et du salon. | M | 02-E, 03-A | Test unitaire du SDK. |
| PF-SDK-08 | Le SDK manette décrit les manettes, reçoit les messages privés et déclenche la vibration. | M | 02-E | Test unitaire du SDK. |
| PF-SDK-09 | Chaque jeu est un paquet avec un manifeste : nom, version, nombre de joueurs, composants de manette, fonctions d'accessibilité. | M | 02-E | Validation du manifeste par schéma. |
| PF-SDK-10 | Ajouter un jeu au catalogue ne demande aucune modification de la plateforme. | M | 02-E | Ajouter un dossier dans `games/` : le jeu apparaît. |
| PF-SDK-11 | Un jeu qui plante ou se bloque est arrêté ; les joueurs reviennent à l'écran d'accueil sans perdre le salon. | M | 02-F | Jeu de test en boucle infinie. |
| PF-SDK-12 | Les trois jeux livrés utilisent uniquement le SDK. | M | 02-F | Revue : aucun import de code interne à la plateforme. |

### 4.5 Joueurs et profils
| ID | Exigence | Prio. | Source | Test d'acceptation |
|---|---|---|---|---|
| PF-PRO-01 | On joue en invité, sans compte. | M | 01-C, 02-G | Partie complète sans compte. |
| PF-PRO-02 | Un compte facultatif donne : historique des parties, statistiques, avatar, jeux favoris, classements par jeu, succès. | M | 02-G | Tests fonctionnels par élément. |
| PF-PRO-03 | Les pseudos et textes saisis par les joueurs sont filtrés avant l'affichage. | M | 01-C | Tests unitaires du filtre. |
| PF-PRO-04 | Le compte collecte le minimum de données : pseudo, mot de passe haché, e-mail facultatif **(proposé)**. | M | 01-C | Revue du modèle de données. |
| PF-PRO-05 | Un joueur supprime son compte et ses données. | S | 01-C (données minimales) | Test fonctionnel. |

### 4.6 Mode développeur
| ID | Exigence | Prio. | Source | Test d'acceptation |
|---|---|---|---|---|
| PF-DEV-01 | Un simulateur de manettes dans le navigateur permet de tester un jeu à plusieurs sans téléphone. | M | 02-F | Partie à 4 simulateurs sur un seul ordinateur. |
| PF-DEV-02 | Un journal affiche les messages échangés. | M | 02-F | Les messages apparaissent avec horodatage et joueur. |
| PF-DEV-03 | La latence est mesurée et affichée (appui sur la manette → remise de l'action au jeu ; le temps de rendu du jeu n'est pas compté). Mesure exacte avec une manette simulée, estimée avec un téléphone. | M | 02-C, 02-F | Valeur affichée par joueur, mise à jour en continu. |

## 5. Exigences non fonctionnelles
| ID | Exigence | Cible | Prio. | Source |
|---|---|---|---|---|
| NF-PERF-01 | Latence manette → écran en réseau local | < 100 ms (p95, **proposé**) | M | 02-C |
| NF-PERF-02 | Joueurs par salon | 8 | M | 02-C |
| NF-PERF-03 | Salons en parallèle sur la VM de production | À mesurer ; objectif **20 salons de 8 joueurs (proposé)** | M | 03-B |
| NF-SEC-01 | Le serveur valide chaque action des joueurs | 100 % des messages entrants | M | 03-B |
| NF-SEC-02 | Limitation du nombre de messages | 30 messages/s par joueur **(proposé)** | M | 03-B |
| NF-SEC-03 | Codes de salon non devinables | Voir [sécurité](../architecture/SECURITY.md) | M | 03-B |
| NF-SEC-04 | Mots de passe hachés, sessions sécurisées | argon2id, cookie `HttpOnly` | M | 03-B |
| NF-SEC-05 | Aucun secret dans le dépôt ni dans l'historique | Analyse des secrets en CI | M | 03-B |
| NF-A11Y-01 | Interfaces (console, manettes, catalogue, profils) | WCAG 2.2 AA | M | 03-A |
| NF-A11Y-02 | Jeux | Game Accessibility Guidelines | M | 03-A |
| NF-QUA-01 | Test du nouvel arrivant | < 15 min avec le seul README | M | 03-B |
| NF-QUA-02 | Tests en une commande | `npm run test:all` | M | 03-B |
| NF-QUA-03 | CI à chaque PR ; PR bloquée si échec | Contrôles obligatoires | M | 03-B |
| NF-QUA-04 | Déploiement continu à chaque merge sur `main` | Console, manette, serveur | M | 03-B |
| NF-QUA-05 | Environnement de prévisualisation par PR | URL par PR | S | 03-B |
| NF-QUA-06 | Messages d'erreur et logs compréhensibles en développement | Revue | M | 03-B |
