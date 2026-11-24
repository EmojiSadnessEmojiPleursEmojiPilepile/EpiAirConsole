# ADR-0004 — Transport temps réel

Retour à l'[index des ADR](README.md) · Benchmark : [benchmark du back-end](../benchmarks/BACKEND_BENCHMARK.md)

## Statut
Accepté

## Contexte
Le sujet demande un « serveur temps réel (WebSocket, WebRTC ou équivalent) » (section 02-C), avec :
- une latence inférieure à 100 ms entre l'appui sur la manette et la réaction à l'écran, en réseau local ;
- la reconnexion d'un téléphone mis en veille ou passé en arrière-plan (section 02-H) ;
- le changement d'hôte ;
- la compatibilité Safari (iOS) et Chrome (Android).

Le serveur utilise Node.js ([ADR-0003](ADR-0003-server-runtime-nodejs.md)).

## Options étudiées

### Option A — Socket.IO
Bibliothèque au-dessus de WebSocket, avec un repli en HTTP long-polling.
- **Avantages :** reconnexion automatique côté client ; « salles » intégrées (diffusion à un salon) ; accusés de réception ; « connection state recovery » (restaure l'identifiant, les salles et les paquets manqués après une coupure courte, 2 minutes par défaut) ; très documenté.
- **Inconvénients :** protocole propre à Socket.IO (le client doit utiliser `socket.io-client`) ; un peu plus d'octets par message qu'un WebSocket brut ; la récupération d'état ne garantit pas la livraison : la plateforme garde sa propre logique de reprise.

### Option B — WebSocket brut (bibliothèque `ws`)
- **Avantages :** contrôle total ; protocole simple à documenter ; aucun surcoût.
- **Inconvénients :** l'équipe écrit elle-même le battement de cœur (heartbeat), la reconnexion avec délai progressif, les accusés de réception et la diffusion par salon. Plus de code à tester, plus de risques.

### Option C — Colyseus (framework de serveur de jeu)
- **Avantages :** salons, synchronisation d'état et reconnexion fournis.
- **Inconvénients :** cache le cœur du sujet (le jury évalue la plateforme que l'équipe construit) ; impose son modèle d'état ; difficile à expliquer en entier en soutenance.

### Option D — WebRTC (canaux de données pair à pair)
- **Avantages :** latence minimale en réseau local, pas de passage par le serveur pour les données.
- **Inconvénients :** demande quand même un serveur de signalisation ; NAT et pare-feux compliquent la connexion ; le serveur ne voit plus les actions, donc il ne peut plus faire autorité (section 03-B).

## Décision
La plateforme utilise **Socket.IO** (option A). Le transport WebSocket est prioritaire ; le repli long-polling reste actif pour les réseaux qui bloquent WebSocket.

Raison principale : la reconnexion sur mobile est le point le plus fragile du sujet. Socket.IO la gère au niveau transport. L'équipe garde la logique métier : le jeton de session du joueur, la place dans le salon, le changement d'hôte. Le temps économisé va au SDK, aux jeux et à l'accessibilité.

## Conséquences

### Positives
- Reconnexion et diffusion par salon disponibles dès le début.
- Le simulateur de manettes et les robots de charge utilisent le même client.

### Négatives et compromis
- La plateforme dépend du protocole Socket.IO. Un développeur de jeux ne le voit pas : le SDK le cache.
- La reprise d'une place après une longue veille (au-delà de la fenêtre de récupération) reste à la charge de la plateforme (jeton de session).

## Notes de mise en œuvre
- Un « namespace » Socket.IO par rôle : `/console` et `/controller`.
- Une « room » Socket.IO par salon CAPSLOCK.
- Le détail des messages est dans le [protocole temps réel](../architecture/REALTIME_PROTOCOL.md).
- La validation des messages suit l'[ADR-0005](ADR-0005-message-validation-zod.md).

## Documents liés
- [Protocole temps réel](../architecture/REALTIME_PROTOCOL.md)
- [Benchmark du back-end](../benchmarks/BACKEND_BENCHMARK.md)
