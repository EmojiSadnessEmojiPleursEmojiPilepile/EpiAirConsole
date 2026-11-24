# ADR-0014 — Stratégie de branches et merge commit

Retour à l'[index des ADR](README.md)

## Statut
Accepté

## Contexte
Le sujet exige (section 03-B) :
- une stratégie de branches documentée ;
- une branche principale protégée ;
- chaque développement passe par une PR reliée à son issue et relue avant le merge ;
- un historique qui montre qui a fait quoi, et quand ;
- un déploiement continu à chaque merge sur la branche principale.

## Options étudiées

### Option A — `main` + `dev` + branches de travail, merge commit
- **Avantages :** `main` reste stable et déployée ; `dev` intègre le travail en cours ; le merge commit garde chaque commit et son hash, donc l'auteur de chaque changement.
- **Inconvénients :** historique non linéaire ; une PR `dev` → `main` en plus pour chaque version.

### Option B — Trunk-based (`main` seule), squash and merge
- **Avantages :** historique simple.
- **Inconvénients :** le squash efface les commits individuels, donc une partie du « qui a fait quoi » ; chaque merge déploie en production.

## Décision
| Branche | Rôle | Règles |
|---|---|---|
| `main` | Version stable, déployée automatiquement | Protégée ; PR uniquement ; **uniquement depuis `dev`** (contrôle CI obligatoire) ; contrôles CI obligatoires ; une approbation |
| `dev` | Intégration | Protégée ; PR uniquement ; contrôles CI obligatoires ; une approbation |
| `<type>/<numéro-issue>-<description-courte>` | Travail sur une issue | Part de `dev` ; revient dans `dev` par PR |

- Exemple de branche : `feature/12-composant-joystick` (description en français, sans accents).
- Stratégie de merge : **merge commit uniquement** (squash et rebase désactivés dans les réglages du dépôt).
- L'auteur d'une PR ne la merge jamais seul : un autre membre approuve.
- Un tag de version sémantique (`vX.Y.Z`) est posé sur `main` après chaque merge de `dev` qui marque une étape.

## Conséquences

### Positives
- L'historique Git montre chaque commit, son auteur et sa date.
- `main` correspond toujours à la version en ligne.

### Négatives et compromis
- Le graphe Git est plus chargé.
- Les conflits sont réglés dans la branche de travail, en mergeant `dev` dedans.

## Notes de mise en œuvre
- Contrôle CI « source de la PR » : échoue si une PR vers `main` ne vient pas de `dev`.
- Réglages GitHub (règles de protection ou « rulesets ») à faire à la main : voir [CI/CD](../operations/CI_CD.md).

## Documents liés
- [Conventions Git](../standards/GIT_CONVENTIONS.md)
- [CI/CD](../operations/CI_CD.md)
