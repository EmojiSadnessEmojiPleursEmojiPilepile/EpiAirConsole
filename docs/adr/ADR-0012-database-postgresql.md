# ADR-0012 — Base de données des comptes

Retour à l'[index des ADR](README.md)

## Statut
Accepté

## Contexte
On joue sans compte. Un compte est **facultatif** et donne : historique des parties, statistiques, avatar, jeux favoris, classements par jeu, succès (section 02-G). Les mots de passe sont hachés et les sessions sécurisées (section 03-B).

Les salons et les joueurs invités sont temporaires : ils restent en mémoire du serveur, pas en base.

Le modèle de données cible est décrit dans le [modèle de données](../architecture/DATA_MODEL.md). Il est relationnel : comptes, parties, scores, succès.

L'hébergement se fait sur une VM personnelle avec un disque persistant ([ADR-0011](ADR-0011-hosting-continuous-deployment.md)).

## Options étudiées

### Option A — PostgreSQL + Prisma
- **Avantages :** relationnel ; tourne dans un conteneur Docker sur la VM et en local ; Prisma génère les types TypeScript et les migrations ; l'équipe connaît Prisma et PostgreSQL (ancien projet).
- **Inconvénients :** un conteneur de plus à administrer et à sauvegarder.

### Option B — PostgreSQL + Drizzle ORM
- **Avantages :** plus léger que Prisma ; requêtes proches du SQL.
- **Inconvénients :** moins connu de l'équipe.

### Option C — SQLite
- **Avantages :** aucun service à lancer ; un seul fichier, facile à sauvegarder sur la VM.
- **Inconvénients :** écritures concurrentes limitées ; l'équipe connaît mieux PostgreSQL ; moins proche d'un environnement de production réel.

### Option D — MongoDB
- **Inconvénients :** modèle non relationnel, alors que les données sont relationnelles. Écarté.

## Décision
Les comptes sont stockés dans **PostgreSQL, avec Prisma** (option A). PostgreSQL tourne dans un conteneur Docker, sur la VM en production et sur le poste de chaque développeur en local.

## Conséquences

### Positives
- Types partagés entre la base et le serveur.
- Même base en local et en production : `docker compose up` lance PostgreSQL.

### Négatives et compromis
- La sauvegarde de la base est à la charge de l'équipe (voir [ADR-0011](ADR-0011-hosting-continuous-deployment.md)).
- La fonction « comptes » dépend de la base : le jeu en invité doit marcher même si la base est indisponible.

## Notes de mise en œuvre
- `DATABASE_URL` dans `.env` (local et VM). Valeur d'exemple dans `.env.example`.
- Migrations appliquées par le pipeline de déploiement (`prisma migrate deploy`).
- Le port de PostgreSQL n'est pas exposé sur Internet : seul le serveur y accède, sur le réseau Docker interne.
- Mots de passe : argon2id. Sessions : cookie `HttpOnly`, `Secure`, `SameSite=Lax`. Détail : [sécurité](../architecture/SECURITY.md).

## Documents liés
- [Modèle de données](../architecture/DATA_MODEL.md)
- [Sécurité](../architecture/SECURITY.md)
