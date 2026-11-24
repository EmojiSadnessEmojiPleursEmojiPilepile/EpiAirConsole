# CI/CD

Retour à la [documentation](../README.md)

> [!NOTE]
> **Décisions appliquées**
>
> Tests : [ADR-0009](../adr/ADR-0009-test-tools-vitest-playwright.md) · Qualité : [ADR-0010](../adr/ADR-0010-lint-format-eslint-prettier.md) · Hébergement : [ADR-0011](../adr/ADR-0011-hosting-continuous-deployment.md) · Branches : [ADR-0014](../adr/ADR-0014-branching-strategy-merge-commit.md)

## 1. Exigences du sujet (section 03-B)
| Exigence | Réponse |
|---|---|
| CI à chaque PR : lint, tests de la plateforme, des jeux et de la manette, tests de bout en bout, build | Workflow `ci.yml` |
| Une PR dont le pipeline échoue ne peut pas être mergée | Contrôles obligatoires sur `main` et `dev` |
| Linter et formateur appliqués automatiquement (pre-commit ou CI) | ESLint et Prettier dans `ci.yml` |
| Déploiement continu à chaque merge sur la branche principale : console, manette et serveur | Workflow `deploy.yml` vers la VM |
| Secrets dans les secrets GitHub | Section 5 |
| Pipeline décrit dans la documentation technique ; badge dans le README | Ce document ; badge de `ci.yml` |
| Environnement de prévisualisation par PR (apprécié) | Pas dans la version 1 (section 2) |

## 2. Workflows
```mermaid
flowchart LR
  PR[PR vers dev ou main] --> CI[ci.yml]
  CI --> G{Tous les contrôles au vert ?}
  G -- non --> B[Merge bloqué]
  G -- oui + approbation --> M[Merge]
  M -- vers main --> D[deploy.yml]
  D --> IMG[Images Docker<br/>GitHub Container Registry]
  IMG --> VM[VM personnelle<br/>docker compose up -d]
```

### `ci.yml` — à chaque PR vers `dev` ou `main`
| Job | Commande | Bloquant |
|---|---|---|
| `source-branch` | Échoue si la PR vise `main` et ne vient pas de `dev` | Oui (PR vers `main`) |
| `lint` | `npm run lint` (ESLint) | Oui |
| `format` | `npm run format:check` (Prettier) | Oui |
| `typecheck` | `npm run typecheck` | Oui |
| `test` | `npm test -- --coverage` (plateforme, SDK, jeux, manette) | Oui |
| `e2e` | `npx playwright install --with-deps` puis `npm run test:e2e` (inclut axe) | Oui |
| `build` | `npm run build` | Oui |

Les jobs `lint`, `format` et `typecheck` tournent en parallèle. `test`, `e2e` et `build` aussi. Cache npm activé.

Le format des commits n'est pas vérifié par un outil : le relecteur le contrôle ([ADR-0010](../adr/ADR-0010-lint-format-eslint-prettier.md)).

### `deploy.yml` — à chaque push sur `main` (donc après un merge)
1. Construire les images Docker (serveur ; fichiers statiques de la console, de la manette et des jeux) à partir du commit exact.
2. Publier les images sur GitHub Container Registry, avec deux tags : le hash du commit et `latest`.
3. Se connecter à la VM en SSH (utilisateur de déploiement, clé dédiée).
4. Lancer `docker compose pull && docker compose up -d`.
5. Appliquer les migrations de la base (`prisma migrate deploy`, dans le conteneur du serveur).
6. Vérifier la route de santé du serveur (`/health`). En cas d'échec, relancer la version précédente (tag du commit précédent).

### Prévisualisation par PR
Pas dans la version 1. Évolution possible : sur la même VM, un sous-domaine par PR (`pr-12.<domaine>`) créé par un workflow et supprimé à la fermeture de la PR.

### `release` — tags
Un tag `vX.Y.Z` sur `main` crée une release GitHub avec la section correspondante du CHANGELOG (proposé).

## 3. Mise en place de la VM
À faire une fois, par le membre qui gère la VM.
1. Installer Docker et le plugin Docker Compose.
2. Créer un utilisateur `deploy` sans mot de passe, membre du groupe `docker`, avec une clé SSH dédiée au pipeline.
3. Désactiver la connexion SSH par mot de passe.
4. Ouvrir seulement les ports 22, 80 et 443 dans le pare-feu.
5. Pointer le nom de domaine vers l'adresse de la VM. Le reverse proxy obtient le certificat HTTPS automatiquement.
6. Créer le fichier `.env` de production sur la VM (hors dépôt), à partir de `.env.example`.
7. Planifier la sauvegarde quotidienne de PostgreSQL (`pg_dump`), gardée 7 jours (proposé).

### Caractéristiques de la VM
| Élément | Valeur |
|---|---|
| Fournisseur / emplacement | À compléter |
| Système | À compléter |
| CPU / mémoire / disque | À compléter |
| Nom de domaine | À compléter |
| Responsable | À compléter |

## 4. Réglages GitHub à faire à la main
Ces réglages ne sont pas dans des fichiers. Une personne avec les droits d'administration les fait une fois.
1. **Règles de protection** de `main` et `dev` : PR obligatoire, 1 approbation, contrôles obligatoires (`lint`, `format`, `typecheck`, `test`, `e2e`, `build`, et `source-branch` sur `main`), conversations résolues, pas de push direct, pas de `force push`.
2. **Méthode de merge** : activer seulement « Create a merge commit ». Désactiver « Squash » et « Rebase ».
3. **Sécurité** : activer Dependabot (alertes et mises à jour) et la protection des secrets au push.
4. **Projects** : lier le tableau GitHub Projects au dépôt.

Le dépôt contient aujourd'hui `.github/workflows/ci.yaml` (« Conformity Scan »), un modèle sans contrôle réel. Il sera remplacé par `ci.yml` dans une PR dédiée.

## 5. Secrets et variables
| Nom | Où | Usage |
|---|---|---|
| `DEPLOY_HOST` | Secret GitHub | Adresse de la VM |
| `DEPLOY_USER` | Secret GitHub | Utilisateur de déploiement |
| `DEPLOY_SSH_KEY` | Secret GitHub | Clé privée SSH du pipeline |
| `DEPLOY_KNOWN_HOSTS` | Secret GitHub | Empreinte de la VM (évite une connexion à une fausse machine) |
| `DATABASE_URL` | `.env` sur la VM | Connexion à PostgreSQL |
| `POSTGRES_PASSWORD` | `.env` sur la VM | Mot de passe du conteneur PostgreSQL |
| `SESSION_SECRET` | `.env` sur la VM | Signature des sessions (si utilisée) |
| `PUBLIC_URL` | Variable GitHub | URL publique injectée dans le build de la console et de la manette |

Toutes les variables sont listées avec une valeur factice dans `.env.example`. Le pipeline publie les images avec le `GITHUB_TOKEN` fourni par GitHub Actions.

## 6. Badge
```markdown
![CI](https://github.com/<organisation>/<dépôt>/actions/workflows/ci.yml/badge.svg)
```
À placer en haut du README.

## 7. En cas de problème
| Symptôme | Cause probable | Action |
|---|---|---|
| `source-branch` échoue | PR vers `main` depuis une branche de travail | Changer la base de la PR vers `dev` |
| `lint` ou `format` échoue | Code non formaté | `npm run lint:fix` puis `npm run format` en local |
| `e2e` échoue seulement en CI | Navigateurs Playwright absents ou délai trop court | Vérifier `playwright install --with-deps` ; lire la trace Playwright jointe |
| Échec de connexion SSH au déploiement | Clé, utilisateur ou empreinte incorrects ; VM éteinte | Vérifier les secrets `DEPLOY_*` ; vérifier que la VM répond |
| `/health` ne répond pas après le déploiement | Conteneur en erreur | `docker compose logs server` sur la VM ; relancer le tag précédent |
| Les capteurs ne marchent pas sur iPhone | Page servie en HTTP | Vérifier le certificat HTTPS du reverse proxy |
