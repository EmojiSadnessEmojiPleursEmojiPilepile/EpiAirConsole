# Architecture

Retour à la [documentation](../README.md)

> [!NOTE]
> **Décisions appliquées**
>
> Ce document applique les ADR acceptés (voir la [section 6](#6-choix-de-stack)). Si un ADR est remplacé, mets ce document à jour.

## 1. Objet
Ce document montre les composants de CAPSLOCK, leurs responsabilités et les flux de données. Il répond à la rubrique « Architecture » de la documentation technique (sujet 03-C).

## 2. Vue d'ensemble
```mermaid
flowchart LR
  subgraph TV["Écran principal (ordinateur / TV)"]
    CON["Console<br/>Vue 3"]
    subgraph IFR["iframe sandbox"]
      GAME["Jeu<br/>Phaser / Vue / …"]
      SDKS["SDK écran"]
    end
  end
  subgraph PHONES["Téléphones (1 à 8)"]
    CTL["Manette<br/>Vue 3 + SDK manette"]
  end
  subgraph VM["VM personnelle — Docker Compose"]
    CDN["Reverse proxy HTTPS<br/>fichiers statiques : console, manette, jeux, banque d'assets"]
    SRV["Serveur temps réel<br/>Node.js + Socket.IO"]
    DB[("PostgreSQL<br/>comptes")]
    GST[("Jeux importés<br/>disque de la VM")]
  end
  GH["GitHub<br/>releases des jeux extérieurs"]

  GAME --- SDKS
  SDKS <-- postMessage --> CON
  CON <-- WebSocket --> SRV
  CTL <-- WebSocket --> SRV
  SRV --- DB
  CDN -. fichiers .-> CON
  CDN -. fichiers .-> CTL
  CDN -. jeu, banque d'assets .-> GAME
  GH -. release .-> SRV
  SRV --- GST
  GST -. fichiers .-> CDN
```

## 3. Composants
| Composant | Emplacement | Responsabilité | Ne fait pas |
|---|---|---|---|
| Console | `apps/console` | Crée le salon, affiche code + QR code, écran d'attente, catalogue, fin de partie, profils, classements, mode développeur (simulateur en iframes de la manette, journal, latence : [ADR-0020](../adr/ADR-0020-controller-simulator.md)). Charge le jeu dans une iframe et relaie ses messages. | Ne valide pas les actions des joueurs. |
| Manette | `apps/controller` | Rejoint un salon, affiche la disposition de manette demandée avec ses composants Vue, lit les capteurs, vibre, se reconnecte. Menu d'hôte : gestion de la console depuis le téléphone de l'hôte. Mode simulé pour le simulateur de la console. | Ne contient aucun code de jeu. |
| Serveur temps réel | `apps/server` | Salons en mémoire, sessions, reconnexion, changement d'hôte, fermeture des salons inactifs, validation de chaque action, limitation de débit, filtrage des textes, liste des jeux à `/games/index.json` (lue dans les manifestes), API des comptes, import des jeux extérieurs ([ADR-0017](../adr/ADR-0017-external-game-import.md)). | N'exécute pas la logique des jeux (voir [ADR-0008](../adr/ADR-0008-authority-split.md)). |
| Protocole | `packages/protocol` | Schémas Zod et types de tous les messages et du manifeste. | — |
| SDK écran | `packages/sdk-screen` | API du jeu : joueurs, actions, manettes, messages privés, vibration, partie, tours, scores, succès, options d'accessibilité. Répond au battement de cœur. Servi par la console à `/sdk/v<protocole>/sdk-screen.js` ([ADR-0021](../adr/ADR-0021-sdk-distribution.md)). | N'est pas un moteur de jeu. N'est pas publié sur npm. |
| SDK manette | `packages/sdk-controller` | API publique de description des manettes : types, fonctions d'aide, format des messages privés, motifs de vibration ([ADR-0018](../adr/ADR-0018-declarative-controllers.md)). Servi par la console à `/sdk/v<protocole>/sdk-controller.js`. | Ne dépend d'aucun framework. Ne contient pas le rendu des composants. |
| UI partagée | `packages/ui` | Jetons de design, composants communs (boutons, champs, avatars). | — |
| Banque d'assets | `packages/assets` | Assets partagés sous licence libre, décrits dans `assets.json` (auteur, source, licence). Servie par la console à `/assets/bank/` ([ADR-0016](../adr/ADR-0016-shared-asset-bank.md)). | N'accepte aucun asset sans licence libre. |
| Jeux | `games/<id>`, ou dépôt extérieur importé | Logique et rendu de chaque jeu ; manifeste ; assets propres au jeu et leurs crédits. | N'importent rien de la plateforme sauf le SDK. Accèdent à la banque d'assets par le SDK. |
| Robots de charge | `tools/load-test` | Simulent des salons et des joueurs. | — |
| Base de données | PostgreSQL | Comptes, parties terminées, scores, succès, favoris. | Ne stocke ni salons ni invités. |

## 4. Flux principaux

### 4.1 Créer un salon et rejoindre
```mermaid
sequenceDiagram
  participant C as Console
  participant S as Serveur
  participant M as Manette
  Note over C: Ouverture de la console
  C->>S: room:create
  S-->>C: accusé { code, consoleToken }
  Note over C: Affiche code + QR code
  M->>S: room:join (code, pseudo, avatar)
  S->>S: Valide code, capacité, filtre le pseudo
  S-->>M: accusé { playerId, sessionToken, isHost }
  S-->>C: room:player-joined
```

### 4.2 Action d'un joueur pendant une partie
```mermaid
sequenceDiagram
  participant M as Manette
  participant S as Serveur
  participant C as Console
  participant J as Jeu (iframe)
  M->>S: controller:input
  S->>S: Valide (session, schéma, disposition, bornes, tour, débit)
  S-->>C: game:input (joueur, action)
  C->>J: postMessage
  J->>J: Met à jour la partie
  J->>C: postMessage (ex. vibrer joueur 2)
  C->>S: game:haptics
  S-->>M: controller:haptics (joueur 2 seulement)
```

### 4.3 Reconnexion
1. Le téléphone garde le jeton de session dans `sessionStorage`.
2. À la reconnexion, la manette envoie `room:resume` avec ce jeton.
3. Si le délai de grâce n'est pas fini, le serveur rend la place (même identifiant de joueur, même pseudo, même score).
4. Le serveur renvoie la disposition de manette actuelle et prévient la console (`room:player-resumed`).
5. Le jeu reçoit l'événement via le SDK et remet le joueur en jeu selon ses règles.

Détail : [protocole temps réel](REALTIME_PROTOCOL.md).

### 4.4 Jeu bloqué
La console envoie un battement de cœur au jeu. Sans réponse, elle supprime l'iframe et revient à l'écran d'attente. Le salon et les connexions restent intacts ([ADR-0007](../adr/ADR-0007-game-isolation-iframe.md)).

### 4.5 Import d'un jeu extérieur
```mermaid
sequenceDiagram
  participant C as Console ou manette de l'hôte
  participant S as Serveur
  participant G as GitHub
  C->>S: Lien du dépôt
  S->>G: Demande la release
  G-->>S: Archive du jeu construit
  S->>S: Vérifie (taille, chemins, manifeste, crédits)
  S->>S: Stocke la version de la release
  S-->>C: Jeu ajouté, marqué « Jeu non vérifié »
```

Le serveur sert le jeu importé avec une CSP stricte (`connect-src 'none'`). Détail : [ADR-0017](../adr/ADR-0017-external-game-import.md).

## 5. État et données
| Donnée | Où | Durée de vie |
|---|---|---|
| Salons, joueurs, sessions | Mémoire du serveur | Jusqu'à la fermeture du salon |
| État de la partie | Jeu (console) | Jusqu'à la fin de la partie |
| Comptes, historique, scores, succès | PostgreSQL | Jusqu'à la suppression du compte |
| Préférences d'accessibilité d'un invité | `localStorage` du téléphone | Sur l'appareil |
| Jeton de session | `sessionStorage` du téléphone | Onglet ouvert |
| Jeux importés | Disque de la VM | Jusqu'à leur suppression (durée à définir) |

Détail : [modèle de données](DATA_MODEL.md).

## 6. Choix de stack
| Couche | Choix | ADR | Statut |
|---|---|---|---|
| Front-end | Vite, Vue 3, TypeScript | [0002](../adr/ADR-0002-frontend-vite-vue-typescript.md) | ✅ |
| Serveur | Node.js LTS + TypeScript | [0003](../adr/ADR-0003-server-runtime-nodejs.md) | ✅ |
| Temps réel | Socket.IO | [0004](../adr/ADR-0004-realtime-transport-socketio.md) | ✅ |
| Messages | JSON + Zod | [0005](../adr/ADR-0005-message-validation-zod.md) | ✅ |
| Dépôt | Monorepo, workspaces npm | [0006](../adr/ADR-0006-monorepo-npm-workspaces.md) | ✅ |
| Isolation | iframe sandbox | [0007](../adr/ADR-0007-game-isolation-iframe.md) | ✅ |
| Autorité | Validation de plateforme sur le serveur | [0008](../adr/ADR-0008-authority-split.md) | ✅ |
| Tests | Vitest, Playwright, robots maison | [0009](../adr/ADR-0009-test-tools-vitest-playwright.md) | ✅ |
| Qualité | ESLint, Prettier (en CI) | [0010](../adr/ADR-0010-lint-format-eslint-prettier.md) | ✅ |
| Hébergement | VM personnelle, Docker Compose, reverse proxy HTTPS | [0011](../adr/ADR-0011-hosting-continuous-deployment.md) | ✅ |
| Base | PostgreSQL + Prisma, sur la VM | [0012](../adr/ADR-0012-database-postgresql.md) | ✅ |
| Assets | Banque partagée servie par la console, accès par le SDK | [0016](../adr/ADR-0016-shared-asset-bank.md) | ✅ |
| Jeux extérieurs | Import par le serveur depuis une release GitHub | [0017](../adr/ADR-0017-external-game-import.md) | ✅ |
| Manettes | Déclaratives, affichées par la plateforme | [0018](../adr/ADR-0018-declarative-controllers.md) | ✅ |
| Jeu ↔ console | `MessageChannel`, événements et requêtes | [0019](../adr/ADR-0019-game-console-protocol.md) | ✅ |
| Mode développeur | Vraie manette dans des iframes, disponible partout | [0020](../adr/ADR-0020-controller-simulator.md) | ✅ |
| Distribution du SDK | Servi par la console à `/sdk/v<protocole>/` | [0021](../adr/ADR-0021-sdk-distribution.md) | ✅ |

## 7. Développement local
1. `npm install` (une seule fois).
2. `docker compose up -d` (PostgreSQL local, seulement pour les comptes).
3. `npm run dev` : lance le serveur, la console et la manette.
4. Ouvrir la console, activer le mode développeur, ajouter des manettes simulées.
5. Pour un vrai téléphone : le serveur de développement écoute sur l'adresse du réseau local ; la console affiche un QR code avec cette adresse.
6. Les capteurs de mouvement sur iOS exigent HTTPS. En développement, le serveur Vite utilise un certificat local (par exemple le plugin `@vitejs/plugin-basic-ssl`) ; le téléphone accepte l'avertissement une fois.
