# ADR-0002 — Front-end : Vite, Vue 3 et TypeScript

Retour à l'[index des ADR](README.md) · Trace de la décision : décision : stack technique

## Statut
Accepté

## Contexte
Le produit a deux interfaces web (section 02) :
- la **console**, ouverte en plein écran sur un ordinateur ou une télévision ;
- la **manette**, ouverte dans le navigateur d'un téléphone, sans installation.

Ces interfaces demandent une réaction immédiate, une bonne accessibilité (WCAG 2.2 AA) et un mode développeur avec un simulateur de manettes. La stack est libre, mais elle doit être justifiée (section 01-B).

Le dépôt actuel contient un front-end Expo / React Native en JavaScript. Le sujet demande une manette web, pas une application installée.

## Options étudiées

### Option A — Vite + Vue 3 + TypeScript
- **Avantages :** composants à fichier unique faciles à lire ; réactivité fine ; Vite donne un serveur de développement rapide ; TypeScript permet de partager les types avec le serveur et le SDK.
- **Inconvénients :** écosystème plus petit que React.

### Option B — Vite + React + TypeScript
- **Avantages :** l'écosystème le plus grand.
- **Inconvénients :** non choisi par l'équipe.

### Option C — Expo / React Native (code actuel)
- **Avantages :** code déjà commencé.
- **Inconvénients :** produit une application à installer, ce qui va contre le sujet (« sans installation ») ; JavaScript pur.

## Décision
- Outil de build : **Vite**.
- Framework : **Vue 3** (Composition API, `<script setup lang="ts">`).
- Langage : **TypeScript uniquement**. Aucun fichier `.js` écrit à la main dans le dépôt (les fichiers de configuration utilisent `.ts` quand l'outil le permet).
- Cette décision s'applique à la console et à la manette.

## Conséquences

### Positives
- Un seul langage pour tout le projet si le serveur est aussi en TypeScript (voir [ADR-0003](ADR-0003-server-runtime-nodejs.md)).
- Les types des messages sont partagés entre la console, la manette, le serveur et le SDK.

### Négatives et compromis
- Le code Expo / React Native actuel est abandonné.
- Les jeux ne sont pas obligés d'utiliser Vue : chaque jeu choisit sa bibliothèque de rendu.

## Notes de mise en œuvre
- Contrôle des types : `vue-tsc --noEmit` dans la CI (voir [ADR-0010](ADR-0010-lint-format-eslint-prettier.md)).
- Outils complémentaires proposés (non décidés) : Vue Router, Pinia pour l'état, vue-i18n pour le français et l'anglais (traduction validée dans la direction artistique).

## Documents liés
- [Architecture](../architecture/ARCHITECTURE.md)
- Décision : stack technique
