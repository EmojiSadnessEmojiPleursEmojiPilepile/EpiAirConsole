# ADR-0017 — Import des jeux extérieurs

Retour à l'[index des ADR](README.md)

## Statut
Accepté

## Contexte
Le SDK doit permettre « à n'importe quel développeur de créer un jeu pour la console » (section 01-A). « Ajouter un jeu au catalogue ne demande aucune modification de la plateforme » (section 02-E).

Un développeur extérieur crée son jeu dans son propre dépôt GitHub, avec ses assets supplémentaires ([ADR-0016](ADR-0016-shared-asset-bank.md)). L'équipe veut pouvoir importer ce jeu depuis la console, à partir du lien du dépôt.

GitHub sert les fichiers bruts d'un dépôt en texte brut. Une iframe ne peut donc pas charger un jeu directement depuis le dépôt.

Le code d'un jeu extérieur n'est pas de confiance ([ADR-0007](ADR-0007-game-isolation-iframe.md)).

## Options étudiées

### Option A — Lien vers un jeu déjà hébergé
Le développeur publie son jeu, par exemple sur GitHub Pages. La console lit son manifeste et charge son adresse dans l'iframe.
- **Avantages :** très simple ; aucun stockage sur notre serveur.
- **Inconvénients :** le jeu peut changer à tout moment ; nous ne pouvons pas imposer d'en-têtes de sécurité (CSP) ; le jeu ne marche pas sans accès à internet.

### Option B — Import par le serveur depuis une release GitHub
L'hôte colle le lien du dépôt. Le serveur télécharge une release (le jeu déjà construit), la vérifie, la stocke et la sert lui-même.
- **Avantages :** version figée ; en-têtes de sécurité imposés ; le jeu marche en réseau local une fois importé.
- **Inconvénients :** plus de travail côté serveur ; stockage sur la VM ; vérification des archives à faire avec soin.

### Option C — Registre par pull request
Le développeur ouvre une PR qui ajoute le lien de son jeu à une liste. La CI vérifie le manifeste. Un membre de l'équipe relit la PR.
- **Avantages :** le plus sûr ; chaque jeu est relu.
- **Inconvénients :** pas d'import depuis la console ; l'équipe doit relire chaque jeu.

## Décision
Le serveur importe un jeu extérieur depuis une **release GitHub** (option B).

1. L'hôte du salon colle le lien d'un dépôt GitHub dans la console. Lui seul peut importer un jeu.
2. Le serveur télécharge l'archive de la release du dépôt.
3. Le serveur vérifie l'archive : taille maximale, chemins des fichiers, manifeste valide (schéma Zod), fichier d'entrée présent, champ `credits` présent.
4. Le serveur stocke le jeu, figé sur la version de la release.
5. Le serveur sert le jeu avec une CSP stricte. Le jeu ne parle qu'à la console, par le SDK.
6. La console affiche le bandeau « Jeu non vérifié » sur un jeu importé.

> [!NOTE]
> **Point 1 précisé le 2026-12-06**
>
> L'import est possible sur l'écran de la console et sur la manette de l'hôte. Aucun autre joueur ne peut importer un jeu. Voir [actions de gestion de la console](../architecture/REALTIME_PROTOCOL.md#93-actions-de-gestion-de-la-console).

## Conséquences

### Positives
- La promesse du SDK est démontrable : un jeu créé hors de notre dépôt tourne sur la console.
- Une version importée ne change plus : ce qui a été vérifié est ce qui tourne.
- La CSP empêche un jeu d'envoyer des données des joueurs vers un serveur extérieur.

### Négatives et compromis
- Le serveur reçoit des archives inconnues : c'est une nouvelle surface d'attaque, à couvrir par des tests.
- Le serveur stocke les jeux importés : place disque à surveiller sur la VM.
- Le contenu d'un jeu importé n'est pas relu. Le bandeau prévient les joueurs, mais n'empêche pas un contenu choquant.
- Les jeux du monorepo et les jeux importés sont servis de deux façons différentes.

## Notes de mise en œuvre
- Prérequis : un jeu est un ensemble de fichiers statiques avec un manifeste ; le SDK est utilisable hors du monorepo ; la console sert la banque d'assets ([ADR-0016](ADR-0016-shared-asset-bank.md)).
- Un dépôt modèle « jeu de départ » aide le développeur extérieur à créer son jeu et sa release.
- Vérification de l'archive : refuser les chemins qui sortent du dossier du jeu (`../`) et les liens symboliques ; limiter le nombre de fichiers ; accepter seulement une liste d'extensions.
- CSP du jeu importé : `connect-src 'none'`. Les ressources viennent seulement des fichiers du jeu et de la banque d'assets.
- L'API GitHub sans authentification est limitée à 60 requêtes par heure par adresse IP. C'est suffisant pour quelques imports.
- Les valeurs (taille maximale, nombre de fichiers) sont à fixer pendant la mise en œuvre.
- Tests : une archive avec un chemin `../`, une archive trop grande, un manifeste invalide, un jeu qui tente une requête réseau.

## Documents liés
- [Manettes et SDK](../architecture/CONTROLLERS_AND_SDK.md)
- [Sécurité](../architecture/SECURITY.md)
- [ADR-0007 — Isolation des jeux](ADR-0007-game-isolation-iframe.md)
- [ADR-0016 — Banque d'assets partagée](ADR-0016-shared-asset-bank.md)
- [ADR-0021 — Distribution du SDK](ADR-0021-sdk-distribution.md)
