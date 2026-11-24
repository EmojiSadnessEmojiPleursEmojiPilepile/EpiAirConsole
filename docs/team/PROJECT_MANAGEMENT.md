# Gestion de projet

Retour à la [documentation](../README.md)

## 1. Objectif
Le sujet exige (section 03-B) un tableau GitHub Projects lié au dépôt, configuré et tenu à jour du début à la fin. Les tâches sont des issues, avec un responsable, un label et un statut, découpées en milestones ou en itérations. Le sujet demande aussi des issues « good first issue » et une roadmap visible.

## 2. Tableau GitHub Projects

### Statuts
| Statut | Sens |
|---|---|
| Backlog | Idée ou tâche pas encore prête |
| Prêt | Issue claire, estimée, sans dépendance bloquante |
| En cours | Branche créée, travail commencé |
| En revue | PR ouverte |
| Terminé | PR mergée dans `dev` (voir la définition de « terminé » dans la [charte d'équipe](TEAM_CHARTER.md#6-définition-de--terminé-)) |
| Bloqué | Impossible d'avancer ; la raison est écrite dans l'issue |

### Champs personnalisés
| Champ | Valeurs |
|---|---|
| Priorité | M, S, C (voir [priorités](../scope/PLATFORM_REQUIREMENTS.md#3-priorités)) |
| Taille | XS (< 1 h), S (½ jour), M (1 jour), L (2–3 jours), XL (à découper) |
| Itération | Sprint 1 à Sprint 5 |
| Domaine | Console, Manette, Serveur, SDK, Jeu, Accessibilité, Docs, CI/CD, Identité |

### Vues
- **Tableau** par statut (suivi quotidien).
- **Roadmap** par itération et milestone (exigée par le sujet).
- **Par personne** (charge de chacun).

## 3. Labels
| Label | Usage |
|---|---|
| `type: feature` | Nouvelle fonction |
| `type: bug` | Défaut |
| `type: docs` | Documentation |
| `type: tests` | Tests seuls |
| `type: ci` | Pipeline |
| `type: refactor` | Restructuration sans changement de comportement |
| `area: console` · `area: controller` · `area: server` · `area: sdk` · `area: game` · `area: identity` | Domaine |
| `a11y` | Lié à l'accessibilité |
| `security` | Lié à la sécurité |
| `good first issue` | Tâche simple pour un nouvel arrivant (exigé par le sujet) |
| `blocked` | En attente d'une décision ou d'une autre issue |
| `adr` | Demande une décision d'architecture |

## 4. Milestones et sprints (proposé)
Sprints de deux semaines, du lundi au dimanche.

| Sprint | Dates | Milestone | Objectif |
|---|---|---|---|
| Sprint 1 | 24 nov. – 7 déc. 2026 | `v0.1.0` Socle | Squelette du dépôt, VM prête, CI, salon + une manette, simulateur |
| Sprint 2 | 8 – 21 déc. 2026 | `v0.2.0` Follow-up | Reconnexion, changement d'hôte, SDK minimal, premier jeu jouable, démo du follow-up |
| Sprint 3 | 22 déc. 2026 – 4 janv. 2027 | — | Vacances : charge réduite, à convenir dans l'équipe |
| Sprint 4 | 5 – 18 janv. 2027 | `v0.3.0` Jeux | Trois jeux jouables, comptes, catalogue, classements |
| Sprint 5 | 19 janv. – soutenance | `v1.0.0` Soutenance | Audit d'accessibilité, tests de charge, documentation, répétition de la démo |

## 5. Écrire une issue
1. Utilise un modèle d'issue du dépôt (fonction, bug, documentation).
2. Écris un titre court à l'infinitif ou au présent : « Ajouter le composant joystick ».
3. Cite les exigences concernées (`PF-CTL-05`, `GR-10`…).
4. Écris des critères d'acceptation vérifiables.
5. Remplis le responsable, les labels, la priorité, la taille et l'itération.
6. Découpe toute issue de taille XL.

## 6. Rituels
| Rituel | Quand | Durée | Contenu |
|---|---|---|---|
| Point d'équipe | [Jour à fixer], chaque semaine | 30 min | Avancement, blocages, priorités |
| Planification de sprint | Premier jour du sprint | 45 min | Choix des issues du sprint |
| Revue et rétrospective | Dernier jour du sprint | 45 min | Démo, ce qui marche, ce qui change |
| Tag de version | Fin de milestone | — | PR `dev` → `main`, tag, CHANGELOG |
