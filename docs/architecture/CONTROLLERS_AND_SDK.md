# Manettes et SDK

Retour à l'[architecture](ARCHITECTURE.md)

> [!NOTE]
> **Décisions appliquées**
>
> Ce document applique l'isolation par iframe ([ADR-0007](../adr/ADR-0007-game-isolation-iframe.md)) et la répartition de l'autorité ([ADR-0008](../adr/ADR-0008-authority-split.md)). L'API montrée est une première proposition.

## 1. Objet
Ce document couvre trois rubriques de la documentation technique (sujet 03-C) :
- **Manettes** : format de description, composants, capteurs, ajout d'un composant ;
- **SDK et jeux** : architecture du SDK, isolation, cycle de vie d'une partie ;
- **Manette** (application) : connexion, rendu, capteurs, compatibilité mobile.

> [!IMPORTANT]
> **Le SDK n'est pas un moteur de jeu**
>
> Le SDK relie un jeu à la console. L'affichage, l'animation, la physique et les sons viennent d'autres bibliothèques.

## 2. Format de description d'une manette
Une disposition de manette est un objet JSON validé par Zod.

```json
{
  "id": "main",
  "orientation": "landscape",
  "components": [
    { "id": "move", "kind": "dpad", "area": "left", "axes": "horizontal", "label": { "fr": "Déplacement", "en": "Move" } },
    { "id": "aim", "kind": "touchpad", "area": "right", "label": { "fr": "Viser et tirer", "en": "Aim and shoot" } },
    { "id": "jump", "kind": "button", "area": "right-bottom", "label": { "fr": "Sauter", "en": "Jump" } }
  ]
}
```

| Champ | Rôle |
|---|---|
| `id` | Identifiant de la disposition |
| `orientation` | `portrait` ou `landscape` |
| `components[].id` | Identifiant utilisé dans les entrées (`c`) |
| `components[].kind` | Type de composant (section 3) |
| `components[].area` | Zone de la grille de placement (`left`, `right`, `center`, `top`, `bottom`, combinaisons) |
| `components[].label` | Nom accessible, en français et en anglais (obligatoire) |
| options propres au composant | Exemple : `choices` pour le choix multiple, `maxLength` pour la saisie |

## 3. Composants fournis (sujet 02-D)
| `kind` | Composant | Événements (`k`) | Données (`d`) | Accessibilité |
|---|---|---|---|---|
| `button` | Bouton | `down`, `up` | — | `<button>` ; nom accessible ; ≥ 44 × 44 px |
| `dpad` | Croix directionnelle | `down`, `up` | `"up"` \| `"down"` \| `"left"` \| `"right"` | 4 boutons nommés |
| `joystick` | Joystick virtuel | `move`, `release` | `[x, y]` entre -1 et 1 | Alternative : croix directionnelle |
| `touchpad` | Zone tactile libre | `start`, `move`, `end`, `swipe` | `[x, y]` normalisés, direction | Alternative : boutons pour chaque geste |
| `text` | Saisie de texte | `submit` | chaîne (filtrée par le serveur) | `<label>` ; clavier du système |
| `choice` | Choix multiple | `submit` | identifiant du choix | Groupe de boutons radio |
| `drawing` | Dessin au doigt | `stroke`, `submit`, `clear` | points du trait | Description textuelle facultative |
| `tilt` | Capteur d'inclinaison | `move` | `[beta, gamma]` normalisés | **Alternative tactile obligatoire** |

Composants d'affichage (sans entrée) proposés : `label` (texte), `status` (annonce `aria-live`), `cards` (liste de cartes privées).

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
  "description": { "fr": "…", "en": "…" },
  "players": { "min": 2, "max": 8 },
  "durationMinutes": { "min": 5, "max": 12 },
  "category": "real-time-action",
  "entry": "index.html",
  "controllerComponents": ["dpad", "touchpad", "button"],
  "actions": { "main": ["move", "aim", "jump"] },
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

Ajouter un jeu (aucune modification de la plateforme, PF-SDK-10) :
1. Créer `games/<id>/` avec `manifest.json` et le code du jeu.
2. Lancer `npm run dev`. La plateforme lit les manifestes et ajoute le jeu au catalogue.
3. Si le manifeste est invalide, la console affiche l'erreur en mode développeur et ignore le jeu.

## 6. API du SDK écran (proposition)
```ts
import { connect } from '@capslock/sdk-screen'

const sdk = await connect()                     // Poignée de main avec la console

sdk.players.list()                              // Joueurs : id, pseudo, avatar, couleur
sdk.on('player-joined', (player) => {})
sdk.on('player-left', (player) => {})
sdk.on('player-resumed', (player) => {})
sdk.on('host-changed', (player) => {})

sdk.on('input', (playerId, input) => {})        // Actions des manettes

sdk.controllers.set(layout)                     // Même manette pour tous
sdk.controllers.set(layout, { to: [playerId] }) // Manette d'un joueur
sdk.sendPrivate(playerId, data)                 // Message privé
sdk.vibrate(playerId, [100, 50, 100])           // Vibration (ms)

sdk.match.ready()                               // Le jeu est chargé
sdk.match.pause() / sdk.match.resume()
sdk.turns.set(playerId)                         // Service de tours
sdk.match.end([{ playerId, score, rank }])      // Fin + scores
sdk.achievements.unlock(playerId, 'first-blood')

sdk.accessibility.get(playerId)                 // Options d'un joueur
sdk.accessibility.room()                        // Options du salon (ralentissement…)
sdk.on('accessibility-changed', (playerId, options) => {})
```

Le SDK répond seul au battement de cœur de la console. Une erreur non gérée dans le jeu est remontée à la console (`game:crashed`).

## 7. Cycle de vie d'une partie
```mermaid
stateDiagram-v2
  [*] --> Lobby
  Lobby --> Loading: l'hôte lance un jeu
  Loading --> Playing: sdk.match.ready()
  Loading --> Lobby: délai de chargement dépassé
  Playing --> Paused: pause
  Paused --> Playing: reprise
  Playing --> Results: sdk.match.end()
  Playing --> Lobby: jeu bloqué ou planté
  Results --> Loading: rejouer
  Results --> Lobby: changer de jeu
```

## 8. Ajouter un composant de manette
1. Ajouter le schéma du composant dans `packages/protocol` (options, événements, données).
2. Créer le composant Vue dans `packages/sdk-controller` (nom accessible, navigation clavier, ≥ 44 × 44 px).
3. Ajouter la validation serveur des données (bornes, longueur).
4. Écrire les tests : schéma, composant, validation serveur.
5. Documenter le composant dans le guide du développeur de jeux.
