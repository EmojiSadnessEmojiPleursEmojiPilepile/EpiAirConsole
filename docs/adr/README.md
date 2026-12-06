# Architecture Decision Records (ADR)

Retour à la [documentation](../README.md)

Un ADR enregistre une décision d'architecture importante : le contexte, les options étudiées, la décision et ses conséquences. Le sujet exige ce journal dans la documentation technique (section 03-C, rubrique « Décisions »).

## Statuts
| Statut | Sens |
|---|---|
| **Proposé** | En discussion. Les options sont écrites ; la section « Décision » est vide. |
| **Accepté** | Validé par l'équipe. S'applique maintenant. |
| **Obsolète** | Ne s'applique plus, sans remplaçant. |
| **Remplacé** | Remplacé par un autre ADR (lien dans le fichier). |

## Index
| ADR | Titre | Décision | Statut |
|---|---|---|---|
| [ADR-0001](ADR-0001-record-decisions.md) | Consigner les décisions d'architecture dans des ADR | Un ADR par décision, en Markdown | ✅ Accepté |
| [ADR-0002](ADR-0002-frontend-vite-vue-typescript.md) | Front-end | Vite, Vue 3, TypeScript uniquement | ✅ Accepté |
| [ADR-0003](ADR-0003-server-runtime-nodejs.md) | Environnement d'exécution du serveur | Node.js LTS + TypeScript | ✅ Accepté |
| [ADR-0004](ADR-0004-realtime-transport-socketio.md) | Transport temps réel | Socket.IO | ✅ Accepté |
| [ADR-0005](ADR-0005-message-validation-zod.md) | Format et validation des messages | JSON + Zod partagé | ✅ Accepté |
| [ADR-0006](ADR-0006-monorepo-npm-workspaces.md) | Structure du dépôt | Monorepo, workspaces npm | ✅ Accepté |
| [ADR-0007](ADR-0007-game-isolation-iframe.md) | Isolation des jeux | iframe sandbox + battement de cœur | ✅ Accepté |
| [ADR-0008](ADR-0008-authority-split.md) | Répartition de l'autorité | Jeux sur la console, validation de plateforme sur le serveur | ✅ Accepté |
| [ADR-0009](ADR-0009-test-tools-vitest-playwright.md) | Outils de test | Vitest, Playwright, robots maison | ✅ Accepté |
| [ADR-0010](ADR-0010-lint-format-eslint-prettier.md) | Linter et formateur | ESLint et Prettier uniquement, appliqués en CI | ✅ Accepté |
| [ADR-0011](ADR-0011-hosting-continuous-deployment.md) | Hébergement et déploiement continu | VM personnelle, Docker Compose, déploiement par SSH | ✅ Accepté |
| [ADR-0012](ADR-0012-database-postgresql.md) | Base de données des comptes | PostgreSQL + Prisma, sur la VM | ✅ Accepté |
| [ADR-0013](ADR-0013-commit-convention-gitmoji.md) | Convention de commits | `<emoji>(<Message>)` | ✅ Accepté |
| [ADR-0014](ADR-0014-branching-strategy-merge-commit.md) | Branches et merge | `main` / `dev` / branches de travail, merge commit | ✅ Accepté |
| [ADR-0015](ADR-0015-repository-visibility-branch-protection.md) | Visibilité du dépôt et protection des branches | Dépôt public, rulesets sur main et dev | ✅ Accepté |
| [ADR-0016](ADR-0016-shared-asset-bank.md) | Banque d'assets partagée | Banque servie par la console, accès par le SDK, licences libres uniquement | ✅ Accepté |
| [ADR-0017](ADR-0017-external-game-import.md) | Import des jeux extérieurs | Import par le serveur depuis une release GitHub, CSP stricte | ✅ Accepté |
| [ADR-0018](ADR-0018-declarative-controllers.md) | Manettes déclaratives | Manettes décrites en JSON, affichées par la plateforme ; aucun code de jeu sur le téléphone | ✅ Accepté |
| [ADR-0019](ADR-0019-game-console-protocol.md) | Protocole jeu ↔ console | `MessageChannel`, événements sans réponse et requêtes avec réponse, version entière, arrêt seulement si le jeu est bloqué | ✅ Accepté |
| [ADR-0020](ADR-0020-controller-simulator.md) | Simulateur de manettes et mode développeur | Vraie manette dans des iframes ; mode développeur disponible partout, activé à la demande | ✅ Accepté |
| [ADR-0021](ADR-0021-sdk-distribution.md) | Distribution du SDK | SDK servi par la console à `/sdk/v<protocole>/`, deux modules à version commune, dépôt modèle et jeu local en mode développeur | ✅ Accepté |

## Créer un ADR
1. Copie le modèle [ADR-0000](ADR-0000-TEMPLATE.md) dans `docs/adr/`.
2. Prends le numéro suivant de cet index. Ne réutilise jamais un numéro.
3. Ajoute la ligne dans le tableau ci-dessus.
4. Pour changer une décision acceptée, crée un nouvel ADR. Passe l'ancien en « Remplacé ».

## Nommage
- `docs/adr/ADR-XXXX-titre-court.md` (numéro sur 4 chiffres, titre court en anglais, en `kebab-case`)
