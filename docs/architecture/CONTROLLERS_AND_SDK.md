# Manettes et SDK

Retour à l'[architecture](ARCHITECTURE.md)

> [!NOTE]
> **Décisions appliquées**
>
> Ce document applique l'isolation par iframe ([ADR-0007](../adr/ADR-0007-game-isolation-iframe.md)), la répartition de l'autorité ([ADR-0008](../adr/ADR-0008-authority-split.md)), la banque d'assets partagée ([ADR-0016](../adr/ADR-0016-shared-asset-bank.md)), l'import des jeux extérieurs ([ADR-0017](../adr/ADR-0017-external-game-import.md)) les manettes déclaratives ([ADR-0018](../adr/ADR-0018-declarative-controllers.md)) le protocole jeu ↔ console ([ADR-0019](../adr/ADR-0019-game-console-protocol.md)), le simulateur de manettes ([ADR-0020](../adr/ADR-0020-controller-simulator.md)) et la distribution du SDK ([ADR-0021](../adr/ADR-0021-sdk-distribution.md)). L'API montrée est une première proposition.

## 1. Objet
Ce document couvre trois rubriques de la documentation technique (sujet 03-C) :
- **Manettes** : format de description, composants, capteurs, ajout d'un composant ;
- **SDK et jeux** : architecture du SDK, protocole jeu ↔ console, isolation, cycle de vie d'une partie, mode développeur ;
- **Manette** (application) : connexion, rendu, capteurs, compatibilité mobile.

> [!IMPORTANT]
> **Le SDK n'est pas un moteur de jeu**
>
> Le SDK relie un jeu à la console. L'affichage, l'animation, la physique et les sons viennent d'autres bibliothèques.

## 2. Format de description d'une manette
Une manette est déclarative ([ADR-0018](../adr/ADR-0018-declarative-controllers.md)) : le jeu la décrit, la plateforme l'affiche. Aucun code de jeu ne tourne sur le téléphone.

Une disposition de manette est un objet JSON validé par Zod. Le SDK manette (`sdk-controller.js`, section 11.1) donne les types et les fonctions d'aide pour la construire. Il ne dépend d'aucun framework.

```json
{
  "id": "main",
  "components": [
    { "id": "move", "kind": "dpad", "axes": "horizontal", "label": { "fr": "Déplacement", "en": "Move" } },
    { "id": "aim", "kind": "touchpad", "label": { "fr": "Viser et tirer", "en": "Aim and shoot" } },
    { "id": "jump", "kind": "button", "label": { "fr": "Sauter", "en": "Jump" } }
  ],
  "portrait": {
    "columns": 2,
    "rows": 3,
    "positions": {
      "aim": { "x": 0, "y": 0, "w": 2, "h": 2 },
      "move": { "x": 0, "y": 2 },
      "jump": { "x": 1, "y": 2 }
    }
  },
  "landscape": {
    "columns": 3,
    "rows": 2,
    "positions": {
      "move": { "x": 0, "y": 0, "h": 2 },
      "aim": { "x": 1, "y": 0, "h": 2 },
      "jump": { "x": 2, "y": 1 }
    }
  }
}
```

| Champ | Rôle |
|---|---|
| `id` | Identifiant de la disposition |
| `components[].id` | Identifiant utilisé dans les entrées (`c`) |
| `components[].kind` | Type de composant (section 3) |
| `components[].label` | Nom accessible, en français et en anglais (obligatoire) |
| `components[].accent` | Couleur d'un joueur, de 0 à 7 (section 3.1). Facultatif |
| `components[].state` | `normal`, `disabled` ou `highlighted` (section 3.1). Facultatif |
| options propres au composant | Exemple : `choices` pour le choix multiple, `maxLength` pour la saisie |
| `portrait`, `landscape` | Grille de placement pour chaque orientation. Le jeu en donne au moins une. |
| `columns`, `rows` | Taille de la grille : 1 à 12 cases |
| `positions.<id>` | Case du composant : `x` et `y` à partir de 0, `w` et `h` en cases (1 par défaut) |

Le schéma vérifie chaque grille. Le serveur refuse une disposition qui ne respecte pas ces règles :
- chaque composant a une seule case dans chaque grille ;
- aucune case ne sort de la grille ;
- deux composants ne se chevauchent pas ;
- la grille ne cite aucun composant inconnu.

Orientation :
- Avec les deux grilles, la manette suit l'orientation du téléphone.
- Avec une seule grille, le jeu impose cette orientation. La manette la verrouille, ou affiche « Tourne ton téléphone ».

La manette affiche la grille avec CSS Grid. L'ordre de lecture (ligne, puis colonne) donne l'ordre du focus et du lecteur d'écran. Chaque case fait au moins 44 px. Les lignes se partagent la hauteur de l'écran : en jeu, la manette ne défile pas, même avec le texte agrandi.

Le SDK manette donne des modèles prêts, avec les deux grilles :

| Modèle | Disposition |
|---|---|
| `templates.column` | Un composant par ligne |
| `templates.action` | Déplacement à gauche, 1 à 4 boutons à droite, annonce en haut |
| `templates.vote` | Question, choix, bouton de validation |
| `templates.cards` | Main de cartes et 0 à 4 boutons d'action |
| `templates.drawing` | Grande zone de dessin et bouton d'envoi |

## 3. Composants fournis (sujet 02-D)
| `kind` | Composant | Événements (`k`) | Données (`d`) | Accessibilité |
|---|---|---|---|---|
| `button` | Bouton | `down`, `up` | — | `<button>` ; nom accessible ; ≥ 44 × 44 px |
| `dpad` | Croix directionnelle | `down`, `up` | `"up"` \| `"down"` \| `"left"` \| `"right"` | 4 boutons nommés |
| `joystick` | Joystick virtuel : le manche part du point où le doigt se pose, puis suit son déplacement | `move`, `release` | `[x, y]` entre -1 et 1 | Option « Boutons à la place des gestes » : 4 flèches à toucher ; flèches toujours au clavier et au lecteur d'écran |
| `touchpad` | Zone tactile libre, qui remplit sa case | `start`, `move`, `end`, `swipe` | `[x, y]` normalisés, une des 8 directions (`up`, `down`, `left`, `right`, `up-left`, `up-right`, `down-left`, `down-right`) | Option « Boutons à la place des gestes » : 8 boutons fléchés, toucher au centre |
| `text` | Saisie de texte | `submit` | chaîne (filtrée par le serveur) | `<label>` ; clavier du système |
| `choice` | Choix multiple | `submit` | identifiant du choix | Groupe de boutons radio |
| `drawing` | Dessin au doigt | `stroke`, `submit`, `clear` | points du trait | Description textuelle facultative |
| `tilt` | Capteur d'inclinaison | `move` | `[avant/arrière, gauche/droite]` entre -1 et 1. Option `axes` : `horizontal`, `vertical` ou `both` ; l'autre axe reste à 0 | **Alternative tactile obligatoire** |
| `cards` | Cartes du joueur | `select`, `play` | identifiant de la carte | Boutons ; un appui choisit la carte, un second la joue |

Composants d'affichage (sans entrée) : `label` (texte), `status` (annonce `aria-live`), `avatar` (forme, couleur et pseudo d'un joueur). L'option `player` de `avatar` donne l'id d'un autre joueur ; sans elle, le composant montre le joueur de la manette.

Le composant `cards` reçoit la main par message privé. Chaque carte est `{ id, text, image, faceDown }` :
- de face, avec un texte, ou une image de la banque d'assets et son texte alternatif (`text`) ;
- de dos, avec `faceDown: true`.

L'option `spread` vaut `hand` (la main, par défaut) ou `single` (une carte en grand). Le jeu vérifie que la carte jouée est dans la main.

Un message privé met à jour un composant d'affichage de la manette d'un seul joueur : `{ component, value }`. Le serveur vérifie que ce composant existe dans la manette du joueur et que la valeur respecte son schéma.

### 3.1 Couleur d'accent et états
- `accent` : couleur d'un joueur, de 0 à 7. Sans `accent`, le composant prend la couleur du joueur de la manette.
- `state` : `normal`, `disabled` (grisé) ou `highlighted` (mis en avant). Le jeu le donne dans la disposition, puis le change pendant la partie sans renvoyer la manette.
- Le serveur garde l'état dans la disposition du joueur. Une manette qui se reconnecte le retrouve.
- Le serveur refuse une entrée d'un composant grisé.
- Un état ne repose jamais sur la couleur seule. Un composant grisé est estompé et entouré de tirets ; un composant mis en avant a un double contour. Le lecteur d'écran annonce l'état.

## 4. Capteurs et fonctions du navigateur mobile
| Fonction | API | iOS (Safari) | Android (Chrome) | Plan |
|---|---|---|---|---|
| Gyroscope / accéléromètre | `DeviceOrientationEvent`, `DeviceMotionEvent` | Autorisation obligatoire, demandée après un geste de l'utilisateur (`requestPermission()`) | Disponible | Écran « Autoriser les mouvements » au premier usage |
| Vibration | `navigator.vibrate()` | **Non supportée** (à vérifier sur la version actuelle) | Supportée | Retour visuel (flash doux du bord, sauf option « sans clignotement ») et sonore |
| Plein écran | Fullscreen API | Limité sur iPhone | Supporté | Inviter à « Ajouter à l'écran d'accueil » sur iOS (facultatif) |
| Écran allumé | Screen Wake Lock API | Supporté sur les versions récentes | Supporté | Demander le verrou à l'entrée dans le salon ; le reprendre après `visibilitychange` |
| Verrouillage de l'orientation | `screen.orientation.lock()` | Non supporté | Supporté en plein écran | Sur iOS : message « Tourne ton téléphone » |
| Pas de zoom ni défilement accidentel | CSS `touch-action`, `overscroll-behavior` | Supporté | Supporté | Voir [zoom et accessibilité](../standards/ACCESSIBILITY_STRATEGY.md#4-point-à-trancher--zoom-sur-la-manette) |

> [!WARNING]
> **À vérifier sur vrais téléphones**
>
> Le support des API change avec les versions d'iOS et d'Android. Fais un test sur un iPhone et un Android récents dès le Sprint 1, et note les résultats ici.

## 5. Manifeste d'un jeu
Chaque jeu a un fichier `manifest.json` à la racine de son dossier, validé par Zod.

```json
{
  "id": "demo-game",
  "name": { "fr": "Jeu de démonstration", "en": "Demo game" },
  "version": "0.1.0",
  "protocol": 1,
  "description": { "fr": "…", "en": "…" },
  "players": { "min": 2, "max": 8 },
  "durationMinutes": { "min": 5, "max": 12 },
  "category": "real-time-action",
  "entry": "index.html",
  "controllerComponents": ["dpad", "touchpad", "button"],
  "accessibility": {
    "colorblindModes": true,
    "textSize": true,
    "slowMode": true,
    "soundCaptions": true,
    "noFlashing": true,
    "noVibration": true,
    "playableWithoutSight": false
  },
  "achievements": [],
  "credits": "CREDITS.md"
}
```

Le champ `credits` est obligatoire. Il pointe vers le fichier qui crédite les assets propres au jeu (section 10).

Le champ `protocol` est obligatoire. Il donne la version du protocole jeu ↔ console utilisée par le jeu (section 7). La console refuse un jeu dont la version n'est pas dans sa liste.

Le champ `controllerComponents` est obligatoire. Il liste les types de composants (`kind`) que le jeu utilise. Le serveur refuse une disposition qui contient un autre type. Le catalogue affiche ces types, par exemple « utilise l'inclinaison ».

Le manifeste ne liste pas les identifiants des composants. Le serveur valide chaque entrée par rapport à la manette affichée chez le joueur ([ADR-0008](../adr/ADR-0008-authority-split.md), règle 3). Les manettes construites pendant la partie restent donc possibles (par exemple un vote avec un nombre de choix variable).

Ajouter un jeu du monorepo (aucune modification de la plateforme, PF-SDK-10) :
1. Créer `games/<id>/` avec `manifest.json` et le code du jeu.
2. Lancer `npm run dev`. La plateforme lit les manifestes et ajoute le jeu au catalogue.
3. Si le manifeste est invalide, la console affiche l'erreur en mode développeur et ignore le jeu.

Un jeu créé hors du monorepo est importé depuis une release GitHub (section 11.3).

## 6. API du SDK écran (proposition)
```ts
import { connect } from '/sdk/v1/sdk-screen.js'   // Servi par la console (section 11.1)

const sdk = await connect()                     // Poignée de main (section 7.1)

// État du salon, gardé en cache par le SDK : lectures synchrones
sdk.players.list()                              // Joueurs : id, pseudo, avatar, couleur
sdk.on('player-disconnected', (player) => {}) // Coupure : la manette peut revenir
sdk.on('player-left', (player) => {})
sdk.on('host-changed', (player) => {})
sdk.accessibility.get(playerId)                 // Options d'un joueur
sdk.accessibility.room()                        // Options du salon (ralentissement…)
sdk.on('accessibility-changed', (playerId, options) => {})

// Requêtes de la console : le jeu répond (sinon, le SDK accepte et garde la manette actuelle)
sdk.onPlayerJoin((player) => ({ accept: true, layout }))  // Arrivée en cours de partie
sdk.onPlayerResume((player) => ({ layout }))              // Retour après une coupure

// Événements reçus
sdk.on('input', (playerId, input) => {})        // Actions des manettes (section 6.1)
sdk.on('paused', () => {}) / sdk.on('resumed', () => {})
sdk.on('error', (error) => {})                  // Événement du jeu refusé (schéma, débit, composant absent)

// Requêtes du jeu : la promesse se résout quand le serveur accepte
await sdk.controllers.set(layout)                     // Même manette pour tous
await sdk.controllers.set(layout, { to: [playerId] }) // Manette d'un joueur
await sdk.controllers.state('jump', 'disabled')       // Grise un composant chez tous les joueurs
await sdk.match.end([{ playerId, score, rank }])      // Fin + scores
await sdk.achievements.unlock(playerId, 'first-blood')

// Événements du jeu : sans réponse
sdk.sendPrivate(playerId, { component: 'hand', value: cards }) // Met à jour un composant d'affichage
sdk.vibrate(playerId, [100, 50, 100])           // Vibration (ms)
sdk.match.ready()                               // Le jeu est chargé
sdk.match.pause() / sdk.match.resume()
sdk.match.crash('raison')                       // Demande l'arrêt du jeu
sdk.turns.set(playerId)                         // Service de tours

sdk.assets.url('bulle-verre-03')                // Adresse d'un asset de la banque partagée
```

Le SDK répond seul au battement de cœur de la console. Il remonte chaque erreur non gérée du jeu dans le journal du mode développeur, sans arrêter le jeu ([ADR-0019](../adr/ADR-0019-game-console-protocol.md)).

### 6.1 Lire les entrées
Le SDK donne deux façons de lire les entrées des joueurs :

| Façon | Pour quels jeux | Composants |
|---|---|---|
| Événements : `sdk.on('input', …)` | Tous les jeux ; surtout les jeux de soirée et au tour par tour | Tous |
| État lu à chaque image : `sdk.input` | Jeux en temps réel, avec une boucle de jeu | `button`, `dpad`, `joystick`, `touchpad`, `tilt` |

`text`, `choice` et `drawing` n'ont pas d'état : ce sont des validations. Le jeu les lit seulement par les événements.

```ts
// Au début de chaque image du jeu
sdk.input.update()                        // Applique les événements reçus depuis la dernière image

const p = sdk.input.get(playerId)
p.button('jump').held                     // Tenu maintenant
p.button('jump').pressed                  // Appuyé depuis la dernière image
p.button('jump').released                 // Relâché depuis la dernière image
p.dpad('move').left                       // Direction tenue
p.joystick('aim')                         // { x, y } entre -1 et 1 ; { 0, 0 } au repos
p.touchpad('aim')                         // { active, x, y }
p.tilt('steer')                           // { beta, gamma }
```

Règles :
- `pressed` et `released` restent vrais jusqu'à l'appel suivant de `sdk.input.update()`. Un appui et un relâchement reçus pendant la même image ne sont donc jamais perdus.
- Le SDK remet à zéro l'état d'un joueur quand il se déconnecte, quand il quitte la partie, quand sa manette change, et pendant la pause. Aucune touche ne reste bloquée.
- Les deux façons lisent les mêmes entrées. Un jeu peut utiliser les deux, par exemple l'état pour le déplacement et les événements pour un vote.
- Tests du SDK : appui et relâchement dans la même image ; remise à zéro après une déconnexion, un changement de manette et une pause ; joystick au repos après `release`.

> [!NOTE]
> **Évolution possible**
>
> Toutes les entrées passent par la plateforme. Elle pourra donc offrir plus tard une option « bascule au lieu de maintien » (un appui pour tenir, un autre pour relâcher), recommandée par les Game Accessibility Guidelines.

## 7. Protocole jeu ↔ console
Ce protocole relie l'iframe du jeu (SDK écran) à la page de la console ([ADR-0019](../adr/ADR-0019-game-console-protocol.md)). La console relaie ensuite vers le serveur avec les messages `game:*` du [protocole temps réel](REALTIME_PROTOCOL.md).

### 7.1 Poignée de main
1. La console crée l'iframe avec `sandbox="allow-scripts"`.
2. Le SDK envoie `sdk:hello` à `window.parent`, avec `postMessage`.
3. La console vérifie que `event.source` est son iframe et que la version est acceptée.
4. La console crée un `MessageChannel`. Elle envoie `sdk:welcome` au jeu, avec un des deux ports.
5. Ensuite, tous les messages passent par ce port. `connect()` se résout.
6. Le jeu charge ses ressources, choisit les manettes, puis appelle `sdk.match.ready()`.

```mermaid
sequenceDiagram
  participant J as Jeu (SDK écran)
  participant C as Console
  participant S as Serveur
  J->>C: sdk:hello { protocol, sdkVersion } (window.parent)
  alt version acceptée
    C->>J: sdk:welcome { protocol, state } + port
    J->>C: controller:set (requête, par le port)
    C->>S: game:set-controller
    S-->>C: accusé { ok: true }
    C-->>J: réponse { re, ok: true }
    J->>C: match:ready
  else version refusée
    C->>J: sdk:incompatible { supported }
    C->>C: retour au salon
  end
```

`sdk:welcome` contient l'état complet : joueurs, hôte, options d'accessibilité (salon et joueurs), langue, adresse de la banque d'assets.

### 7.2 Formes de message
| Forme | Format | Usage |
|---|---|---|
| Événement | `{ type, payload }` | Événements de jeu : aucune réponse |
| Requête | `{ id, type, payload }` | Échanges importants : le destinataire répond |
| Réponse | `{ re, ok: true, data }` ou `{ re, ok: false, error: { code, message } }` | Réponse à la requête `id` |

`id` est un entier croissant, propre à chaque émetteur. La console valide chaque message du jeu avec un schéma Zod de `packages/protocol`.

### 7.3 Messages du jeu vers la console
| Type | Forme | Payload | Relais vers le serveur |
|---|---|---|---|
| `sdk:hello` | Poignée de main | `{ protocol, sdkVersion }` | — |
| `sdk:pong` | Événement | `{}` | — |
| `sdk:log` | Événement | `{ level, message }` | — (journal du mode développeur) |
| `match:ready` | Événement | `{}` | — (la console passe en « Playing ») |
| `controller:set` | Requête | `{ target, layout }` | `game:set-controller` |
| `controller:state` | Requête | `{ target, component, state }` | `game:component-state` |
| `player:private` | Événement | `{ playerId, component, value }` | `game:private` |
| `player:haptics` | Événement | `{ playerId, pattern }` | `game:haptics` |
| `turn:set` | Événement | `{ playerId }` | `game:turn` |
| `match:pause` / `match:resume` | Événement | `{}` | `game:pause` / `game:resume` |
| `match:end` | Requête | `{ results }` | `game:end` |
| `achievement:unlock` | Requête | `{ playerId, achievementId }` | `game:achievement` |
| `match:crashed` | Événement | `{ reason }` | `game:crashed` |

### 7.4 Messages de la console vers le jeu
| Type | Forme | Payload | Origine |
|---|---|---|---|
| `sdk:welcome` | Poignée de main | `{ protocol, state }` + port | Console |
| `sdk:incompatible` | Poignée de main | `{ supported }` | Console |
| `sdk:ping` | Événement | `{}` | Console (toutes les 2 s) |
| `sdk:error` | Événement | `{ code, about, message }` | Console (événement du jeu refusé) |
| `player:input` | Événement | `{ playerId, c, k, d, t }` | `game:input` |
| `player:join` | Requête | `{ player }`, réponse `{ accept, layout }` | `room:player-joined` pendant une partie |
| `player:resume` | Requête | `{ player }`, réponse `{ layout }` | `room:player-resumed` pendant une partie |
| `player:disconnected` | Événement | `{ playerId }` | `room:player-disconnected` |
| `player:left` | Événement | `{ playerId, reason }` | `room:player-left` |
| `room:host-changed` | Événement | `{ hostPlayerId }` | `room:host-changed` |
| `accessibility:changed` | Événement | `{ playerId, options }` | `room:accessibility` |
| `match:paused` / `match:resumed` | Événement | `{}` | Pause demandée par l'hôte |

Le jeu ne peut pas envoyer une entrée au nom d'un joueur : `player:input` va seulement de la console vers le jeu.

### 7.5 Délais et limites
Valeurs proposées, à ajuster après les tests :

| Situation | Délai | Ensuite |
|---|---|---|
| Réponse de la console à une requête du jeu | 5 s | La promesse est rejetée (`code: "timeout"`). |
| Réponse du jeu à `player:join` | 2 s | Le joueur attend la partie suivante. |
| Réponse du jeu à `player:resume` | 2 s | Le joueur garde sa dernière manette. |
| `match:ready` après le chargement | 30 s | Retour au salon. |
| Battement de cœur | `sdk:ping` toutes les 2 s ; arrêt après 6 s sans `sdk:pong` | Retour au salon, sans perdre les joueurs. |
| Débit des messages du jeu | 100 messages par seconde ; arrêt après 6 s de suite au-dessus | Les messages en trop sont ignorés et signalés par `sdk:error`. |

- Pendant le chargement, la console garde les `player:join` en attente jusqu'à `match:ready`.
- La console limite le débit des messages du jeu. Les messages en trop sont ignorés et signalés par `sdk:error`. Un jeu qui inonde le canal pendant 6 s est traité comme bloqué.
- Les entrées sont transmises une par une, sans regroupement.

## 8. Cycle de vie d'une partie
```mermaid
stateDiagram-v2
  [*] --> Lobby
  Lobby --> Loading: l'hôte lance un jeu
  Loading --> Playing: sdk.match.ready()
  Loading --> Lobby: délai de chargement dépassé
  Loading --> Lobby: version refusée
  Playing --> Paused: pause
  Paused --> Playing: reprise
  Playing --> Results: sdk.match.end()
  Playing --> Lobby: jeu bloqué, arrêt demandé par le jeu ou par l'hôte
  Results --> Loading: rejouer
  Results --> Lobby: changer de jeu ou retour au lobby
```

## 9. Ajouter un composant de manette
Un jeu ne fournit pas de code pour la manette. Si un jeu a besoin d'un composant qui n'existe pas, l'équipe ajoute ce composant au monorepo. Un développeur extérieur le demande par une issue.

1. Ajouter le schéma du composant dans `packages/protocol` (options, événements, données).
2. Ajouter le type et la fonction d'aide dans `packages/sdk-controller`.
3. Créer le composant Vue de rendu dans `apps/controller` (nom accessible, navigation clavier, ≥ 44 × 44 px). Le simulateur l'utilise aussi (section 12).
4. Ajouter la validation serveur des données (bornes, longueur).
5. Écrire les tests : schéma, composant, validation serveur.
6. Documenter le composant dans le guide du développeur de jeux.

## 10. Assets des jeux
La banque d'assets partagée est dans `packages/assets/` ([ADR-0016](../adr/ADR-0016-shared-asset-bank.md)).

| Source | Emplacement | Accès | Crédits |
|---|---|---|---|
| Banque partagée | `packages/assets/`, servie par la console à `/assets/bank/` | `sdk.assets.url('<id>')` (SDK écran et SDK manette) | `assets.json` de la banque |
| Assets propres au jeu | Dossier du jeu | Chemin relatif dans le jeu | Fichier du champ `credits` du manifeste |

Règles :
- Licences acceptées : CC0, domaine public, CC BY, CC BY-SA. Les licences NC et ND sont refusées.
- Pour chaque asset : auteur, source (URL), licence et modifications (par exemple « détouré »).
- Un collage qui contient un asset CC BY-SA est publié sous CC BY-SA.
- Formats : WebP ou AVIF pour les images, SVG pour les formes simples.
- Un asset décoratif a un texte alternatif vide (`alt=""`).
- La banque envoie l'en-tête `Access-Control-Allow-Origin: *`. Un jeu sans `allow-same-origin` peut donc dessiner ses images dans un canvas ou en WebGL.

### 10.1 Adresses et identifiants
- Chaque image existe en WebP `@1x`, `@2x` et `@3x`. Les collages du fond existent en `@1x` et `@2x`.
- L'adresse d'une image est `/assets/bank/<id>@<densité>x.webp`, par exemple `/assets/bank/avatar/star-red@2x.webp`.
- `sdk.assets.url(id, densité)` donne une adresse ; `sdk.assets.srcset(id)` donne la valeur de `srcset`. Le SDK manette exporte `assetUrl` et `assetSrcset`.
- Le serveur sert la banque avec la console. En développement, les serveurs Vite relaient `/assets/bank` vers le serveur, comme `/sdk` et `/games`.
- `assets.json` liste chaque identifiant et ses densités. Il donne aussi les noms des 8 couleurs et des 10 formes, le découpage des touches et la couleur de leur texte.

### 10.2 Rendus de la manette
Les couleurs suivent l'index `color` du joueur : `red`, `amber`, `yellow`, `green`, `blue`, `violet`, `pink`, `silver`. Les formes suivent l'index `shape` : `square`, `circle`, `triangle`, `ampersand`, `cross`, `heart`, `star`, `question`, `pentagon`, `at`.

| Identifiant | Rendu |
|---|---|
| `key/rest-<couleur>`, `key/pressed-<couleur>` | Touche au repos et enfoncée, découpée en 9 zones |
| `key/touchpad-<couleur>`, `key/drawing-<couleur>` | Cadre de la zone tactile et de la zone de dessin |
| `avatar/<forme>-<couleur>` | Avatar d'un joueur |
| `card/face-<couleur>`, `card/back-<couleur>`, `card/back-rainbow` | Face et dos des cartes |
| `dpad/base-<axes>`, `dpad/<direction>-<rest|pressed>-<couleur>` | Socle de la croix et chaque flèche |
| `joystick/base`, `joystick/stick-<couleur>` | Socle et manche du joystick |
| `choice/empty`, `choice/chosen-<couleur>` | Puce de choix vide et choisie |
| `tilt/<axes>-<couleur>`, `tilt/bubble-<axes>` | Niveau à bulle et sa bulle |
| `icon/crown`, `icon/options` | Menu de l'hôte et options |
| `state/<écran>` | Écrans d'état : `replaced`, `closed`, `reconnecting`, `motion`, `orientation` |
| `background/tile`, `background/portrait`, `background/landscape` | Fond de la manette |

Règles de la manette :
- Chaque composant prend le rendu de sa couleur d'accent : au repos, enfoncé, grisé ou mis en avant.
- Le texte posé sur une touche garde un contraste d'au moins 4,5:1. `assets.json` donne la couleur du texte de chaque touche.
- Un voile nuit pourpre couvre le collage du fond. Les textes sont posés sur un panneau de verre sombre.

## 11. Jeux extérieurs
Un développeur extérieur crée son jeu dans son propre dépôt GitHub ([ADR-0017](../adr/ADR-0017-external-game-import.md)).

### 11.1 Obtenir le SDK
La console sert le SDK ([ADR-0021](../adr/ADR-0021-sdk-distribution.md)). Il n'y a pas de paquet npm.

| Fichier | Adresse |
|---|---|
| SDK écran | `/sdk/v<protocole>/sdk-screen.js` |
| SDK manette (description des manettes) | `/sdk/v<protocole>/sdk-controller.js` |
| Types | `/sdk/v<protocole>/sdk-screen.d.ts`, `/sdk/v<protocole>/sdk-controller.d.ts` |

- `<protocole>` est la version du protocole jeu ↔ console (section 7), égale au champ `protocol` du manifeste.
- Les deux modules ont le même numéro de version (semver). Ils changent avec chaque tag de la plateforme.
- Dans un même dossier, le SDK reçoit seulement des correctifs compatibles. Un correctif profite donc aussi aux jeux déjà importés.
- Le build du jeu n'inclut pas le SDK : les imports `/sdk/…` restent externes.
- Les jeux du monorepo importent le SDK par la même adresse.

### 11.2 Créer et publier un jeu extérieur
1. Créer un dépôt à partir du dépôt modèle « jeu de départ ».
2. Lancer `npm run sdk:types` pour télécharger les types du SDK.
3. Compléter `manifest.json` et le fichier de crédits.
4. Développer et tester le jeu en local (section 12.4).
5. Créer un tag de version. La GitHub Action du modèle construit le jeu et joint l'archive à la release.

Le dépôt modèle contient : le manifeste, le fichier de crédits, une configuration Vite avec un proxy (`/sdk/` vers la console choisie), le script des types et la GitHub Action de release.

Le dépôt modèle a `zod` en dépendance de développement : les types du SDK importent ceux de Zod.

### 11.3 Importer le jeu
1. Coller le lien du dépôt sur l'écran de la console ou sur la manette de l'hôte. Aucun autre joueur ne peut importer un jeu.
2. Le serveur télécharge l'archive de la release et la vérifie : taille, chemins, liens symboliques, extensions, manifeste, version du protocole, crédits.
3. Le serveur stocke le jeu dans la version de la release et le sert à `/imported-games/<id>/<version>/`.
4. La console affiche le jeu avec le bandeau « Jeu non vérifié ».

Un jeu importé est servi avec la CSP `connect-src 'none'`. Il ne communique qu'avec la console, par le SDK. Sa CSP autorise les scripts de `/sdk/`.

Format de la release : une archive `game.zip` jointe à la release, avec `manifest.json` et le fichier de crédits à la racine, et le jeu construit dans `dist/`. C'est la forme d'un jeu de `games/`.

La CSP refuse les scripts en ligne (`<script>` sans `src`) : le code du jeu est dans des fichiers `.js`. Un build Vite respecte cette règle.

## 12. Mode développeur
Le mode développeur sert à tester un jeu à plusieurs sans téléphone ([ADR-0020](../adr/ADR-0020-controller-simulator.md)). Il couvre PF-DEV-01 à PF-DEV-03.

Activer le mode développeur :
1. Ouvrir les réglages de la console, ou le menu d'hôte de la manette.
2. Activer « Mode développeur ». Il est disponible en local et sur la console en ligne.
3. Ouvrir le panneau du mode développeur sur la console.

Comme toute action de gestion de la console, l'activation est possible sur la console et sur la manette de l'hôte ([protocole temps réel](REALTIME_PROTOCOL.md#93-actions-de-gestion-de-la-console), section 9.3).

### 12.1 Simulateur de manettes
Le simulateur affiche la vraie application manette dans des iframes, une par manette simulée.

| Élément | Comportement |
|---|---|
| Ajout d'une manette | Le bouton « Ajouter une manette » ouvre `/controller/?room=<code>&sim=<n>` dans une iframe. La manette rejoint le salon de cette console. |
| Connexion | Chaque manette simulée est un vrai client Socket.IO. Ses messages passent par le serveur et sa validation. |
| Session | Le jeton de session est rangé sous une clé propre à l'emplacement `sim`. Un rechargement garde chaque joueur. |
| Capteurs | Des curseurs remplacent l'inclinaison. |
| Vibration | Un retour visuel remplace la vibration. |
| Plein écran, écran allumé, orientation | Non demandés en mode simulé. |
| Affichage sur la console | Badge « Simulée » à côté du pseudo. La manette envoie `simulated: true` dans `room:join`. |
| Limites | 8 joueurs au maximum et limitation de débit, comme pour un téléphone. |

Les composants Vue de rendu des manettes sont dans `apps/controller`. Le simulateur les utilise sans copie.

### 12.2 Journal des messages
Le journal montre deux couches :
- les messages Socket.IO vus par la console ([protocole temps réel](REALTIME_PROTOCOL.md)) ;
- les messages du port jeu ↔ console (section 7), dont `sdk:log`.

Chaque ligne donne l'heure, le sens, le joueur, le type et le contenu.

Fonctions :
- filtrer par type et par joueur ;
- masquer les entrées continues (joystick, inclinaison) ;
- mettre en pause ;
- exporter en JSON.

Le panneau est utilisable au clavier.

| Règle | Détail |
|---|---|
| Enregistrement | Seulement en mode développeur. Le journal garde les 500 derniers messages. |
| Réponses | Une réponse (ack) a sa propre ligne, avec le type de la requête et la mention « (réponse) ». |
| Joueur | `playerId`, `player.playerId` ou `target` du contenu. « Tous » pour `target: "all"`. |
| Entrées continues | `game:input` et `player:input` avec `k` à `move` ou `stroke`, et les battements de cœur (`net:ping`, `net:pong`, `sdk:ping`, `sdk:pong`). Masquées par défaut. |
| Jetons | `consoleToken` et `sessionToken` sont masqués à l'affichage et à l'export. |
| Export | Fichier `journal-<code>.json` avec les lignes affichées (filtres compris) et l'heure ISO 8601. |

### 12.3 Mesure de la latence
| Manette | Mesure | Méthode |
|---|---|---|
| Simulée | Exacte | Même horloge pour la manette et la console : de l'appui jusqu'à la remise de `player:input` au jeu. |
| Téléphone | Estimée | `net:ping` et demi-allers-retours ([protocole temps réel](REALTIME_PROTOCOL.md#7-mesure-de-la-latence), section 7). |

La latence est affichée pour chaque joueur et mise à jour en continu. Le temps de rendu du jeu n'est pas compté : il dépend du jeu, pas de la plateforme.

| Règle | Détail |
|---|---|
| Manette simulée | À chaque entrée, l'iframe envoie à la console un message `capslock:simulated-input` (`postMessage`, même origine) avec l'heure de l'appui. La console accepte seulement les iframes du simulateur. |
| Téléphone | Estimation = demi-RTT de la manette + `serverMs` + demi-RTT de la console (`net:latency`). |
| Valeur affichée | Moyenne des 10 dernières mesures. Une manette simulée est « Estimée » jusqu'à son premier appui, puis « Exacte ». |

### 12.4 Charger un jeu local
Un développeur teste son jeu en cours d'écriture, sans l'importer ([ADR-0021](../adr/ADR-0021-sdk-distribution.md)).

1. Lancer le jeu en local (`npm run dev` dans le dépôt du jeu).
2. Ouvrir la console (en local ou en ligne) et activer le mode développeur.
3. Choisir « Charger un jeu local ». Saisir l'adresse du jeu, par exemple `http://localhost:5173`.
4. Ajouter des manettes simulées.

Règles :
- Le jeu local se charge sur la console ou sur la manette de l'hôte, et seulement en mode développeur. Aucun autre joueur ne peut le charger.
- La console accepte seulement les adresses locales : `localhost`, `127.0.0.1`, `[::1]`.
- La console affiche le bandeau « Jeu local ».
- Le proxy Vite du dépôt modèle sert le SDK au jeu local depuis la console choisie.

> [!WARNING]
> **À vérifier sur les navigateurs**
>
> Les navigateurs limitent l'accès d'un site public à `localhost`. Teste le chargement depuis la console en ligne sur Chrome, Firefox et Safari. En cas de blocage, lance la plateforme en local.
