# ADR-0021 — Distribution du SDK

Retour à l'[index des ADR](README.md)

## Statut
Accepté

## Contexte
Le SDK doit permettre « à n'importe quel développeur de créer un jeu pour la console » (section 01-A), « sans toucher au code de la plateforme » (section 02-E).

Un développeur extérieur crée son jeu dans son propre dépôt GitHub. Le serveur importe ensuite une release de ce jeu ([ADR-0017](ADR-0017-external-game-import.md)). L'ADR-0017 pose un prérequis : le SDK est utilisable hors du monorepo.

Un jeu importé reste figé sur sa release. Il est servi par notre serveur avec une CSP stricte, et il doit marcher en réseau local.

Le développeur extérieur a besoin de trois choses :
1. obtenir le SDK, avec les types TypeScript ;
2. tester son jeu pendant le développement, avec le mode développeur ([ADR-0020](ADR-0020-controller-simulator.md)) ;
3. publier une release au bon format.

## Options étudiées

### Question 1 — Distribution du SDK

#### Option A — Registre npm public
- **Avantages :** méthode standard (`npm install`) ; types inclus ; mises à jour par semver.
- **Inconvénients :** organisation npm à créer, nom `@capslock` peut-être pris ; jeton npm dans les secrets GitHub ; publication par la CI.

#### Option B — GitHub Packages
- **Avantages :** lié au dépôt.
- **Inconvénients :** un jeton GitHub est obligatoire, même pour installer un paquet public ; la portée est imposée par le nom de l'organisation GitHub.

#### Option C — Fichier copié dans le dépôt modèle
- **Avantages :** aucun registre.
- **Inconvénients :** mises à jour à la main ; les copies divergent.

#### Option D — SDK servi par la console
La console sert le SDK à une adresse fixe. Le jeu l'importe par cette adresse.
- **Avantages :** aucun registre, aucun compte, aucun jeton ; marche en réseau local ; le SDK est toujours en phase avec la plateforme ; un correctif du SDK profite à tous les jeux.
- **Inconvénients :** pas de `npm install` pour les types ; le comportement d'un jeu importé peut changer avec un correctif du SDK ; le jeu ne marche pas sans la console.

#### Option E — Archives `.tgz` jointes aux releases du dépôt
- **Avantages :** aucun compte de registre ; types inclus ; suit les tags semver du dépôt.
- **Inconvénients :** moins facile à trouver ; pas de mise à jour automatique.

### Question 2 — Découpage
- **Un seul module** avec deux points d'entrée. Plus simple à publier, mais le sujet nomme deux SDK (écran et manette).
- **Deux modules** (`sdk-screen`, `sdk-controller`) avec la même version. Suit le sujet ; les deux sont publiés ensemble.

### Question 3 — Tester un jeu extérieur pendant le développement

#### Option A — Dépôt modèle et chargement d'un jeu local en mode développeur
- **Avantages :** le développeur garde le simulateur, le journal et la latence ; aucune plateforme à installer.
- **Inconvénients :** les navigateurs limitent l'accès d'un site public à `localhost` (contenu mixte, accès au réseau local).

#### Option B — Outil en ligne de commande qui lance une plateforme locale
- **Avantages :** marche partout, hors ligne.
- **Inconvénients :** gros travail : il faut empaqueter le serveur et la console.

#### Option C — Cloner le monorepo
- **Avantages :** aucun travail pour l'équipe.
- **Inconvénients :** mauvaise expérience ; contraire à l'esprit de la section 02-E.

## Décision

### 1. Le SDK est servi par la console (option D)
1. La console sert le SDK à l'adresse `/sdk/v<protocole>/`, où `<protocole>` est la version du protocole jeu ↔ console ([ADR-0019](ADR-0019-game-console-protocol.md)).
2. Le SDK est un module ES. Le jeu l'importe par son adresse : `import { connect } from '/sdk/v1/sdk-screen.js'`.
3. La console sert un dossier pour chaque version de protocole qu'elle accepte.
4. Dans un même dossier, le SDK reçoit seulement des correctifs compatibles. Un changement incompatible demande une nouvelle version du protocole, donc un nouveau dossier.
5. La console sert aussi les types au même endroit (`sdk-screen.d.ts`, `sdk-controller.d.ts`).
6. Les jeux du monorepo importent le SDK par la même adresse que les jeux extérieurs.

### 2. Deux modules, une seule version (option « deux modules »)
1. La console sert `sdk-screen.js` et `sdk-controller.js`.
2. Les deux modules ont le même numéro de version (semver), publié avec chaque tag de la plateforme.
3. Le SDK envoie ce numéro dans `sdk:hello` (`sdkVersion`).
4. Les types de `packages/protocol` sont inclus dans les modules. `packages/protocol` n'est pas distribué à part.

### 3. Dépôt modèle et jeu local (option A)
1. Un dépôt modèle « jeu de départ » contient :
   - `manifest.json` et le fichier de crédits ;
   - une configuration Vite avec un proxy : `/sdk/` renvoie vers la console choisie ;
   - un script qui télécharge les types du SDK (`npm run sdk:types`) ;
   - une GitHub Action qui construit le jeu et joint l'archive à la release à chaque tag.
2. En mode développeur, l'hôte peut charger un jeu local par son adresse (« Charger un jeu local »).
3. La console accepte seulement les adresses locales : `localhost`, `127.0.0.1`, `[::1]`.
4. La console affiche le bandeau « Jeu local » sur un jeu chargé ainsi.

> [!NOTE]
> **Point 2 précisé le 2026-12-06**
>
> Le jeu local se charge sur l'écran de la console ou sur la manette de l'hôte. Aucun autre joueur ne peut le charger. Voir [actions de gestion de la console](../architecture/REALTIME_PROTOCOL.md#93-actions-de-gestion-de-la-console).

## Conséquences

### Positives
- Aucun compte npm, aucun jeton de registre, aucun problème de nom.
- Le SDK et la plateforme sont toujours en phase. Un correctif du SDK profite aussi aux jeux importés.
- Le jeu trouve son SDK en réseau local, sans internet.
- Nos trois jeux utilisent le SDK exactement comme un jeu extérieur (PF-SDK-12).
- Le développeur extérieur teste son jeu avec le vrai simulateur, sans installer la plateforme.

### Négatives et compromis
- Les types ne s'installent pas par `npm install` : il faut le script du dépôt modèle.
- Un correctif du SDK change le comportement d'un jeu importé déjà vérifié. Chaque correctif doit rester compatible et être couvert par les tests du SDK.
- La console doit garder les anciennes versions du SDK tant qu'elle accepte leur protocole.
- Un jeu ne marche pas sans une console qui sert le SDK. Le dépôt modèle contourne ce point en développement avec son proxy.
- Le chargement d'un jeu local depuis la console en ligne dépend des règles des navigateurs.

## Notes de mise en œuvre
- La configuration Vite du dépôt modèle et des jeux du monorepo doit traiter les imports `/sdk/…` comme externes : ils ne sont pas inclus dans le build du jeu.
- La CSP d'un jeu importé doit autoriser les scripts de `/sdk/`. À vérifier avec une origine `null` (iframe sans `allow-same-origin`).
- Tester le chargement d'un jeu local depuis la console en ligne sur Chrome, Firefox et Safari dès sa mise en œuvre. En cas de blocage, la solution de repli est de lancer la plateforme en local.
- Le dépôt modèle est un nouveau dépôt GitHub. Sa création demande l'accord de l'équipe.
- Tests : jeu importé qui charge le SDK malgré la CSP ; jeu local chargé depuis `localhost` ; adresse non locale refusée ; deux versions de protocole servies en même temps.

## Documents liés
- [Manettes et SDK](../architecture/CONTROLLERS_AND_SDK.md)
- [Sécurité](../architecture/SECURITY.md)
- [ADR-0017 — Import des jeux extérieurs](ADR-0017-external-game-import.md)
- [ADR-0019 — Protocole jeu ↔ console](ADR-0019-game-console-protocol.md)
- [ADR-0020 — Simulateur de manettes et mode développeur](ADR-0020-controller-simulator.md)
