# ADR-0020 — Simulateur de manettes et mode développeur

Retour à l'[index des ADR](README.md)

## Statut
Accepté

## Contexte
Le sujet exige (section 02-E) : « Mode développeur : simulateur de manettes dans le navigateur pour tester un jeu à plusieurs sans téléphone, journal des messages échangés, mesure de la latence ».

Un nouvel arrivant doit pouvoir rejoindre un salon avec le simulateur en moins de 15 minutes (section 03-B). Le simulateur est prévu dans le Sprint 1 (`v0.1.0`).

Les manettes sont déclaratives ([ADR-0018](ADR-0018-declarative-controllers.md)). Leurs composants Vue servent à l'application manette et au simulateur. L'ADR-0018 laissait leur emplacement à fixer.

Deux questions :
1. Quelle forme donner au simulateur ?
2. Où le mode développeur est-il disponible ?

## Options étudiées

### Question 1 — Forme du simulateur

#### Option A — Composants de manette intégrés à la console
Chaque manette simulée est un client Socket.IO dans la page de la console, affiché avec les composants de la manette.
- **Avantages :** un seul écran ; chemin réel complet par le serveur.
- **Inconvénients :** la console embarque les composants de la manette, qu'il faut partager dans un paquet ; la vraie application manette n'est pas testée.

#### Option B — iframes de la vraie application manette
Le panneau du mode développeur affiche une iframe de `apps/controller` par manette simulée, en mode simulé.
- **Avantages :** le simulateur est la vraie manette ; aucun code en double ; la vraie application est testée à chaque usage ; chemin réel complet par le serveur ; les composants restent dans `apps/controller`.
- **Inconvénients :** les iframes d'une même origine partagent `sessionStorage` ; les fonctions du téléphone (vibration, plein écran, verrouillage de l'écran) sont à couper en mode simulé.

#### Option C — Faux serveur dans le navigateur
Le jeu tourne seul, avec un faux SDK.
- **Avantages :** marche sans la plateforme.
- **Inconvénients :** ne teste pas le vrai chemin ; logique en double ; mesure de latence sans valeur.

### Question 2 — Disponibilité du mode développeur

#### Option A — En développement seulement
- **Avantages :** aucune surface en plus en production.
- **Inconvénients :** pas de démo sur la console en ligne ; un développeur extérieur doit lancer toute la plateforme chez lui.

#### Option B — Partout, activé à la demande
- **Avantages :** démo possible devant le jury ; utile pour tester un jeu sur la console en ligne.
- **Inconvénients :** une personne peut remplir son propre salon de manettes simulées.

## Décision

### 1. Le simulateur affiche la vraie manette dans des iframes (option B)
1. Le panneau du mode développeur de la console affiche une iframe de `apps/controller` par manette simulée.
2. L'iframe reçoit le code du salon et un numéro d'emplacement : `/controller?room=<code>&sim=<n>`. Elle rejoint le salon comme un vrai téléphone.
3. Chaque manette simulée est un vrai client Socket.IO. Ses messages passent par le serveur et sa validation.
4. En mode simulé, la manette :
   - range son jeton de session sous une clé propre à son emplacement ;
   - remplace la vibration par un retour visuel ;
   - ne demande ni plein écran, ni verrouillage de l'écran, ni verrouillage de l'orientation ;
   - remplace les capteurs par des curseurs (inclinaison).
5. Les composants Vue de rendu des manettes sont dans `apps/controller`. Cela ferme le point ouvert de l'[ADR-0018](ADR-0018-declarative-controllers.md).

### 2. Le mode développeur est disponible partout, activé à la demande (option B)
1. L'hôte active le mode développeur dans les réglages de la console.
2. Le simulateur ajoute des manettes simulées seulement au salon de cette console.
3. La limite de 8 joueurs et la limitation de débit s'appliquent aux manettes simulées comme aux autres.

> [!NOTE]
> **Point 1 précisé le 2026-12-06**
>
> Le mode développeur s'active dans les réglages de la console ou dans le menu d'hôte de la manette. Voir [actions de gestion de la console](../architecture/REALTIME_PROTOCOL.md#93-actions-de-gestion-de-la-console).

### 3. Journal et latence
- Le journal montre les deux couches : les messages Socket.IO vus par la console et les messages du port jeu ↔ console ([ADR-0019](ADR-0019-game-console-protocol.md)).
- Avec une manette simulée, la latence est exacte : la manette et la console ont la même horloge. Elle va de l'appui jusqu'à la remise de `player:input` au jeu.
- Avec un vrai téléphone, la latence est estimée par la méthode du [protocole temps réel](../architecture/REALTIME_PROTOCOL.md) (section 7).
- Le temps de rendu du jeu n'est pas compté : il dépend du jeu, pas de la plateforme.

## Conséquences

### Positives
- Le simulateur teste la vraie manette : un bug de la manette apparaît aussi dans le simulateur.
- Aucun paquet en plus pour partager les composants de la manette.
- Les tests de bout en bout peuvent utiliser le simulateur ou des pages mobiles émulées, avec le même code.
- Le mode développeur peut être montré sur la console en ligne.

### Négatives et compromis
- La console charge plusieurs fois l'application manette (une iframe par manette simulée) : plus de mémoire avec 8 manettes.
- Le mode simulé ajoute des cas dans le code de la manette.
- Sur la console en ligne, une personne peut remplir son salon de manettes simulées. Le risque est limité au salon de cette personne.

## Notes de mise en œuvre
- Les iframes de la manette ne sont pas en sandbox : elles contiennent le code de la plateforme, pas celui d'un jeu. Toutes les iframes de la manette ont la même origine, dans le même onglet : elles partagent `sessionStorage`. D'où la clé propre à chaque emplacement.
- La console affiche un badge « Simulée » à côté du pseudo d'une manette simulée.
- Le journal permet de filtrer par type et par joueur, de masquer les entrées continues (joystick, inclinaison), de faire une pause et d'exporter en JSON. Il est utilisable au clavier.
- Le parcours d'un développeur extérieur (tester son jeu sans le monorepo) dépend de la distribution du SDK. Il est traité à part.
- Tests : partie à 4 manettes simulées (PF-DEV-01) ; deux manettes simulées dans le même onglet gardent chacune leur session après un rechargement ; latence affichée pour chaque joueur (PF-DEV-03).

## Documents liés
- [Manettes et SDK](../architecture/CONTROLLERS_AND_SDK.md)
- [Protocole temps réel](../architecture/REALTIME_PROTOCOL.md)
- [ADR-0018 — Manettes déclaratives](ADR-0018-declarative-controllers.md)
- [ADR-0019 — Protocole jeu ↔ console](ADR-0019-game-console-protocol.md)
