# Modèle de données

Retour à l'[architecture](ARCHITECTURE.md)

> [!NOTE]
> **Décision appliquée**
>
> La partie persistante applique l'[ADR-0012](../adr/ADR-0012-database-postgresql.md) (PostgreSQL + Prisma, sur la VM). Les champs sont une première version.

## 1. Objet
Le sujet demande « le schéma des entités (salon, joueur, compte, jeu, partie, score, succès) et le dictionnaire des champs » (section 03-C).

Les données sont de deux types :
- **temporaires** : en mémoire du serveur, perdues à la fermeture du salon ;
- **persistantes** : en base, seulement pour les joueurs qui ont un compte.

Principe de données minimales (sujet 01-C) : on ne stocke que ce qui sert une fonction demandée.

## 2. Schéma
```mermaid
erDiagram
  ROOM ||--o{ PLAYER_SESSION : contient
  ROOM }o--o| GAME : "joue"
  PLAYER_SESSION }o--o| ACCOUNT : "connecté à"
  ACCOUNT ||--o{ MATCH_RESULT : obtient
  MATCH ||--|{ MATCH_RESULT : "a"
  GAME ||--o{ MATCH : "est joué dans"
  GAME ||--o{ ACHIEVEMENT : définit
  ACCOUNT ||--o{ ACCOUNT_ACHIEVEMENT : débloque
  ACHIEVEMENT ||--o{ ACCOUNT_ACHIEVEMENT : "est débloqué"
  ACCOUNT ||--o{ FAVORITE_GAME : marque
  GAME ||--o{ FAVORITE_GAME : "est favori"
```

## 3. Données temporaires (mémoire du serveur)

### Room (salon)
| Champ | Type | Description |
|---|---|---|
| `code` | string | Code de salon (voir [sécurité](SECURITY.md#3-codes-de-salon)). Unique parmi les salons ouverts. |
| `consoleToken` | string | Secret de la console, pour reprendre le salon après un rechargement. |
| `hostPlayerId` | string \| null | Joueur hôte. |
| `players` | PlayerSession[] | 0 à 8 joueurs, dans l'ordre d'arrivée. |
| `state` | `'lobby' \| 'in-game' \| 'results'` | État du salon vu par le serveur. La console détaille `in-game` en trois états : chargement, partie en cours, pause ([cycle de vie d'une partie](CONTROLLERS_AND_SDK.md#8-cycle-de-vie-dune-partie)). |
| `currentGameId` | string \| null | Jeu en cours. |
| `currentMatchId` | string \| null | Partie en cours. |
| `settings` | RoomSettings | Options du salon (langue, ralentissement, etc.). |
| `createdAt`, `lastActivityAt` | number (ms) | Pour la fermeture des salons inactifs. |

### PlayerSession (joueur dans un salon)
| Champ | Type | Description |
|---|---|---|
| `playerId` | string | Identifiant aléatoire, stable pendant la vie du salon. |
| `sessionToken` | string | Secret pour la reconnexion (jamais envoyé aux autres joueurs). |
| `nickname` | string | Pseudo filtré, 2 à 16 caractères **(proposé)**. |
| `avatar` | AvatarRef | Avatar choisi (identifiant d'un avatar fourni, ou dessin). |
| `color` | number | Couleur du joueur, de 0 à 7. Deux joueurs du salon n'ont jamais la même. |
| `shape` | number | Forme du joueur, de 0 à 9. Deux joueurs du salon n'ont jamais la même. L'interface montre toujours la forme avec la couleur. |
| `accountId` | string \| null | Lien vers un compte, si connecté. |
| `status` | `'connected' \| 'disconnected'` | État de la connexion. |
| `disconnectedAt` | number \| null | Début du délai de grâce. |
| `joinOrder` | number | Ordre d'arrivée, pour le changement d'hôte. |
| `controllerLayout` | ControllerLayout | Disposition de manette affichée chez ce joueur. |
| `accessibility` | AccessibilityOptions | Options d'accessibilité du joueur. |
| `kicked` | boolean | Exclu par l'hôte. |
| `simulated` | boolean | Manette du simulateur du mode développeur. La console affiche le badge « Simulée ». |

### Game (catalogue, chargé depuis les manifestes)
| Champ | Type | Description |
|---|---|---|
| `id` | string | Identifiant `kebab-case`, égal au nom du dossier. |
| `name` | `{ fr, en }` | Nom affiché. |
| `version` | string | Version sémantique du jeu. |
| `protocol` | number | Version du protocole jeu ↔ console ([ADR-0019](../adr/ADR-0019-game-console-protocol.md)). |
| `players` | `{ min, max }` | Nombre de joueurs. |
| `durationMinutes` | `{ min, max }` | Durée indicative. |
| `controllerComponents` | string[] | Composants de manette utilisés. |
| `accessibility` | AccessibilityFeatures | Fonctions d'accessibilité déclarées. |
| `entry` | string | Chemin de la page du jeu. |

Format complet : [manifeste d'un jeu](CONTROLLERS_AND_SDK.md#5-manifeste-dun-jeu).

## 4. Données persistantes (PostgreSQL)

### Account (compte)
| Champ | Type | Contrainte | Description |
|---|---|---|---|
| `id` | uuid | PK | — |
| `username` | text | unique, filtré | Nom de connexion et pseudo par défaut. |
| `passwordHash` | text | — | Hash argon2id. Le mot de passe n'est jamais stocké. |
| `email` | text \| null | unique | Facultatif. |
| `avatar` | jsonb | — | Avatar choisi. |
| `accessibility` | jsonb | — | Options d'accessibilité enregistrées. |
| `locale` | `'fr' \| 'en'` | — | Langue préférée. |
| `createdAt` | timestamptz | — | — |

### Session (session de compte)
| Champ | Type | Description |
|---|---|---|
| `id` | text (PK) | Identifiant aléatoire, stocké dans le cookie. |
| `accountId` | uuid (FK) | — |
| `expiresAt` | timestamptz | Expiration. |
| `createdAt` | timestamptz | — |

### Match (partie terminée)
| Champ | Type | Description |
|---|---|---|
| `id` | uuid (PK) | — |
| `gameId` | text | Identifiant du jeu. |
| `gameVersion` | text | Version du jeu. |
| `startedAt`, `endedAt` | timestamptz | — |
| `playerCount` | int | Nombre total de joueurs (invités compris). |

### MatchResult (résultat d'un joueur avec compte)
| Champ | Type | Description |
|---|---|---|
| `matchId` | uuid (FK) | — |
| `accountId` | uuid (FK) | — |
| `score` | int | Score final. |
| `rank` | int | Place au classement de la partie. |

Clé primaire : (`matchId`, `accountId`). Les invités n'ont pas de ligne : on ne garde aucune donnée sur eux.

### Achievement (succès défini par un jeu)
| Champ | Type | Description |
|---|---|---|
| `gameId` | text | — |
| `achievementId` | text | Identifiant dans le manifeste. |
| `name`, `description` | jsonb `{ fr, en }` | Textes affichés. |

Clé primaire : (`gameId`, `achievementId`).

### AccountAchievement
| Champ | Type | Description |
|---|---|---|
| `accountId` | uuid (FK) | — |
| `gameId`, `achievementId` | text (FK) | — |
| `unlockedAt` | timestamptz | — |

### FavoriteGame
| Champ | Type | Description |
|---|---|---|
| `accountId` | uuid (FK) | — |
| `gameId` | text | — |

## 5. Données calculées (pas stockées)
- **Statistiques** d'un compte : nombre de parties, victoires, jeu le plus joué. Calculées à partir de `MatchResult`.
- **Classement par jeu** : meilleur score de chaque compte pour un jeu. Calculé à partir de `MatchResult` (vue SQL si nécessaire).

## 6. Suppression
La suppression d'un compte supprime en cascade : sessions, résultats, succès, favoris. Les lignes `Match` restent (sans lien vers le compte).
