# ADR-0016 — Banque d'assets partagée

Retour à l'[index des ADR](README.md)

## Statut
Accepté

## Contexte
La direction artistique utilise des assets découpés, combinés en patchwork. La console, les manettes et les jeux ont besoin d'une grande quantité d'assets communs.

Le sujet exige (section 01-C) : « Graphismes, sons et musiques originaux ou sous licence libre, crédités ». Le dépôt est public : chaque asset du dépôt est redistribué.

Un développeur extérieur doit pouvoir créer un jeu sans toucher au code de la plateforme (section 02-E). Son jeu n'est pas dans le monorepo. Il ne peut donc pas importer un paquet du monorepo au moment du build.

Les jeux tournent dans une iframe sandbox sans `allow-same-origin` ([ADR-0007](ADR-0007-game-isolation-iframe.md)). Leur origine est `null`.

Le sujet exige aussi (section 02-E) : « les trois jeux livrés sont construits uniquement avec le SDK ».

## Options étudiées

### Option A — Banque dans le monorepo, importée au build
Les assets sont dans `packages/assets/`. La console, la manette et les jeux les importent. Vite copie les fichiers utilisés dans chaque build.
- **Avantages :** une seule copie de chaque fichier ; un seul fichier de crédits ; fichiers optimisés par Vite.
- **Inconvénients :** un jeu extérieur n'a pas accès à la banque ; nos jeux utilisent un accès que les jeux extérieurs n'ont pas.

### Option B — Banque dans le monorepo, copiée dans chaque jeu
Chaque jeu copie les assets dont il a besoin dans son propre dossier.
- **Avantages :** chaque jeu est autonome.
- **Inconvénients :** fichiers en double ; crédits à copier à chaque fois ; les copies divergent ; un jeu extérieur doit copier les fichiers à la main.

### Option C — Banque servie par la console, accessible par le SDK
Les assets sont dans `packages/assets/`. La console les sert à une adresse fixe. Le SDK écran et le SDK manette donnent l'adresse d'un asset à partir de son identifiant. Un jeu apporte ses assets supplémentaires dans son propre dossier.
- **Avantages :** les jeux du monorepo et les jeux extérieurs utilisent le même accès ; une seule copie de chaque fichier ; un seul fichier de crédits pour la banque.
- **Inconvénients :** la console doit servir la banque, aussi en réseau local ; en-têtes CORS nécessaires ; le jeu charge les fichiers à l'exécution.

## Décision
La banque d'assets est **partagée et servie par la console** (option C).

1. Les assets de la banque sont dans `packages/assets/`, avec un fichier `assets.json` qui décrit chaque asset.
2. La console et la manette chargent la banque à l'exécution, à la même adresse que les jeux.
3. La console sert la banque à l'adresse `/assets/bank/<fichier>`, avec l'en-tête `Access-Control-Allow-Origin: *`.
4. Les jeux, ceux du monorepo comme les jeux extérieurs, obtiennent l'adresse d'un asset par le SDK : `sdk.assets.url('<id>')`.
5. Un jeu met ses assets supplémentaires dans son propre dossier et les crédite dans son fichier de crédits (champ `credits` du manifeste).

Licences acceptées : CC0, domaine public, CC BY, CC BY-SA. Les licences NC et ND sont refusées, car elles ne sont pas libres.

## Conséquences

### Positives
- Les règles du sujet sur les licences et les crédits sont vérifiables à un seul endroit.
- Nos trois jeux utilisent la banque comme un jeu extérieur : la preuve par l'usage du SDK est respectée.
- Un jeu extérieur a accès à toute la banque sans rien copier.

### Négatives et compromis
- Un collage qui contient un asset CC BY-SA doit lui aussi être publié sous CC BY-SA.
- Le jeu dépend de la console pour ses assets de la banque. Le mode développeur doit servir la banque lui aussi.
- Le poids des fichiers compte : la manette se charge parfois en 4G.

## Notes de mise en œuvre
- Chaque entrée de `assets.json` contient : identifiant, fichier, thèmes, titre, auteur, source (URL), licence (identifiant SPDX, par exemple `CC0-1.0`), modifications (par exemple « détouré »).
- Un script de CI bloque la PR si un fichier n'a pas d'entrée, si sa licence n'est pas dans la liste acceptée ou si le fichier dépasse la taille maximale.
- Formats : WebP ou AVIF pour les images, SVG pour les formes simples. Pas de grands PNG.
- Les assets décoratifs ont un texte alternatif vide (`alt=""`). L'option « textures réduites » allège le collage.
- La console affiche une page de crédits construite à partir de `assets.json`.
- `packages/assets/` est un nouveau dossier de [ADR-0006](ADR-0006-monorepo-npm-workspaces.md).
- Amendement du 2026-12-09 : la console et la manette n'importent plus la banque au build (point 2). Le serveur sert la banque avec la console. En développement, les serveurs Vite relaient `/assets/bank` vers le serveur. Les trois applications utilisent ainsi le même accès que les jeux.

## Documents liés
- [Manettes et SDK](../architecture/CONTROLLERS_AND_SDK.md)
- [ADR-0006 — Structure du dépôt](ADR-0006-monorepo-npm-workspaces.md)
- [ADR-0007 — Isolation des jeux](ADR-0007-game-isolation-iframe.md)
- [ADR-0017 — Import des jeux extérieurs](ADR-0017-external-game-import.md)
