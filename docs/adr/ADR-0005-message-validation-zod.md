# ADR-0005 — Format et validation des messages

Retour à l'[index des ADR](README.md)

## Statut
Accepté

## Contexte
Le serveur fait autorité : il valide les actions des joueurs pour empêcher la triche par un client modifié (section 03-B). Les tests doivent couvrir la validation des actions côté serveur.

Les messages circulent entre quatre parties : la console, la manette, le serveur et le jeu (via le SDK). Si chaque partie a sa propre définition d'un message, les erreurs apparaissent à l'exécution.

## Options étudiées

### Option A — JSON + schémas Zod partagés
Un paquet `protocol` définit chaque message avec Zod. Les types TypeScript sont déduits des schémas.
- **Avantages :** une seule source de vérité ; validation à l'exécution côté serveur ; types à la compilation côté clients ; messages d'erreur lisibles ; facile à tester.
- **Inconvénients :** coût de validation sur chaque message (faible pour notre volume).

### Option B — JSON + JSON Schema (Ajv)
- **Avantages :** standard indépendant du langage ; très rapide.
- **Inconvénients :** les types TypeScript demandent un outil de génération en plus ; schémas plus verbeux.

### Option C — Format binaire (MessagePack, Protocol Buffers)
- **Avantages :** messages plus petits.
- **Inconvénients :** illisible dans le journal du mode développeur ; outils en plus ; gain inutile pour 8 joueurs en réseau local.

### Option D — Types TypeScript seuls, sans validation à l'exécution
- **Inconvénients :** un client modifié envoie ce qu'il veut. Contraire à la section 03-B. Écartée.

## Décision
Les messages sont en **JSON**, définis et validés par des **schémas Zod** dans un paquet partagé `packages/protocol` (option A).

## Conséquences

### Positives
- Le serveur refuse tout message mal formé avant la logique métier.
- Le journal des messages du mode développeur reste lisible.
- Le manifeste des jeux est validé avec le même outil.

### Négatives et compromis
- Zod devient une dépendance du SDK, donc des jeux externes.

## Notes de mise en œuvre
- Chaque message a une enveloppe commune (`type`, `v` pour la version du protocole, `payload`). Détail dans le [protocole temps réel](../architecture/REALTIME_PROTOCOL.md).
- Le serveur valide chaque message entrant. Un message invalide est refusé, compté pour la limitation de débit et journalisé.
- Les entrées de manette à haute fréquence (joystick) utilisent un format court mais restent validées.
- Un test unitaire par schéma : un cas valide, des cas invalides.

## Documents liés
- [Protocole temps réel](../architecture/REALTIME_PROTOCOL.md)
- [Sécurité](../architecture/SECURITY.md)
- [ADR-0008 — Répartition de l'autorité](ADR-0008-authority-split.md)
