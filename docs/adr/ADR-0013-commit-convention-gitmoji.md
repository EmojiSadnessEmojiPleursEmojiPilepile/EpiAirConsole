# ADR-0013 — Convention de commits gitmoji

Retour à l'[index des ADR](README.md)

## Statut
Accepté

## Contexte
Le sujet demande une « convention de commits commune (par exemple Conventional Commits) » et un historique qui montre « qui a fait quoi, et quand » (section 03-B).

Conventional Commits est donné comme exemple, pas comme obligation. L'équipe utilise déjà une convention à base d'emojis, issue du gist `parmentf/035de27d6ed1dce0b36a`.

## Options étudiées

### Emoji + message : `<emoji>(<Message>)`
- **Avantages :** type du changement visible d'un coup d'œil ; un emoji correspond à un type de branche ; déjà en place dans l'équipe.
- **Inconvénients :** moins d'outils prêts à l'emploi (génération du CHANGELOG, vérification automatique).

## Décision
L'équipe utilise le format **`<emoji>(<Message>)`**.
- Exemple : `✨(Ajoute le composant joystick)`.
- Message court, en français, à l'impératif présent (3ᵉ personne : « Ajoute », « Corrige »).
- Un commit par bout de code cohérent, jamais un commit par fichier par défaut.
- La correspondance complète emoji ↔ type de branche est dans les [conventions Git](../standards/GIT_CONVENTIONS.md#2-commits).

## Conséquences

### Positives
- Convention unique pour les commits, les branches et les titres de PR.

### Négatives et compromis
- Le CHANGELOG est rédigé à la main (ou par un script maison qui lit les emojis).
- Le format est vérifié en revue de PR, sans outil automatique ([ADR-0010](ADR-0010-lint-format-eslint-prettier.md)).

## Documents liés
- [Conventions Git](../standards/GIT_CONVENTIONS.md)
- [ADR-0014 — Branches et merge commit](ADR-0014-branching-strategy-merge-commit.md)
