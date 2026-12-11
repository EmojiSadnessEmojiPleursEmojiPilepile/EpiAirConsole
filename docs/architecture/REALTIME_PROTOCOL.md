# Protocole temps réel

Retour à l'[architecture](ARCHITECTURE.md)

> [!NOTE]
> **Décisions appliquées**
>
> Ce document applique Socket.IO ([ADR-0004](../adr/ADR-0004-realtime-transport-socketio.md)) et Zod ([ADR-0005](../adr/ADR-0005-message-validation-zod.md)). Les noms de messages et les valeurs chiffrées sont une première version.

## 1. Objet
Le sujet demande (section 03-C, rubrique « Temps réel ») : protocole de messages, synchronisation, gestion de la latence, reconnexion, changement d'hôte.

Ce document couvre les échanges entre le serveur, la console et les manettes. Les échanges entre le jeu (iframe) et la console sont dans [Manettes et SDK](CONTROLLERS_AND_SDK.md#7-protocole-jeu--console).

## 2. Connexions
| Client | Namespace Socket.IO | Authentification |
|---|---|---|
| Console | `/console` | `consoleToken` (après `room:create`) |
| Manette | `/controller` | `sessionToken` (après `room:join`) |

Chaque salon correspond à une « room » Socket.IO. Le serveur diffuse seulement dans la room du salon.

## 3. Enveloppe
Chaque message a la même forme :

```json
{ "v": 1, "type": "room:join", "payload": { } }
```

| Champ | Rôle |
|---|---|
| `v` | Version du protocole. Le serveur refuse une version inconnue avec `error` (`code: "protocol-version"`). |
| `type` | Nom du message, `<domaine>:<action>`. |
| `payload` | Contenu, validé par le schéma Zod de ce `type`. |

Réponses aux demandes : accusé de réception Socket.IO, au format `{ "ok": true, "data": … }` ou `{ "ok": false, "error": { "code": "…", "message": "…" } }`.

## 4. Messages

### 4.1 Salon
| Type | Sens | Payload (résumé) | Remarques |
|---|---|---|---|
| `room:create` | Console → Serveur | `{ locale }` | Envoyé à l'ouverture de la console. Réponse : `{ code, consoleToken }` |
| `room:resume-console` | Console → Serveur | `{ code, consoleToken }` | Rechargement de la console |
| `room:join` | Manette → Serveur | `{ code, nickname, avatar, simulated }` | Réponse : `{ playerId, sessionToken, isHost }`. `simulated` vaut `true` pour une manette du simulateur. |
| `room:resume` | Manette → Serveur | `{ code, sessionToken }` | Reconnexion pendant le délai de grâce |
| `room:leave` | Manette → Serveur | `{}` | Départ volontaire |
| `room:kick` | Manette (hôte) → Serveur | `{ playerId }` | Hôte seulement |
| `room:transfer-host` | Manette (hôte) → Serveur | `{ playerId }` | Hôte seulement, salon à l'état `lobby`, joueur cible connecté |
| `room:dev-mode` | Console ou manette (hôte) → Serveur | `{ enabled }` | Active ou coupe le mode développeur. Hôte seulement sur la manette. Le serveur diffuse `room:state`. |
| `room:state` | Serveur → tous | `{ players, hostPlayerId, state, currentGameId, proposals, paused, devMode }` | État complet, envoyé après chaque changement. `proposals` : jeux proposés au lobby, `[{ playerId, gameId }]` (section 4.5). `paused` vaut `true` pendant une pause. `devMode` vaut `true` quand le mode développeur est actif. |
| `room:player-joined` | Serveur → tous | `{ player }` | — |
| `room:player-disconnected` | Serveur → tous | `{ playerId }` | Début du délai de grâce |
| `room:player-resumed` | Serveur → tous | `{ playerId }` | — |
| `room:player-left` | Serveur → tous | `{ playerId, reason }` | `reason` : `left`, `kicked`, `timeout` |
| `room:host-changed` | Serveur → tous | `{ hostPlayerId }` | — |
| `room:closed` | Serveur → tous | `{ reason }` | `inactive`, `console-gone` |

### 4.2 Partie
| Type | Sens | Payload (résumé) | Remarques |
|---|---|---|---|
| `game:select` | Manette (hôte) ou console → Serveur | `{ gameId }` | Hôte ou console seulement (section 9.3) |
| `game:launch` | Manette (hôte) ou console → Serveur | `{}` | Hôte ou console seulement (section 9.3) |
| `game:import` | Manette (hôte) ou console → Serveur | `{ url }` | Lien d'un dépôt GitHub. Le serveur importe la dernière release et choisit le jeu. Réponse : `{ gameId }` ; refus : `import-failed` |
| `game:load-local` | Manette (hôte) ou console → Serveur | `{ url, manifest? }` | Mode développeur seulement. Adresse locale. La manette envoie `url` seule ; la console ajoute le manifeste qu'elle a lu |
| `game:local-requested` | Serveur → console | `{ url }` | Demande de la manette de l'hôte : la console lit `manifest.json` du jeu local |
| `game:started` | Serveur → tous | `{ gameId, matchId, source, url }` | La console charge `url` dans l'iframe. `source` : `platform`, `imported` (bandeau « Jeu non vérifié ») ou `local` (bandeau « Jeu local ») |
| `game:set-controller` | Console → Serveur | `{ target, layout }` | `target` : `all` ou une liste de `playerId` |
| `controller:layout` | Serveur → manette | `{ layout }` | Nouvelle disposition |
| `game:component-state` | Console → Serveur | `{ target, component, state }` | Grise, remet ou met en avant un composant. Le serveur garde l'état dans la disposition |
| `controller:component-state` | Serveur → manette | `{ component, state }` | Nouvel état d'un composant, sans nouvelle disposition |
| `controller:input` | Manette → Serveur | `{ c, k, d }` | Format court : composant, type d'événement, données |
| `game:input` | Serveur → console | `{ playerId, c, k, d, t }` | `t` : horodatage serveur (latence) |
| `game:private` | Console → Serveur | `{ playerId, component, value }` | Met à jour un composant d'affichage d'un joueur ([ADR-0018](../adr/ADR-0018-declarative-controllers.md)) |
| `controller:private` | Serveur → une manette | `{ component, value }` | Seul le destinataire le reçoit |
| `game:haptics` | Console → Serveur | `{ playerId, pattern }` | Vibration |
| `controller:haptics` | Serveur → une manette | `{ pattern }` | Ignoré si l'option « sans vibration » est active |
| `game:turn` | Console → Serveur | `{ playerId }` | Service de tours : seul ce joueur peut agir |
| `game:pause` / `game:resume` | Manette (hôte) ou console → Serveur | `{}` | Le serveur met `paused` à jour dans `room:state` |
| `game:quit` | Manette (hôte) ou console → Serveur | `{}` | Arrête la partie ou quitte les résultats. Retour à l'état `lobby` ; le jeu choisi reste choisi |
| `game:end` | Console → Serveur | `{ results: [{ playerId, score, rank }] }` | Enregistre les scores des comptes |
| `game:achievement` | Console → Serveur | `{ playerId, achievementId }` | Comptes seulement |
| `game:crashed` | Console → Serveur | `{ reason }` | Retour à l'écran d'attente |

### 4.3 Accessibilité
| Type | Sens | Payload |
|---|---|---|
| `player:accessibility` | Manette → Serveur | `{ options }` |
| `room:accessibility` | Serveur → console | `{ playerId, options }` |

### 4.4 Latence et diagnostic
| Type | Sens | Payload |
|---|---|---|
| `net:ping` | Client → Serveur | `{ clientTime, rtt? }` (`rtt` : dernier aller-retour mesuré, en ms) |
| `net:pong` | Serveur → Client | `{ clientTime, serverTime }` |
| `net:latency` | Serveur → console | `{ playerId, rtt, serverMs }` (mode développeur seulement) |
| `error` | Serveur → Client | `{ code, message }` |

### 4.5 Lobby
| Type | Sens | Payload (résumé) | Remarques |
|---|---|---|---|
| `chat:send` | Manette → Serveur | `{ text }` | 200 caractères au plus. Refusé pendant une partie. 5 messages par joueur sur 10 secondes au plus |
| `chat:message` | Serveur → tous | `{ messageId, playerId, text, t }` | Texte déjà filtré. Le serveur ne garde pas d'historique |
| `player:profile` | Manette → Serveur | `{ color?, shape? }` | Nouvelle couleur ou nouvel avatar (forme). Refusé pendant une partie, ou si un autre joueur a déjà ce choix. Le serveur diffuse `room:state` |
| `game:propose` | Manette → Serveur | `{ gameId }` | Propose un jeu à l'hôte. `null` retire la proposition. Une proposition par joueur. Refusé pendant une partie |

Le serveur vide les propositions au lancement d'une partie. Il retire la proposition d'un joueur qui quitte le salon.

## 5. Validation par le serveur
Chaque message entrant passe ces étapes, dans l'ordre (voir [ADR-0008](../adr/ADR-0008-authority-split.md)) :
1. Limitation de débit (30 messages/s par joueur, rafale tolérée **proposée** : 10).
2. Enveloppe et version.
3. Schéma Zod du `type`.
4. Droits : session valide, joueur non exclu, rôle hôte si nécessaire, rôle console si nécessaire.
5. Cohérence avec l'état : salon dans le bon état ; composant présent dans la disposition actuelle du joueur et non grisé ; c'est son tour si le service de tours est actif ; pour `game:set-controller`, chaque type de composant est déclaré dans `controllerComponents` du manifeste.
6. Filtrage des textes (pseudos, saisies de texte, messages du chat).

Un message refusé reçoit `error` et n'est jamais transmis.

## 6. Entrées de manette (format court)
Pour limiter la taille des messages fréquents :

| Champ | Sens | Exemple |
|---|---|---|
| `c` | Identifiant du composant dans la disposition | `"jump"` |
| `k` | Type d'événement | `"down"`, `"up"`, `"move"`, `"submit"`, `"stroke"` |
| `d` | Données | Joystick : `[x, y]` entre -1 et 1 ; texte : chaîne |

Règles :
- La manette envoie un **changement d'état**, pas un message par image.
- Joystick et capteurs : au plus **30 envois par seconde**, seulement si la valeur change de plus d'un seuil (**proposé** : 0,05).
- Dessin au doigt : traits regroupés toutes les **50 ms (proposé)**.

## 7. Mesure de la latence
1. Chaque client envoie `net:ping` toutes les 2 s et calcule l'aller-retour (RTT). Le ping suivant porte ce RTT (`rtt`).
   En mode développeur, le serveur transmet à la console le RTT de chaque manette dans `net:latency`, avec `serverMs` : le temps de traitement de la dernière entrée de ce joueur (de la réception de `controller:input` à l'émission de `game:input`).
2. Le décalage d'horloge client ↔ serveur est estimé à partir du RTT.
3. Latence affichée en mode développeur = demi-RTT manette + demi-RTT console + temps de traitement serveur (différence entre réception et émission).
4. Option de mesure de bout en bout : la console renvoie un accusé avec l'horodatage de l'image où l'action a été affichée.

Objectif : < 100 ms en réseau local ([NF-PERF-01](../scope/PLATFORM_REQUIREMENTS.md#5-exigences-non-fonctionnelles)).

## 8. Reconnexion
```mermaid
stateDiagram-v2
  [*] --> Connected
  Connected --> Disconnected: coupure réseau / veille
  Disconnected --> Connected: room:resume (jeton valide, délai non dépassé)
  Disconnected --> Left: délai de grâce dépassé
  Connected --> Left: room:leave / room:kick
  Left --> [*]
```

- Côté transport : Socket.IO reconnecte la socket et tente la récupération d'état.
- Côté plateforme : si la récupération échoue, la manette envoie `room:resume` avec son `sessionToken`.
- Le jeton est dans `sessionStorage` : il survit à une mise en veille et à un rechargement de l'onglet.
- La manette écoute `visibilitychange` : au retour au premier plan, elle vérifie sa connexion tout de suite.
- Délai de grâce **proposé** : 120 s.

## 9. Changement d'hôte
La console crée le salon à son ouverture. Le premier joueur qui rejoint le salon (QR code ou code) devient l'hôte.

### 9.1 Transfert par l'hôte
1. Dans le salon, l'hôte choisit un autre joueur connecté.
2. La manette envoie `room:transfer-host`.
3. Le serveur envoie `room:host-changed` à tous.

Le transfert est possible seulement à l'état `lobby`, pas pendant une partie.

### 9.2 Changement automatique
1. L'hôte quitte, est exclu, ou reste déconnecté plus longtemps que le délai d'hôte (**proposé** : 10 s).
2. Le serveur choisit le joueur connecté avec le plus petit `joinOrder`.
3. Le serveur envoie `room:host-changed` à tous.
4. Le nouvel hôte voit les commandes d'hôte sur sa manette.
5. Si aucun joueur n'est connecté, le salon attend ; il se ferme après le délai d'inactivité.

Le délai d'hôte évite qu'une veille de 3 s fasse perdre le rôle. Il est plus court que le délai de grâce : le salon n'attend pas 2 minutes un hôte absent. Un ancien hôte qui revient pendant le délai de grâce garde sa place, mais pas le rôle d'hôte.

### 9.3 Actions de gestion de la console
Chaque action de gestion de la console est possible à deux endroits : sur l'écran de la console et sur la manette de l'hôte. Exemples : choix du jeu, lancement, pause, mode développeur, chargement d'un jeu local, import d'un jeu extérieur.

Sur la manette, ces actions sont dans le menu d'hôte. Seul l'hôte voit ce menu ; il suit `room:host-changed`.

| Action | Message | État du salon |
|---|---|---|
| Choisir le jeu, changer de jeu | `game:select` | `lobby` ou `results` |
| Lancer la partie, rejouer | `game:launch` | `lobby` ou `results`, jeu choisi |
| Mettre en pause, reprendre | `game:pause`, `game:resume` | `in-game` |
| Quitter la partie (avec confirmation), retour au lobby | `game:quit` | `in-game` ou `results` |
| Activer le mode développeur | `room:dev-mode` | Tous |
| Importer un jeu extérieur | `game:import` | `lobby` ou `results` |
| Charger un jeu local (mode développeur) | `game:load-local` | `lobby` ou `results` |
| Donner le rôle d'hôte, exclure (manette seulement) | `room:transfer-host`, `room:kick` | `lobby` (transfert) ; tous (exclusion) |

La manette lit la liste des jeux à `GET /games/index.json` : `[{ id, name, players, source }]`, construite par le serveur à partir des manifestes. `source` vaut `imported` pour un jeu importé.

## 10. Synchronisation
- Le serveur est la source de vérité pour l'état du **salon** (`room:state`).
- Le jeu est la source de vérité pour l'état de la **partie**.
- Après une reconnexion, le serveur renvoie l'état du salon et la disposition de manette actuelle. Le jeu renvoie ce dont le joueur a besoin (par exemple sa main de cartes) par message privé.
