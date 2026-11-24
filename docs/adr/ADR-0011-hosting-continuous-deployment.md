# ADR-0011 — Hébergement sur une VM personnelle et déploiement continu

Retour à l'[index des ADR](README.md) · Benchmark : [hébergement](../benchmarks/BACKEND_BENCHMARK.md#4-hébergement)

## Statut
Accepté

## Contexte
Le sujet exige (section 03-B) :
- chaque merge sur la branche principale met à jour automatiquement la console, la manette et le serveur temps réel, accessibles en ligne ;
- un hébergement gratuit, au choix ;
- les secrets du pipeline dans les secrets GitHub ;
- un environnement de prévisualisation par PR (apprécié, non obligatoire).

Aucun argent réel : le projet ne paie pas d'hébergement.

Deux types de charge :
- la console, la manette et les jeux : des fichiers statiques (build Vite) ;
- le serveur temps réel : un processus qui garde des connexions WebSocket ouvertes.

## Options étudiées

### Option A — VM personnelle d'un membre de l'équipe
- **Avantages :** aucun coût pour le projet ; aucune mise en veille ni démarrage à froid ; disque persistant ; tout au même endroit (statique, serveur, base) ; contrôle total.
- **Inconvénients :** l'équipe gère le système (mises à jour, pare-feu, certificats, sauvegardes) ; dépend de la disponibilité de la VM ; pas de prévisualisation par PR fournie automatiquement.

### Option B — Offres gratuites de plateformes (Cloudflare Pages + Render + Neon)
- **Avantages :** rien à administrer ; prévisualisation par PR (Cloudflare Pages).
- **Inconvénients :** le serveur Render gratuit se met en veille après 15 minutes sans trafic et redémarre en jusqu'à une minute ; disque éphémère ; trois services et trois comptes ; conditions qui changent souvent.

### Option C — Koyeb (offre gratuite)
- **Avantages :** une instance gratuite, réveil rapide.
- **Inconvénients :** mise en veille après une heure sans trafic ; avenir de l'offre incertain (rachat en 2026).

## Décision
Tout CAPSLOCK est hébergé sur une **VM personnelle** (option A) :

```mermaid
flowchart LR
  I((Internet)) -->|HTTPS 443| RP[Reverse proxy<br/>HTTPS automatique]
  subgraph VM["VM personnelle — Docker Compose"]
    RP -->|/| ST[Fichiers statiques<br/>console, manette, jeux]
    RP -->|/socket.io, /api| SRV[Serveur Node.js]
    SRV --> DB[(PostgreSQL)]
  end
```

- **Docker Compose** sur la VM : reverse proxy, serveur Node.js, PostgreSQL.
- **Reverse proxy avec HTTPS** (Caddy proposé, certificat automatique). HTTPS est obligatoire : sur iOS, les capteurs de mouvement et le verrou d'écran demandent un contexte sécurisé.
- **Déploiement continu** : après un merge sur `main`, GitHub Actions construit les images, puis se connecte à la VM en SSH et lance `docker compose pull && docker compose up -d`.
- **Prévisualisation par PR** : pas dans la version 1. Évolution possible : un sous-domaine par PR sur la même VM.

## Conséquences

### Positives
- Coût nul pour le projet, sans carte bancaire.
- Pas de veille du serveur : la démo de soutenance démarre tout de suite.
- La base de données vit sur la même machine ([ADR-0012](ADR-0012-database-postgresql.md)).
- Les tests de charge mesurent une machine connue (CPU, mémoire).

### Négatives et compromis
- L'équipe administre la VM : mises à jour de sécurité, pare-feu, sauvegardes de la base.
- Si la VM tombe, tout le produit est hors ligne. Avant la soutenance : vérifier la VM et prévoir le lancement local en secours.
- Le sujet parle d'une « offre gratuite d'hébergement » : expliquer au jury que la VM est gratuite pour le projet.

## Notes de mise en œuvre
- Caractéristiques de la VM (fournisseur, système, CPU, mémoire, nom de domaine) : **à compléter** dans le document [CI/CD](../operations/CI_CD.md).
- Accès SSH par clé uniquement, avec un utilisateur dédié au déploiement (sans mot de passe, droits limités).
- Pare-feu : ports 22 (SSH), 80 et 443 seulement.
- Secrets GitHub : `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`. Les secrets d'exécution (`DATABASE_URL`, `SESSION_SECRET`) restent dans un fichier `.env` sur la VM, hors dépôt.
- Images Docker publiées sur GitHub Container Registry (gratuit pour le dépôt).
- Sauvegarde quotidienne de PostgreSQL (`pg_dump`) sur la VM, gardée 7 jours (proposé).

## Documents liés
- [CI/CD](../operations/CI_CD.md)
- [Benchmark du back-end](../benchmarks/BACKEND_BENCHMARK.md)
- [Sécurité](../architecture/SECURITY.md)
