# Glossaire

Retour à la [documentation](../README.md)

## Règles
- Utilise uniquement les termes de cette page dans la documentation, les issues et les PR.
- Un nouveau terme est ajouté ici avant d'être utilisé.
- « EpiAirConsole » désigne le **sujet**, jamais le produit.

## Produit
| Terme | Identifiant | Définition |
|---|---|---|
| CAPSLOCK / VERR MAJ | `capslock` | Nom du produit (anglais / français). |
| Console | `console` | Application web affichée sur l'écran principal (ordinateur ou TV). Affiche le salon, le catalogue et les jeux. |
| Manette | `controller` | Application web ouverte dans le navigateur du téléphone d'un joueur. |
| Serveur temps réel | `server` | Processus qui relie la console et les manettes, et valide les actions. |
| Plateforme | `platform` | Console + manette + serveur + SDK. Tout sauf les jeux. |
| Catalogue | `catalog` | Liste des jeux disponibles, construite à partir des manifestes. |
| Mode développeur | `devMode` | Mode de la console avec simulateur de manettes, journal des messages et mesure de la latence. |
| Simulateur de manettes | `controllerSimulator` | Manette affichée dans le navigateur de l'ordinateur, pour tester sans téléphone. |

## Salons et joueurs
| Terme | Identifiant | Définition |
|---|---|---|
| Salon | `room` | Groupe formé d'une console et de 1 à 8 joueurs. Vit en mémoire du serveur. |
| Code de salon | `roomCode` | Code de 8 chiffres, non devinable, affiché par la console pour rejoindre le salon. |
| Joueur | `player` | Personne connectée à un salon avec une manette. |
| Invité | `guest` | Joueur sans compte. |
| Compte | `account` | Profil facultatif et persistant d'un joueur. |
| Hôte | `host` | Joueur qui contrôle le salon depuis sa manette : choix du jeu, lancement, exclusion, gestion de la console. Au départ, le premier joueur arrivé. |
| Changement d'hôte | `hostMigration` | Transfert du rôle d'hôte à un autre joueur : par l'hôte dans le salon, ou au joueur suivant quand l'hôte quitte le salon ou reste déconnecté. |
| Session de joueur | `playerSession` | Lien entre un joueur et sa place dans un salon. Permet la reconnexion. |
| Jeton de session | `sessionToken` | Secret gardé par le téléphone pour retrouver sa session. |
| Délai de grâce | `gracePeriod` | Temps pendant lequel le serveur garde la place d'un joueur déconnecté. |
| Reconnexion | `reconnection` | Retour d'un joueur à sa place après une déconnexion. |
| Exclusion | `kick` | Retrait d'un joueur par l'hôte. |

## Jeux et SDK
| Terme | Identifiant | Définition |
|---|---|---|
| SDK | `sdk` | Kit qui relie un jeu à la plateforme. **N'est pas un moteur de jeu.** |
| SDK écran | `sdk-screen` | Partie du SDK utilisée par le jeu affiché sur la console. |
| SDK manette | `sdk-controller` | Partie du SDK qui décrit les manettes et gère les messages privés et la vibration côté téléphone. |
| Jeu | `game` | Paquet installé dans `games/`, ou importé depuis un dépôt extérieur, avec un manifeste. |
| Jeu importé | `importedGame` | Jeu créé hors du dépôt et importé par le serveur depuis une release GitHub. Marqué « Jeu non vérifié ». |
| Banque d'assets | `assetBank` | Ensemble d'assets partagés sous licence libre, servi par la console et accessible par le SDK. |
| Crédits | `credits` | Liste des auteurs, sources et licences des assets d'un jeu ou de la banque. |
| Manifeste | `manifest` | Fichier qui décrit un jeu : nom, version, joueurs, composants, accessibilité. |
| Partie | `match` | Session de jeu, du lancement à l'écran de fin. |
| Manche | `round` | Sous-partie d'une partie, si le jeu en a. |
| Tour | `turn` | Moment où un seul joueur peut agir (jeu au tour par tour). |
| Disposition de manette | `controllerLayout` | Description de ce qu'affiche la manette : liste de composants et leur position. |
| Composant de manette | `controllerComponent` | Élément fourni par la plateforme : bouton, croix directionnelle, joystick, zone tactile, saisie de texte, choix multiple, dessin. |
| Action | `action` | Message envoyé par une manette quand le joueur utilise un composant. |
| Message privé | `privateMessage` | Message envoyé par le jeu à un seul joueur. |
| Succès | `achievement` | Objectif débloqué par un joueur avec compte. |
| Classement | `leaderboard` | Liste des meilleurs scores d'un jeu. |
| Isolation | `isolation` | Exécution d'un jeu dans un cadre séparé (iframe) pour protéger la plateforme. |
| Battement de cœur | `heartbeat` | Message périodique qui prouve qu'un jeu ou une connexion répond encore. |

## Technique
| Terme | Identifiant | Définition |
|---|---|---|
| Latence | `latency` | Temps entre l'appui sur la manette et la réaction à l'écran. |
| Aller-retour | `rtt` | Temps d'un message aller et de sa réponse (round-trip time). |
| Autorité du serveur | `serverAuthority` | Principe : le serveur valide les actions ; un client ne peut pas imposer un résultat. |
| Limitation de débit | `rateLimit` | Nombre maximum de messages par seconde et par joueur. |
| Robot | `bot` | Joueur simulé utilisé pour les tests de charge. |
| Prévisualisation | `preview` | Déploiement temporaire d'une PR, pour la tester avant le merge. |
| ADR | — | Architecture Decision Record. Voir [index des ADR](../adr/README.md). |

## Accessibilité
| Terme | Identifiant | Définition |
|---|---|---|
| Options d'accessibilité | `accessibilityOptions` | Réglages fournis par le SDK : modes daltoniens, taille des textes, ralentissement, sous-titres, sans clignotement, sans vibration, boutons à la place des gestes. |
| Lecteur d'écran | — | Logiciel qui lit l'interface à voix haute (VoiceOver sur iOS, TalkBack sur Android). |
| Jouable sans la vue | `playableWithoutSight` | Jeu que l'on peut finir sans voir l'écran. |
| GAG | — | Game Accessibility Guidelines, référence pour l'accessibilité des jeux. |
