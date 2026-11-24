# Périmètre du projet

Retour à la [documentation](../README.md)

## 1. Vision
**CAPSLOCK** (VERR MAJ en français) est une console de jeux dans le navigateur. La console s'ouvre sur un ordinateur ou une télévision. Chaque joueur rejoint la partie avec son smartphone, qui devient sa manette. Il n'y a rien à installer et rien à acheter.

Le cœur du produit est la **plateforme** : salons, communication en temps réel, manettes dynamiques et kit de développement (SDK). Les trois jeux livrés prouvent que la plateforme fonctionne.

> **Completely Absurd, Partly Serious, Living-room Olympics Console Kit**

## 2. Objectifs
1. Un groupe d'amis lance une partie en moins d'une minute : ouvrir la console, scanner le QR code, jouer.
2. Moins de 100 ms entre l'appui sur la manette et la réaction à l'écran, en réseau local.
3. Un développeur extérieur crée un petit jeu jouable à plusieurs avec le seul guide du SDK.
4. Une personne en situation de handicap visuel, moteur, auditif ou cognitif peut utiliser la console, la manette et au moins un jeu.
5. Un nouvel arrivant lance la console, rejoint un salon avec le simulateur et lance les tests en moins de 15 minutes.

## 3. Dans le périmètre (obligatoire)
| Domaine | Contenu | Détail |
|---|---|---|
| Identité | Nom, logo, mini charte graphique (1–2 pages), identité sonore minimale | À rédiger plus tard |
| Console | Salon, code court + QR code, écran d'attente, catalogue, fin de partie | [PF-CON](PLATFORM_REQUIREMENTS.md#41-console) |
| Temps réel | Serveur, < 100 ms, 8 joueurs, plusieurs salons, reconnexion, changement d'hôte, fermeture des salons inactifs | [PF-RT](PLATFORM_REQUIREMENTS.md#42-salons-et-temps-réel) |
| Manettes | 7 composants, capteurs, vibration, changement en cours de partie | [Manettes et SDK](../architecture/CONTROLLERS_AND_SDK.md) |
| SDK | SDK écran et SDK manette, manifeste, options d'accessibilité, mode développeur, isolation | [PF-SDK](PLATFORM_REQUIREMENTS.md#44-sdk-et-jeux) |
| Jeux | 3 jeux originaux (action, soirée, tour par tour), dont 1 jouable sans la vue | [Exigences des jeux](GAME_REQUIREMENTS.md) |
| Profils | Jeu en invité ; compte facultatif (historique, statistiques, avatar, favoris, classements, succès) | [PF-PRO](PLATFORM_REQUIREMENTS.md#45-joueurs-et-profils) |
| Qualité | Accessibilité, dépôt propre, sécurité, tests, CI/CD | [Standards](../standards/README.md) |
| Documentation | Utilisateur, technique, guide du développeur de jeux avec tutoriel | Ce dossier |

## 4. Bonus (valorisé, non obligatoire)
- Mode spectateur.
- Parties entre salons distants.
- Quatrième jeu.

Règle : aucun bonus ne commence tant que les exigences « M » ne sont pas terminées et testées.

## 5. Hors périmètre
- Application mobile installable (la manette est une page web).
- Paiement, achat intégré, publicité (règle d'or du sujet).
- Diffusion publique du produit en dehors du projet.
- Matchmaking en ligne avec des inconnus.
- Chat vocal ou vidéo.
- Éditeur de jeux dans le navigateur.

## 6. Contraintes
| Contrainte | Source |
|---|---|
| Marque originale ; aucune reprise d'AirConsole ; aucune référence à Epitech | Sujet 01-C |
| Jeux originaux ; ressources originales ou sous licence libre, et créditées | Sujet 01-C |
| On joue sans compte ; textes des joueurs filtrés | Sujet 01-C |
| WCAG 2.2 AA (interfaces), Game Accessibility Guidelines (jeux) | Sujet 03-A |
| TypeScript uniquement ; Vite + Vue | [ADR-0002](../adr/ADR-0002-frontend-vite-vue-typescript.md) |
| Usage de l'IA déclaré ; chaque membre explique tout le code | Sujet 03-D |
| Hébergement gratuit : VM personnelle | Sujet 03-B, [ADR-0011](../adr/ADR-0011-hosting-continuous-deployment.md) |
| Équipe de 3, 100 % à distance | Slides du module |

## 7. Livrables
| Livrable | Contenu attendu |
|---|---|
| Console | Salons, catalogue, profils, classements, écran de fin de partie |
| Serveur temps réel | Salons, reconnexion, validation des actions, tests de charge documentés |
| SDK | Écran et manette, composants, options d'accessibilité, mode développeur |
| Jeux | Trois jeux originaux de genres différents, dont un jouable sans la vue |
| Manette | Web, sans installation, iOS et Android, capteurs et vibration |
| Environnement en ligne | Console, manette et serveur déployés automatiquement ; URL dans le README |
| Dépôt GitHub | Fichiers obligatoires, tests, CI/CD, tableau GitHub Projects |
| Identité | Mini charte graphique et identité sonore |
| Documentation | Utilisateur, technique, guide du développeur de jeux |
| Accessibilité | Audit (console et manette) et déclaration |
| Usage de l'IA | Section dans le README |
| Soutenance | Partie en direct avec le jury, démo du SDK, parcours accessible, questions sur le code |

## 8. Calendrier
| Date | Étape | Source |
|---|---|---|
| 19 octobre 2026 | Lancement | Sujet |
| Courant décembre 2026 | Follow-up facultatif (démo de l'existant) | Sujet |
| Fin janvier 2027 | Soutenance | Sujet |
| Courant février 2027 | Rattrapage (projets non aboutis) | Sujet |

Proposition d'étapes (à valider, détail dans [gestion de projet](../team/PROJECT_MANAGEMENT.md)) :

| Version | Date cible | Contenu |
|---|---|---|
| `v0.1.0` | 7 décembre 2026 | Socle : dépôt, CI, VM et déploiement, salon, une manette simple, simulateur |
| `v0.2.0` | 21 décembre 2026 | Démo du follow-up : reconnexion, changement d'hôte, SDK minimal, premier jeu jouable |
| `v0.3.0` | 11 janvier 2027 | Trois jeux jouables, comptes, catalogue complet |
| `v1.0.0` | 25 janvier 2027 | Accessibilité auditée, tests de charge, documentation complète |

## 9. Risques
| Risque | Impact | Réponse |
|---|---|---|
| Trop de jeux ou de fonctions pour le temps restant (environ 9 semaines) | Élevé | Priorités MoSCoW ; aucun bonus avant les « M » |
| Reconnexion fragile sur iOS (veille, arrière-plan) | Élevé | Tests sur vrais iPhone dès `v0.1.0` |
| Vibration non disponible sur Safari iOS | Moyen | Retour visuel et sonore de remplacement |
| Polices démo sans accents ni chiffres | Moyen | Police de secours ; voir direction artistique |
| VM personnelle indisponible (panne, coupure, mauvaise configuration) | Moyen | Sauvegardes ; vérifier la VM avant la soutenance ; lancement local prêt en secours |
| Un membre ne peut pas expliquer une partie du code | Élevé | Revue croisée ; fiches de PR dans le coffre |

## 10. Documents liés
- [Exigences de la plateforme](PLATFORM_REQUIREMENTS.md)
- [Exigences des jeux](GAME_REQUIREMENTS.md)
- [Glossaire](GLOSSARY.md)
