# Contribuer à CAPSLOCK

Ce guide explique comment proposer un changement : branches, commits, pull requests, revue, qualité et tests. Pour installer et lancer le projet, lis d'abord le [README](README.md).

## Sommaire
- [Déroulé d'une contribution](#déroulé-dune-contribution)
- [Branches](#branches)
- [Commits](#commits)
- [Pull requests](#pull-requests)
- [Revue de code](#revue-de-code)
- [Qualité du code](#qualité-du-code)
- [Tests](#tests)
- [Documentation et langue](#documentation-et-langue)
- [Interdits](#interdits)

## Déroulé d'une contribution
1. Choisis une issue dans le projet GitHub. Si l'issue n'existe pas, crée-la.
2. Assigne-toi l'issue et passe son statut à « In Progress ».
3. Mets à jour ta copie locale de `dev` :
   ```bash
   git switch dev
   git pull
   ```
4. Crée ta branche de travail depuis `dev` (voir [Branches](#branches)).
5. Écris le code et les tests dans la même branche.
6. Lance les contrôles en local (voir [Qualité du code](#qualité-du-code)).
7. Pousse ta branche et ouvre une pull request vers `dev`.
8. Demande la relecture à un autre membre de l'équipe et passe l'issue à « Awaiting Review ».
9. Corrige les remarques de la revue.
10. Après l'approbation et une CI au vert, le relecteur merge la pull request.

## Branches
| Branche | Part de | Revient dans | Règle |
|---|---|---|---|
| `main` | — | — | Version en ligne. Reçoit seulement des pull requests depuis `dev`. |
| `dev` | `main` | `main` | Branche d'intégration. Reçoit seulement des pull requests. |
| `<type>/<numéro-issue>-<description-courte>` | `dev` | `dev` | Une branche par issue. |

Exemple : `feature/12-composant-joystick`.

- Prends `<type>` dans la colonne « Type de branche » du [tableau des emojis](#correspondance-emoji-et-type-de-branche).
- Écris `<description-courte>` en français, en minuscules, sans accents, avec des tirets entre les mots.
- Pour récupérer les changements de `dev`, utilise `git merge dev`. Ne fais pas de rebase sur une branche déjà poussée.

## Commits

### Format
```text
<emoji>(<Message>)
```

Exemples :
```text
✨(Ajoute le composant joystick)
🐛(Corrige la reconnexion après la mise en veille)
🚨(Ajoute les tests du changement d'hôte)
📚(Rédige le protocole temps réel)
```

### Règles
- Message en français.
- Message court.
- Un commit par bout de code cohérent. 
- Choisis l'emoji selon le type de changement. En général, il correspond au type de la branche.
### Correspondance emoji et type de branche
| Emoji | Type de branche | Usage |
|---|---|---|
| 🎉 | `init` | Premier commit |
| 🔖 | `version` | Version, tag |
| ✨ | `feature` | Nouvelle fonction |
| 🐛 | `bugfix` | Correction de bug |
| 📇 | `metadata` | Métadonnées (`package.json`, licence, etc.) |
| 📚 | `docs` | Documentation |
| 💡 | `code-docs` | Commentaires du code |
| 🐎 | `performance` | Performance |
| 💄 | `cosmetic` | Interface, style |
| 🚨 | `tests` | Création et modification de tests |
| ⚡ | `update` | Amélioration d'une fonction existante |
| 🎨 | `format` | Mise en forme du code |
| 🔨 | `refactor` | Restructuration |
| 🔥 | `remove` | Suppression de code ou de fichiers |
| 💚 | `ci` | Correction de la CI |
| 🔒 | `security` | Sécurité |
| ⬆️ | `deps-upgrade` | Mise à jour de dépendances |
| ⬇️ | `deps-downgrade` | Retour à une version plus ancienne |
| 👕 | `lint` | Corrections du linter |
| 👽 | `translation` | Traduction |
| 📝 | `text` | Textes de l'interface |
| 🚑 | `hotfix` | Correction urgente |
| 🍎 | `macos` | Spécifique macOS |
| 🐧 | `linux` | Spécifique Linux |
| 🏁 | `windows` | Spécifique Windows |
| 🚧 | `wip` | Travail en cours |
| 👷 | `ci-build` | Pipeline de build |
| 📈 | `analytics` | Mesures, statistiques |
| ➖ | `deps-remove` | Retrait de dépendance |
| ➕ | `deps-add` | Ajout de dépendance |
| 🐳 | `docker` | Docker |
| 🔧 | `config` | Configuration |
| 📦 | `package` | Paquets |
| 🔀 | `merge` | Merge |
| ⏪ | `revert` | Annulation |
| 💥 | `breaking` | Changement incompatible |
| 👌 | `review` | Corrections après revue |
| ♿ | `accessibility` | Accessibilité |
| 🚚 | `move` | Déplacement ou renommage de fichiers |

Le projet n'utilise pas ✅ ni ✔️.

## Pull requests

### Titre
```text
<emoji>/<numéro-issue> - <description courte>
```
Exemple : `✨/12 - Ajoute le composant joystick`

### Corps
```text
closes #<numéro-issue>

<Courte description du changement>
```


## Revue de code

1. La pull request répond à l'issue, et seulement à l'issue.
2. Une autre personne que l'auteur comprend le code.
3. Les tests couvrent le cas normal et les cas d'erreur.
4. Les interfaces modifiées restent accessibles : clavier, contraste, lecteur d'écran.
5. La documentation est à jour.
6. Les commits et le titre respectent les formats de ce guide.


## Qualité du code

### Règles
- Tout le code en TypeScript, en mode `strict`. Pas de fichier `.js` à la main.
- Pas de `any`. `unknown` pour une donnée externe. 
- Toutes les données externes sont vérifiées : messages, manifestes de jeu, variables d'environnement.
- Une seule tâche à chaque fonction.
- Remplace chaque nombre « magique » par une constante nommée avec son unité, par exemple `GRACE_PERIOD_MS`.
- Aucun secret dans le code. Chaque variable d'environnement dans `.env.example`, avec une valeur factice.
- Le fichier `package-lock.json` mis à jour après chaque changement de dépendance.

### Commandes à lancer avant de pousser
| Commande | Rôle |
|---|---|
| `npm run lint` | Analyse le code (ESLint) |
| `npm run lint:fix` | Corrige automatiquement ce qu'ESLint peut corriger |
| `npm run format` | Formate le code (Prettier) |
| `npm run format:check` | Vérifie le format sans rien changer |
| `npm run typecheck` | Vérifie les types |
| `npm test` | Lance les tests unitaires et fonctionnels |
| `npm test -- <nom>` | Lance seulement les fichiers de test dont le nom contient `<nom>` |
| `npm test -- --coverage` | Lance les tests et mesure la couverture du code |
| `npm run test:watch` | Relance les tests à chaque modification du code |
| `npm run test:e2e` | Lance les tests de bout en bout |
| `npm run test:all` | Lance tous les tests en une seule commande |


## Tests
| Niveau | Outil | Emplacement |
|---|---|---|
| Unitaire | Vitest | À côté du code : `<nom>.spec.ts` |
| Fonctionnel (serveur) | Vitest | `apps/server/test/` |
| Composant | Vitest et Vue Test Utils | À côté du composant : `<nom>.spec.ts` |
| Bout en bout | Playwright | `e2e/` : `<nom>.e2e.ts` |
| Accessibilité | Playwright et axe | `e2e/a11y/` |
| Charge | Robots du projet | `tools/load-test/` |

- Mets les tests dans la même pull request que le code.
- Écris des tests déterministes. Pour les délais, utilise une horloge simulée (`vi.useFakeTimers()`).
- Rends chaque test indépendant de l'ordre d'exécution et des autres tests.
- Nomme chaque test avec une phrase en français qui décrit le comportement. Exemple : `it("donne le rôle d'hôte au joueur suivant quand l'hôte quitte")`.
- Structure chaque test en trois parties : préparer, agir, vérifier.
- Ne supprime jamais un test utile pour faire passer la CI.
- Quand un paquet reçoit ses premiers tests, ajoute son seuil de couverture de 70 % dans `vitest.config.ts`.

## Documentation et langue
- Écris en français la documentation, les commits, les issues et les pull requests.
- Écris en anglais les identifiants du code, les noms de fichiers et les types de branches.
- Range la documentation dans `docs/`, en Markdown. L'[accueil de la documentation](docs/README.md) liste tous les documents.
- Pour une décision d'architecture, écris un ADR avec le [modèle](docs/adr/ADR-0000-TEMPLATE.md) et ajoute-le à l'[index des ADR](docs/adr/README.md).
- Mets à jour la documentation dans la même pull request que le code qu'elle décrit.

## Interdits
- Pousser directement sur `main` ou sur `dev`.
- Merger une pull request avec une CI rouge.
- Merger sa propre pull request sans approbation.
- Écrire un message de commit vague, comme « update », « fix » ou « wip » seul.
- Commiter un secret, un fichier `.env`, le dossier `node_modules/`, un build ou un binaire.
- Réécrire l'historique d'une branche partagée, par exemple avec `git push --force` sur `dev` ou `main`.
