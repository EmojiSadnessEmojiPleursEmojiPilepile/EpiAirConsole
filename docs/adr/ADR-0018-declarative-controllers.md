# ADR-0018 — Manettes déclaratives

Retour à l'[index des ADR](README.md)

## Statut
Accepté

## Contexte
Le sujet décrit la manette ainsi :
- « Chaque jeu définit sa propre manette : le téléphone affiche automatiquement les commandes dont le jeu a besoin » (section 02-D).
- Les composants de manette sont « fournis par la plateforme » (section 02-D).
- Le SDK côté manette sert à la « description des manettes, messages privés, vibration » (section 02-E).
- Le navigateur du téléphone « affiche la manette décrite par le jeu en cours » (section 02-H).

Le jeu doit aussi envoyer des informations privées à un seul joueur, par exemple sa main de cartes ou son rôle secret (section 02-D).

Les manettes doivent être utilisables avec VoiceOver et TalkBack, et elles font partie de l'audit d'accessibilité (section 03-A).

La règle 3 de l'[ADR-0008](ADR-0008-authority-split.md) suppose que le serveur connaît les composants affichés sur chaque téléphone.

La question : un jeu peut-il fournir son propre code pour la manette ?

## Options étudiées

### Option A — Manettes 100 % déclaratives
Le jeu décrit la manette en JSON. L'application manette l'affiche avec les composants de la plateforme. Le SDK manette sert seulement à décrire les manettes.
- **Avantages :** l'accessibilité est garantie et auditée une seule fois ; le serveur valide chaque entrée par rapport aux composants affichés ; aucun code d'un jeu ne tourne sur les téléphones ; les capteurs et l'autorisation iOS sont gérés une seule fois ; un seul protocole `postMessage` (jeu ↔ console).
- **Inconvénients :** un besoin non prévu demande un nouveau composant de la plateforme ; les informations privées riches (main de cartes, rôle secret) demandent des composants d'affichage.

### Option B — Manette personnalisée
Le jeu fournit une page HTML de manette. Le téléphone la charge dans une iframe sandbox. Le SDK manette tourne dans cette iframe.
- **Avantages :** liberté totale pour le développeur du jeu.
- **Inconvénients :** l'accessibilité dépend de chaque jeu et ne peut pas être auditée ; la règle 3 de l'ADR-0008 ne s'applique plus ; du code non vérifié tourne sur les téléphones ; un deuxième protocole `postMessage` est nécessaire ; l'autorisation des capteurs dans une iframe est probablement plus fragile sur iOS (non vérifié).

### Option C — Hybride
L'option A par défaut, plus un composant `custom` (zone en iframe) pour les cas rares.
- **Avantages :** une solution de secours pour un besoin non prévu.
- **Inconvénients :** tous les coûts de l'option B pour un usage rare ; périmètre plus grand.

## Décision
Les manettes sont **100 % déclaratives** (option A).

1. Le jeu décrit chaque manette par une disposition JSON, validée par un schéma Zod de `packages/protocol`.
2. L'application manette affiche la disposition avec les composants de la plateforme. Aucun code de jeu ne tourne sur le téléphone.
3. `@capslock/sdk-controller` est l'API publique de description des manettes : types, fonctions d'aide pour construire une disposition, format des données privées, motifs de vibration. Il ne dépend d'aucun framework.
4. Un message privé met à jour un composant d'affichage de la manette d'un seul joueur : `{ component, value }`. Le serveur le valide comme une entrée : le composant existe dans la manette de ce joueur et la valeur respecte son schéma.
5. Si un jeu a besoin d'un composant qui n'existe pas, l'équipe ajoute ce composant au monorepo. Un développeur extérieur le demande par une issue.
6. Le jeu place chaque composant dans une grille qu'il déclare, une par orientation (`portrait`, `landscape`). Le schéma refuse un composant sans case, hors de la grille ou qui en chevauche un autre. Avec une seule grille, l'orientation est imposée.

## Conséquences

### Positives
- L'audit d'accessibilité des manettes couvre tous les jeux, y compris les jeux extérieurs.
- La règle 3 de l'ADR-0008 s'applique à toutes les entrées et à tous les messages privés.
- Les téléphones des joueurs n'exécutent que le code de la plateforme.
- Le jeu jouable sans la vue profite de composants déjà compatibles avec les lecteurs d'écran.

### Négatives et compromis
- Les jeux sont limités aux composants de la plateforme.
- Chaque nouveau composant passe par une PR de la plateforme.
- Un jeu extérieur qui utilise un composant récent ne marche que sur une version récente de la plateforme. La gestion des versions du SDK est à traiter.

## Notes de mise en œuvre
- Composants d'affichage proposés pour les informations privées : `label`, `status`, `cards`. La liste s'agrandit selon les besoins des jeux.
- Les composants Vue de rendu servent à l'application manette et au simulateur du mode développeur (section 02-E). Leur emplacement est à fixer.

> [!NOTE]
> **Point fixé par l'ADR-0020**
>
> Les composants Vue de rendu sont dans `apps/controller`. Le simulateur affiche la vraie manette dans des iframes ([ADR-0020](ADR-0020-controller-simulator.md)).
- L'option C reste une évolution possible après la version 1, dans un nouvel ADR.
- Amendement du 2026-12-09 : les grilles `portrait` et `landscape` remplacent la zone `area` et le champ `orientation` (point 6). Le SDK manette donne des modèles prêts ([Manettes et SDK](../architecture/CONTROLLERS_AND_SDK.md#2-format-de-description-dune-manette)).
- Tests : un message privé vers un composant absent est refusé ; une valeur hors schéma est refusée ; les autres téléphones ne reçoivent rien.

## Documents liés
- [Manettes et SDK](../architecture/CONTROLLERS_AND_SDK.md)
- [Protocole temps réel](../architecture/REALTIME_PROTOCOL.md)
- [ADR-0007 — Isolation des jeux](ADR-0007-game-isolation-iframe.md)
- [ADR-0008 — Répartition de l'autorité](ADR-0008-authority-split.md)
