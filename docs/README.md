# Documentation

Ce dossier contient la documentation du projet, en Markdown.

## Arborescence
```text
docs/
├── adr/            Décisions d'architecture
├── scope/          Cadrage : périmètre, exigences, glossaire
├── team/           Organisation de l'équipe
├── standards/      Conventions et règles de qualité
├── architecture/   Architecture, données, protocole, SDK, sécurité
├── benchmarks/     Comparaisons techniques
└── operations/     CI/CD, exploitation, résultats de tests
```

## Cadrage
- [Périmètre du projet](scope/SCOPE.md)
- [Exigences de la plateforme](scope/PLATFORM_REQUIREMENTS.md)
- [Exigences des jeux](scope/GAME_REQUIREMENTS.md)
- [Glossaire](scope/GLOSSARY.md)

## Équipe
- [Charte d'équipe](team/TEAM_CHARTER.md) (rôles, décisions, conflits, définition de « terminé »)
- [Gestion de projet](team/PROJECT_MANAGEMENT.md) (GitHub Projects, labels, sprints)

## Décisions
- [Index des ADR](adr/README.md) — 14 ADR acceptés

## Standards
- [Index des standards](standards/README.md)
- [Conventions Git](standards/GIT_CONVENTIONS.md) (commits, branches, PR, issues, versions)
- [Conventions de nommage](standards/NAMING_CONVENTIONS.md)
- [Qualité du code](standards/CODE_QUALITY.md)
- [Conventions de tests](standards/TESTING_CONVENTIONS.md)
- [Stratégie d'accessibilité](standards/ACCESSIBILITY_STRATEGY.md)

## Technique
- [Architecture](architecture/ARCHITECTURE.md)
- [Modèle de données](architecture/DATA_MODEL.md)
- [Protocole temps réel](architecture/REALTIME_PROTOCOL.md)
- [Manettes et SDK](architecture/CONTROLLERS_AND_SDK.md)
- [Sécurité et robustesse](architecture/SECURITY.md)
- [Benchmark du back-end et de l'hébergement](benchmarks/BACKEND_BENCHMARK.md)
- [CI/CD](operations/CI_CD.md)

## Modèles
| Modèle | Pour |
|---|---|
| [ADR-0000](adr/ADR-0000-TEMPLATE.md) | Décision d'architecture |

## À rédiger plus tard
| Document | Quand | Modèle |
|---|---|---|
| Documentation utilisateur (hôte, joueur, FAQ, dépannage, règles des jeux) | Sprint 4–5 | — |
| Guide du développeur de jeux + tutoriel complet | Quand le SDK est stable | — |
| Guide de prise en main (onboarding, « où se trouve quoi ») | Après le squelette du dépôt | TEAM-0000 |
| Résultats des tests de charge | Sprint 4–5 | OPS-0000 |
| Audit et déclaration d'accessibilité | Sprint 5 | AUDIT-0000 |
| Mini charte graphique, identité sonore, crédits des ressources | Après la direction artistique | ID-0000 |
| README, CONTRIBUTING, CHANGELOG, CODE_OF_CONDUCT, LICENSE, `.env.example` | Squelette du dépôt | — |
