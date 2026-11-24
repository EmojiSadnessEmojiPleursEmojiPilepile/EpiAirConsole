# ADR-0006 — Structure du dépôt

Retour à l'[index des ADR](README.md)

## Statut
Accepté

## Contexte
Le projet contient plusieurs parties qui partagent du code : console, manette, serveur, SDK (écran et manette), protocole, trois jeux, outils de test de charge.

Le sujet impose :
- un nouvel arrivant opérationnel en moins de 15 minutes avec le seul README ;
- une installation en une commande ;
- des tests lancés en une seule commande ;
- des lockfiles ;
- « ajouter un jeu au catalogue ne demande aucune modification de la plateforme » (section 02-E).

## Options étudiées

### Option A — Monorepo avec les workspaces npm
- **Avantages :** aucun outil à installer en plus de Node.js ; un seul `npm install` ; un seul lockfile ; npm est déjà connu de l'équipe.
- **Inconvénients :** installation plus lente que pnpm ; npm accepte qu'un paquet utilise une dépendance qu'il ne déclare pas.

### Option B — Monorepo avec les workspaces pnpm
- **Avantages :** installation rapide ; règles strictes sur les dépendances.
- **Inconvénients :** un outil de plus à installer pour le nouvel arrivant.

### Option C — Monorepo avec Turborepo ou Nx
- **Avantages :** cache des builds et des tests.
- **Inconvénients :** configuration en plus ; inutile à cette taille.

### Option D — Plusieurs dépôts
- **Inconvénients :** le sujet attend un dépôt ; partage du code compliqué. Écartée.

## Décision
Le dépôt est un **monorepo avec les workspaces npm** (option A). Le critère des 15 minutes compte plus que la vitesse d'installation.

Arborescence :

```text
/
├── apps/
│   ├── console/          # Vue : écran principal (TV / ordinateur)
│   ├── controller/       # Vue : manette sur le téléphone
│   └── server/           # Node.js : serveur temps réel et API des comptes
├── packages/
│   ├── protocol/         # Schémas Zod et types des messages
│   ├── sdk-screen/       # SDK côté écran (utilisé par les jeux)
│   ├── sdk-controller/   # SDK côté manette : description des manettes
│   └── ui/               # Jetons de design, composants partagés
├── games/
│   ├── <id-du-jeu>/      # Un paquet par jeu, avec son manifeste
├── tools/
│   └── load-test/        # Robots pour les tests de charge
├── e2e/                  # Tests de bout en bout (Playwright)
├── docs/                 # Documentation (Markdown)
└── .github/              # CI/CD, modèles d'issue et de PR
```

## Conséquences

### Positives
- `npm install` puis `npm run dev` lancent tout le projet.
- Un jeu est un dossier de `games/` : la plateforme découvre les jeux par leur manifeste.

### Négatives et compromis
- Discipline nécessaire : chaque paquet déclare ses propres dépendances.

## Notes de mise en œuvre
- Scripts racine : `dev`, `build`, `test`, `test:e2e`, `test:all`, `lint`, `format`, `typecheck`.
- Le code actuel (`src/back`, `src/front`) est supprimé dans une PR dédiée.
- Le binaire `src/back/serv` ne doit plus être versionné.

## Documents liés
- [Architecture](../architecture/ARCHITECTURE.md)
- [Conventions de nommage](../standards/NAMING_CONVENTIONS.md)
