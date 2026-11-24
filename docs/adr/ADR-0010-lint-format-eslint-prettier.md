# ADR-0010 — Linter et formateur : ESLint et Prettier

Retour à l'[index des ADR](README.md)

## Statut
Accepté

## Contexte
Le sujet exige un linter et un formateur « appliqués automatiquement (pre-commit ou CI) » et une convention de commits commune (section 03-B). Le format de commit de l'équipe est défini dans l'[ADR-0013](ADR-0013-commit-convention-gitmoji.md).

## Options étudiées

### Linter et formateur
| Option | Avantages | Inconvénients |
|---|---|---|
| **ESLint (config « flat ») + typescript-eslint + eslint-plugin-vue + eslint-plugin-vuejs-accessibility, et Prettier** | Standard du marché ; règles Vue et accessibilité disponibles ; l'équipe connaît (ancien projet) | Deux outils à configurer |
| Biome | Un seul outil, très rapide | Support de Vue encore partiel ; pas de règles d'accessibilité Vue |
| ESLint seul (règles de style) | Un seul outil | Les règles de style d'ESLint sont dépréciées au profit d'un formateur |

### Moment d'application
| Option | Avantages | Inconvénients |
|---|---|---|
| Hooks Git (Husky, lint-staged, commitlint) | Erreurs vues avant le commit | Trois outils en plus ; contournables |
| **CI seule** | Aucun outil en plus ; impossible à contourner (contrôle obligatoire) | Erreurs vues au moment de la PR |

## Décision
La qualité du code repose **uniquement sur ESLint et Prettier**.
- ESLint (config « flat ») avec typescript-eslint, eslint-plugin-vue et eslint-plugin-vuejs-accessibility.
- Prettier pour la mise en forme.
- Application automatique **dans la CI**, à chaque PR (contrôles obligatoires). Le sujet accepte « pre-commit ou CI ».
- Aucun hook Git (pas de Husky, lint-staged ni commitlint).
- Le format des commits est vérifié en revue de PR.

## Conséquences

### Positives
- Deux outils seulement : configuration simple, rien à installer en plus pour un nouvel arrivant.
- Les règles d'accessibilité Vue trouvent tôt les erreurs simples (image sans texte alternatif, bouton sans nom).

### Négatives et compromis
- Une erreur de lint ou de format est découverte à la PR, pas au commit. Pour l'éviter, chaque membre active ESLint et Prettier dans son éditeur (format à l'enregistrement).
- Un commit hors format n'est pas bloqué automatiquement : le relecteur le signale.

## Notes de mise en œuvre
- Scripts : `lint`, `lint:fix`, `format`, `format:check`, `typecheck` (`vue-tsc --noEmit` et `tsc --noEmit`).
- Fichier `.vscode/extensions.json` (recommandations ESLint et Prettier) et `.editorconfig` dans le dépôt.
- Règles détaillées : [qualité du code](../standards/CODE_QUALITY.md).

## Documents liés
- [Qualité du code](../standards/CODE_QUALITY.md)
- [Conventions Git](../standards/GIT_CONVENTIONS.md)
- [CI/CD](../operations/CI_CD.md)
