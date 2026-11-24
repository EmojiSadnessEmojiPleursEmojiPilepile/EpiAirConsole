# Benchmark — back-end et hébergement

Retour à la [documentation](../README.md)

## 1. Question
Quel serveur, quel transport temps réel, quel hébergement et quelle base de données pour CAPSLOCK ? Ce benchmark prépare les ADR 0003, 0004, 0011 et 0012.

## 2. Critères
| Critère | Poids | Pourquoi |
|---|---|---|
| Fiabilité de la reconnexion sur mobile | 3 | Exigence la plus fragile du sujet (02-C, 02-H) |
| Compatibilité « TypeScript uniquement » et types partagés | 3 | Décision d'équipe ([ADR-0002](../adr/ADR-0002-frontend-vite-vue-typescript.md)) |
| Hébergement gratuit disponible | 3 | Aucun argent réel ; déploiement continu obligatoire |
| Maîtrise et explicabilité par l'équipe | 2 | Chaque membre explique tout le code en soutenance |
| Latence en réseau local | 2 | < 100 ms ; peu discriminant à 8 joueurs par salon |
| Outils de test | 2 | Tests de bout en bout et de charge obligatoires |

## 3. Environnement d'exécution du serveur
| Critère | Node.js 26 LTS | Bun | Deno 2 | C++ (code actuel) |
|---|---|---|---|---|
| Support | LTS active jusqu'en octobre 2027, maintenance jusqu'en avril 2029 | Rapide à évoluer | Stable | — |
| TypeScript | Via `tsc` / `tsx` | Natif | Natif | ❌ Contraire à la règle d'équipe |
| Écosystème temps réel | Socket.IO, ws, uWebSockets.js | Serveur WebSocket intégré ; compatibilité Node partielle | Plus petit | httplib (pas de WebSocket) |
| Déploiement sur la VM | Docker | Docker | Docker | Docker |
| Connu de l'équipe | Oui (ancien projet) | Non | Non | Oui |
| **Bilan** | ✅ Retenu | Possible, plus risqué | Possible, plus risqué | ❌ |

## 4. Hébergement
| Critère | VM personnelle | Render (gratuit) | Koyeb (gratuit) | Cloudflare Pages | Neon (gratuit) |
|---|---|---|---|---|---|
| Usage | Tout : statique, serveur, base | Serveur temps réel | Serveur temps réel | Console, manette, jeux (statique) | PostgreSQL |
| WebSocket | Oui | Oui | Oui | — | — |
| Mise en veille | Aucune | Après 15 min sans requête HTTP ni message WebSocket | Après 1 h sans trafic | — | Mise à l'échelle à zéro |
| Réveil | — | Jusqu'à 1 min | 1 à 5 s | — | Rapide |
| Disque | Persistant | Éphémère | — | — | — |
| Limites | Ressources de la VM ; administration par l'équipe | 750 h/mois ; redémarrage possible à tout moment ; base Postgres gratuite supprimée après 30 jours | Une instance gratuite | 500 builds/mois ; prévisualisation par PR | 100 projets ; 1 Go et 100 CU-heures par projet |
| Remarque | Coût nul pour le projet | — | Racheté par Mistral AI en 2026 | Prévisualisation seulement pour les PR venant du dépôt | — |

**Décision :** VM personnelle ([ADR-0011](../adr/ADR-0011-hosting-continuous-deployment.md)). Pas de démarrage à froid, disque persistant, tout au même endroit. En contrepartie, l'équipe administre la machine.

## 5. Transport temps réel
| Critère | Socket.IO | ws (WebSocket brut) | Colyseus | WebRTC |
|---|---|---|---|---|
| Reconnexion automatique | ✅ Intégrée | ❌ À écrire | ✅ | ⚠️ Complexe |
| Récupération après coupure courte | ✅ Paquets manqués restitués (2 min par défaut) | ❌ | ✅ | ❌ |
| Diffusion par salon | ✅ « rooms » | ❌ À écrire | ✅ | — |
| Serveur qui fait autorité | ✅ | ✅ | ✅ | ❌ Pair à pair |
| Cœur du sujet visible et explicable | ✅ | ✅✅ | ⚠️ Caché par le framework | ⚠️ |
| Taille des messages | Légèrement plus grande | Minimale | Binaire | Minimale |
| **Bilan** | ✅ Retenu | Bon si l'équipe veut tout maîtriser (+ ~1 semaine) | ❌ | ❌ |

Point important : Socket.IO ne garantit pas la livraison de chaque message (« au plus une fois » par défaut). La plateforme garde sa propre reprise de place par jeton de session.

## 6. Mesures à faire par l'équipe (Sprint 1–2)
| Mesure | Méthode | Cible |
|---|---|---|
| Latence manette → console, réseau local | Mode développeur, 3 téléphones, 5 min de jeu | p95 < 100 ms |
| Latence via la VM | Même test, serveur en ligne | À noter (pas d'objectif dans le sujet) |
| Salons en parallèle sur la VM | Robots : salons de 8 joueurs à 30 messages/s, montée progressive | Seuil où la latence p95 dépasse 100 ms |
| Reconnexion | Couper le Wi-Fi 10 s / 60 s / 150 s ; mettre en veille 30 s | Place retrouvée ≤ délai de grâce |

Les résultats iront dans un document d'exploitation créé à partir du modèle OPS-0000.

## 7. Décisions
| Sujet | Décision | ADR |
|---|---|---|
| Serveur | Node.js 26 LTS + TypeScript | [0003](../adr/ADR-0003-server-runtime-nodejs.md) |
| Transport | Socket.IO | [0004](../adr/ADR-0004-realtime-transport-socketio.md) |
| Hébergement | VM personnelle (Docker Compose) | [0011](../adr/ADR-0011-hosting-continuous-deployment.md) |
| Base | PostgreSQL + Prisma, sur la VM | [0012](../adr/ADR-0012-database-postgresql.md) |

## 8. Sources
Consultées le 2026-11-24.
- [Node.js — Releases](https://nodejs.org/about/releases/) et [endoflife.date — Node.js](https://endoflife.date/nodejs)
- [Node.js — Evolving the Node.js Release Schedule](https://nodejs.org/en/blog/announcements/evolving-the-nodejs-release-schedule)
- [Socket.IO — Connection state recovery](https://socket.io/docs/v4/connection-state-recovery/)
- [Socket.IO — FAQ](https://socket.io/docs/faq)
- [Render — Deploy for Free](https://render.com/docs/free)
- [Render — Changelog : WebSocket messages et mise en veille](https://render-www.onrender.com/changelog/free-web-services-now-remain-active-while-receiving-websocket-messages)
- [Koyeb — forum communautaire (mise en veille des instances gratuites)](https://community.koyeb.com/t/deployment-keeps-sleeping/3300)
- [Koyeb — Light Sleep](https://www.koyeb.com/blog/avoid-cold-starts-with-scale-to-zero-light-sleep)
- [Cloudflare Pages — Limits](https://developers.cloudflare.com/pages/platform/limits)
- [Cloudflare Pages — Preview deployments](https://developers.cloudflare.com/pages/configuration/preview-deployments/)
- [Neon — Free plan limits and quotas](https://neon.com/faqs/free-plan-limits-and-quotas)
