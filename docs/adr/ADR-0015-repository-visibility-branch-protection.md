# ADR-0015 — Visibilité du dépôt et protection des branches

Retour à l'[index des ADR](README.md)

## Statut
Accepté

## Contexte
- Besoin d'une branche principale protégée (section 03-B). L'[ADR-0014](ADR-0014-branching-strategy-merge-commit.md) protège `main` et `dev`.
- Le dépôt était privé, dans une organisation GitHub gratuite. Dans ce cas, GitHub refuse les règles de protection et les rulesets.
- Sans protection, un commit est arrivé directement sur `main` et `dev`, sans PR ni relecture.

## Options étudiées

### Option A — Dépôt public, rulesets gratuits
- **Avantages :** gratuit et immédiat ; rulesets complets ; minutes GitHub Actions illimitées ; détection des secrets gratuite.
- **Inconvénients :** le code et tout l'historique sont visibles par tous (adresses e-mail des commits, anciens fichiers) ; tout le monde peut copier le dépôt.

### Option B - Transfert sur un compte personnel GitHub Pro
- **Avantages :** le dépôt reste privé.
- **Inconvénients :** le dépôt quitte l'organisation : le projet GitHub, les rôles et l'adresse du dépôt changent.

### Option C - Workflows de garde seulement
- **Avantages :** gratuit ; le dépôt reste privé.
- **Inconvénients :** un workflow détecte un push direct, mais ne le bloque pas.

## Décision
Option A. Le dépôt est public. Deux rulesets actifs protègent `main` et `dev`.

| Règle | `main` | `dev` |
|---|---|---|
| Suppression de la branche interdite | Oui | Oui |
| Force push interdit | Oui | Oui |
| PR obligatoire, 1 approbation | Oui | Oui |
| Approbation annulée après un nouveau push | Oui | Oui |
| Conversations résolues avant le merge | Oui | Oui |
| Merge commit uniquement | Oui | Oui |
| Contrôle `source-branch` obligatoire | Oui | Non |

- Réglages du dépôt : merge commit seulement ; alertes Dependabot.
- La suppression automatique des branches après le merge reste désactivée : elle supprime `dev` après une PR de `dev` vers `main`. Supprime les branches de travail à la main après le merge.
- Les autres contrôles de `ci.yml` (lint, tests, build) deviennent obligatoires quand ils existent.

## Conséquences

- Personne ne pousse directement sur `main` ou `dev`.


## Documents liés
- [ADR-0014](ADR-0014-branching-strategy-merge-commit.md)
- [CI/CD](../operations/CI_CD.md)
