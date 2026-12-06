# ADR-0019 — Protocole jeu ↔ console

Retour à l'[index des ADR](README.md)

## Statut
Accepté

## Contexte
Chaque jeu tourne dans une iframe `sandbox="allow-scripts"`, sans `allow-same-origin` ([ADR-0007](ADR-0007-game-isolation-iframe.md)). L'origine du jeu est donc `null`. Le code du jeu n'est pas de confiance.

Le SDK écran parle à la console par `postMessage`. La console relaie vers le serveur avec les événements `game:*` du [protocole temps réel](../architecture/REALTIME_PROTOCOL.md). Le contrat entre le jeu et la console n'était pas encore écrit.

Quatre questions restaient ouvertes :
1. Quelle primitive de communication utiliser ?
2. Le jeu attend-il une réponse à ses appels ?
3. Comment gérer les versions du protocole, alors qu'un jeu importé reste figé sur sa release ([ADR-0017](ADR-0017-external-game-import.md)) ?
4. Quand la console arrête-t-elle un jeu ?

## Options étudiées

### Question 1 — Primitive de communication
- **`postMessage` brut sur `window`.** Le plus simple. La console doit vérifier `event.source` sur chaque message, et tout script de la page peut écouter.
- **`MessageChannel`.** La console crée un canal et donne un port au jeu pendant la poignée de main. Le canal est privé ensuite. Il marche avec l'origine `null`. Il demande une étape de plus au démarrage.
- **Bibliothèque RPC (type Comlink).** Appels de fonctions « transparents ». Dépendance en plus, contrat moins visible, validation Zod plus difficile.

### Question 2 — Réponses aux appels
- **Aucune réponse.** Simple, aucune attente dans la boucle du jeu. Une erreur arrive plus tard, sans lien direct avec l'appel.
- **Une réponse à chaque appel.** Le jeu connaît chaque résultat. Plus de latence et plus de code, même pour les entrées des joueurs.
- **Mixte.** Les événements de jeu partent sans réponse. Les échanges importants attendent une réponse.

### Question 3 — Version
- **Aucune version.** Un changement du protocole casse les jeux importés sans message clair.
- **Version entière.** Le jeu envoie sa version à la poignée de main et la déclare dans son manifeste. La console accepte une liste de versions.

### Question 4 — Arrêt d'un jeu
- **Arrêt à la première erreur non gérée** (règle de l'ADR-0007). Brutal : Phaser ou PixiJS lèvent parfois des erreurs sans gravité.
- **Arrêt seulement si le jeu est bloqué ou s'il appelle `crashed`.** Les erreurs non gérées sont seulement journalisées.

## Décision

### 1. Transport : `MessageChannel`
1. Le SDK envoie `sdk:hello` à `window.parent` avec `postMessage`.
2. La console vérifie que `event.source` est son iframe. Elle crée un `MessageChannel` et envoie `sdk:welcome` au jeu, avec un des deux ports.
3. Ensuite, tous les messages passent par ce port.
4. La console valide chaque message du jeu avec un schéma Zod de `packages/protocol`.

### 2. Messages : mixte
Trois formes de message circulent sur le port :

| Forme | Format | Usage |
|---|---|---|
| Événement | `{ type, payload }` | Événements de jeu : entrées, vibration, messages privés, tours, pause |
| Requête | `{ id, type, payload }` | Échanges importants : le destinataire doit répondre |
| Réponse | `{ re, ok: true, data }` ou `{ re, ok: false, error: { code, message } }` | Réponse à la requête `id` |

Les requêtes existent dans les deux sens :
- **Jeu → console :** choisir une manette (`controller:set`), terminer la partie (`match:end`), débloquer un succès (`achievement:unlock`). La réponse arrive quand le serveur a accepté ou refusé.
- **Console → jeu :** un joueur arrive en cours de partie (`player:join`) ou revient après une coupure (`player:resume`). Le jeu répond s'il accepte le joueur et quelle manette lui donner.

Le SDK répond seul si le jeu ne gère pas une requête : il accepte le joueur et garde la manette actuelle.

L'état du salon (joueurs, hôte, options d'accessibilité) est poussé par la console et gardé en cache par le SDK. Les lectures de cet état sont synchrones.

### 3. Version : un entier
1. La version du protocole jeu ↔ console est un entier. La première version est `1`.
2. Le manifeste du jeu déclare cette version (champ `protocol`).
3. Le SDK l'envoie dans `sdk:hello`.
4. La console a une liste de versions acceptées. Sinon, elle répond `sdk:incompatible` et revient au salon.
5. Le serveur refuse l'import d'un jeu dont la version n'est pas acceptée.

### 4. Arrêt d'un jeu
Cette décision précise le point 3 de l'[ADR-0007](ADR-0007-game-isolation-iframe.md).

La console arrête le jeu seulement dans deux cas :
- le jeu ne répond plus au battement de cœur (`sdk:ping` / `sdk:pong`, valeurs de l'ADR-0007) ;
- le jeu envoie `match:crashed`.

Le SDK remonte chaque erreur non gérée (`window.onerror`, `unhandledrejection`) dans un message `sdk:log`. Le mode développeur l'affiche dans son journal. L'erreur n'arrête pas le jeu.

## Conséquences

### Positives
- Après la poignée de main, aucun autre script ne peut injecter de message dans le canal.
- Les entrées des joueurs restent rapides : aucune attente de réponse.
- Le jeu sait si sa manette, ses scores et ses succès ont été acceptés.
- Le jeu décide qui rejoint une partie en cours, et avec quelle manette.
- Un jeu importé incompatible est refusé avec un message clair.
- Une erreur sans gravité ne coupe pas une partie.

### Négatives et compromis
- Deux mécanismes à tester : les événements et les requêtes, dans les deux sens.
- Un jeu qui ne répond pas à `player:join` fait attendre le joueur jusqu'au délai de réponse.
- Un jeu en mauvais état, mais pas bloqué, continue de tourner. Le joueur hôte peut toujours arrêter la partie.
- Chaque changement incompatible du protocole demande une nouvelle version, et la console doit garder les anciennes tant que des jeux importés les utilisent.

## Notes de mise en œuvre
- Délais proposés, à ajuster après les tests :
  - réponse de la console à une requête du jeu : 5 s, puis la promesse est rejetée (`code: "timeout"`) ;
  - réponse du jeu à `player:join` : 2 s, puis le joueur attend la partie suivante ;
  - réponse du jeu à `player:resume` : 2 s, puis le joueur garde sa dernière manette ;
  - `match:ready` après le chargement : 30 s, puis retour au salon.
- Pendant le chargement, la console garde les `player:join` en attente jusqu'à `match:ready`.
- La console limite le débit des messages du jeu avant de les relayer. Les messages en trop sont ignorés et signalés par `sdk:error`. Un jeu qui inonde le canal pendant la durée du battement de cœur est traité comme bloqué.
- Le jeu ne peut jamais envoyer une entrée au nom d'un joueur : le message `player:input` va seulement de la console vers le jeu.
- Les entrées sont transmises une par une, sans regroupement. Les tests de charge vérifient ce choix (8 joueurs à 30 messages/s).
- Tests : poignée de main avec une version refusée ; requête sans réponse (délai) ; message invalide du jeu ; message d'une autre source que l'iframe ; erreur non gérée qui n'arrête pas le jeu ; `match:crashed` qui l'arrête ; jeu qui inonde le canal.

## Documents liés
- [Manettes et SDK](../architecture/CONTROLLERS_AND_SDK.md)
- [Protocole temps réel](../architecture/REALTIME_PROTOCOL.md)
- [ADR-0007 — Isolation des jeux](ADR-0007-game-isolation-iframe.md)
- [ADR-0017 — Import des jeux extérieurs](ADR-0017-external-game-import.md)
- [ADR-0018 — Manettes déclaratives](ADR-0018-declarative-controllers.md)
