# ADR-0009 — Outils de test

Retour à l'[index des ADR](README.md)

## Statut
Accepté

## Contexte
Le sujet exige (section 03-B) :
- des tests unitaires ou fonctionnels sur le cycle de vie d'un salon, le SDK, la logique des trois jeux, la validation côté serveur et le filtrage des textes ;
- des tests de bout en bout qui simulent une partie complète : une console et plusieurs manettes sur **navigateurs mobiles émulés** (Playwright, Cypress…) ;
- un lancement en une seule commande ;
- des tests de charge avec des robots, résultats documentés.

## Options étudiées

### Tests unitaires et fonctionnels
| Option | Avantages | Inconvénients |
|---|---|---|
| **Vitest** | Même configuration que Vite ; rapide ; compatible Jest ; tests de composants Vue avec Vue Test Utils | — |
| Jest | Très connu | Configuration en plus pour TypeScript et Vite |

### Tests de bout en bout
| Option | Avantages | Inconvénients |
|---|---|---|
| **Playwright** | Profils d'appareils mobiles intégrés (iPhone avec WebKit, Pixel avec Chromium) ; plusieurs pages dans un même test (une console + N manettes) ; intégration axe pour l'accessibilité | — |
| Cypress | Bonne interface de débogage | Un seul onglet par test : difficile de simuler une console et plusieurs manettes en même temps ; pas de WebKit stable |

### Tests de charge
| Option | Avantages | Inconvénients |
|---|---|---|
| **Robots maison** (Node.js + client Socket.IO) | Utilisent le vrai protocole et le SDK manette ; scénarios réalistes (rejoindre, envoyer des entrées, se déconnecter) | À écrire |
| Artillery | Rapports intégrés | Scénarios moins proches du vrai protocole |
| k6 | Très performant | Scripts en JavaScript (règle « TypeScript uniquement ») ; support Socket.IO limité |

## Décision
- **Vitest** pour les tests unitaires et fonctionnels (serveur, protocole, SDK, logique des jeux, composants Vue).
- **Playwright** pour les tests de bout en bout et les contrôles automatiques d'accessibilité (axe).
- **Robots maison** en TypeScript dans `tools/load-test/` pour les tests de charge.

## Conséquences

### Positives
- `npm test` lance Vitest dans tous les paquets ; `npm run test:e2e` lance Playwright ; `npm run test:all` lance les deux (une seule commande).
- Un test de bout en bout ouvre une console (Chromium bureau) et trois manettes (deux iPhone WebKit, un Android Chromium).

### Négatives et compromis
- L'émulation ne remplace pas un vrai téléphone : capteurs, vibration et VoiceOver se testent à la main (voir [stratégie d'accessibilité](../standards/ACCESSIBILITY_STRATEGY.md)).
- Les navigateurs Playwright (WebKit compris) doivent être installés en CI.

## Notes de mise en œuvre
- Conventions détaillées : [conventions de tests](../standards/TESTING_CONVENTIONS.md).
- Seuil de couverture : 70 % sur `apps/server`, `packages/protocol` et les SDK.

## Documents liés
- [Conventions de tests](../standards/TESTING_CONVENTIONS.md)
- [CI/CD](../operations/CI_CD.md)
