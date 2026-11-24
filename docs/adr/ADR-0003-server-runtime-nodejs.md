# ADR-0003 — Environnement d'exécution du serveur

Retour à l'[index des ADR](README.md) · Benchmark : [benchmark du back-end](../benchmarks/BACKEND_BENCHMARK.md)

## Statut
Accepté

## Contexte
Le serveur temps réel relie la console et les manettes d'un même salon (section 02-C). Il doit :
- gérer jusqu'à 8 joueurs par salon et plusieurs salons en parallèle ;
- valider les actions des joueurs (le serveur fait autorité, section 03-B) ;
- gérer la reconnexion, le changement d'hôte et la fermeture des salons inactifs ;
- servir les comptes facultatifs (historique, statistiques, classements, succès).

La règle d'équipe est « TypeScript uniquement » ([ADR-0002](ADR-0002-frontend-vite-vue-typescript.md)). Le dépôt actuel contient un serveur C++ (`httplib.h`) et un binaire compilé commité.

## Options étudiées

### Option A — Node.js LTS + TypeScript
- **Avantages :** l'écosystème temps réel le plus complet (Socket.IO, ws) ; fonctionne partout (VM, conteneur) ; types partagés avec le front-end ; outils de test communs (Vitest) ; l'équipe connaît Node.js (ancien projet).
- **Inconvénients :** TypeScript demande une étape de compilation ou un outil comme `tsx` en développement.

### Option B — Bun + TypeScript
- **Avantages :** exécute TypeScript directement ; serveur WebSocket intégré très rapide.
- **Inconvénients :** compatibilité partielle avec certaines bibliothèques Node.js ; risque de problèmes difficiles à diagnostiquer pendant un projet court.

### Option C — Deno 2 + TypeScript
- **Avantages :** TypeScript natif, sécurité par permissions.
- **Inconvénients :** écosystème temps réel plus petit ; moins connu de l'équipe.

### Option D — Autre langage (C++, Go, Rust)
- **Avantages :** performances brutes.
- **Inconvénients :** contraire à la règle « TypeScript uniquement » ; pas de types partagés ; la performance n'est pas le facteur limitant avec 8 joueurs par salon.

## Décision
Le serveur utilise **Node.js, version LTS active (Node.js 26 au 2026-11-24), avec TypeScript** (option A).

Raison principale : le risque. Le cœur du sujet est la fiabilité du temps réel (reconnexion, changement d'hôte). L'écosystème Node.js donne les bibliothèques les plus éprouvées pour cela. La différence de performance avec Bun ne compte pas à l'échelle du projet ; les tests de charge le vérifieront.

## Conséquences

### Positives
- Un seul langage (TypeScript) dans tout le dépôt.
- Le paquet `protocol` (types et schémas des messages) est partagé par le serveur, la console, la manette et le SDK.

### Négatives et compromis
- Le serveur C++ actuel est abandonné.
- Une étape de build (`tsc`) est nécessaire avant le déploiement.

## Notes de mise en œuvre
- Fixer la version de Node.js dans `.nvmrc` et dans le champ `engines` de `package.json`.
- Développement : `tsx watch`. Production : code compilé par `tsc`.
- Framework HTTP pour les routes des comptes et du catalogue : Fastify (validation intégrée), à confirmer au moment du squelette du serveur.

## Documents liés
- [Benchmark du back-end](../benchmarks/BACKEND_BENCHMARK.md)
- [ADR-0004 — Transport temps réel](ADR-0004-realtime-transport-socketio.md)
- [Architecture](../architecture/ARCHITECTURE.md)
