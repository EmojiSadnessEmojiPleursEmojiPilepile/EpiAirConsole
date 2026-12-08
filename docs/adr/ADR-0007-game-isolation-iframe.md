# ADR-0007 — Isolation des jeux

Retour à l'[index des ADR](README.md)

## Statut
Accepté

## Contexte
Le sujet exige (section 02-F) : « un jeu qui plante ou se bloque est arrêté, et les joueurs reviennent à l'écran d'accueil sans perdre le salon ».

Un développeur extérieur doit pouvoir créer un jeu sans toucher au code de la plateforme (section 02-E). Le code d'un jeu n'est donc pas de confiance.

Les jeux utilisent des bibliothèques de rendu (Phaser, PixiJS, Three.js) qui ont besoin du DOM et d'un canvas.

## Options étudiées

### Option A — iframe avec l'attribut `sandbox` + `postMessage`
La console charge le jeu dans une iframe. Le SDK écran parle à la console par `postMessage`. La console relaie vers le serveur.
- **Avantages :** isolation forte par le navigateur ; un plantage reste dans l'iframe ; la console peut supprimer l'iframe à tout moment ; le jeu garde un DOM complet.
- **Inconvénients :** la communication est asynchrone ; il faut un protocole console ↔ jeu en plus ; l'accès au plein écran et à l'audio demande des permissions explicites (`allow`).

### Option B — Chargement du jeu comme module dans la page de la console
- **Avantages :** simple ; aucune couche de communication.
- **Inconvénients :** une boucle infinie bloque toute la console ; un jeu peut modifier l'interface de la plateforme. Contraire au sujet.

### Option C — Web Worker + OffscreenCanvas
- **Avantages :** isolation du calcul.
- **Inconvénients :** pas de DOM ; beaucoup de bibliothèques de jeu ne le supportent pas bien ; un jeu jouable sans la vue a besoin du DOM pour le lecteur d'écran.

## Décision
Chaque jeu tourne dans une **iframe sandbox** et communique avec la console par `postMessage` (option A).

Détection d'un jeu bloqué :
1. La console envoie un `ping` au jeu toutes les 2 s.
2. Le SDK écran répond `pong` depuis la boucle principale du jeu.
3. Sans réponse pendant 6 s, ou après une erreur non gérée remontée par le SDK, la console supprime l'iframe.
4. La console revient à l'écran d'attente du salon. Les joueurs restent connectés.

Les valeurs (2 s, 6 s) sont à ajuster après les premiers tests.

> [!NOTE]
> **Point 3 précisé par l'ADR-0019**
>
> Une erreur non gérée n'arrête plus le jeu : elle est seulement journalisée. La console arrête le jeu s'il est bloqué ou s'il envoie `match:crashed` ([ADR-0019](ADR-0019-game-console-protocol.md)).

## Conséquences

### Positives
- Exigence d'isolation couverte.
- Le contrat SDK ↔ console est explicite et testable.

### Négatives et compromis
- Le SDK écran est asynchrone (promesses et événements).
- Attributs à régler avec soin : `sandbox="allow-scripts"` sans `allow-same-origin` si possible, `allow="fullscreen; autoplay"`.

## Notes de mise en œuvre
- Les jeux sont servis depuis un chemin dédié (`/games/<id>/`).
- La console vérifie la source de chaque message `postMessage` (`event.source` doit être l'iframe du jeu). Sans `allow-same-origin`, l'origine du jeu est `null` : la vérification par origine seule ne suffit pas.
- Test de bout en bout : un jeu de test qui entre dans une boucle infinie. La console doit revenir à l'écran d'attente sans perdre le salon.

## Documents liés
- [Manettes et SDK](../architecture/CONTROLLERS_AND_SDK.md)
- [ADR-0008 — Répartition de l'autorité](ADR-0008-authority-split.md)
- [ADR-0019 — Protocole jeu ↔ console](ADR-0019-game-console-protocol.md)
