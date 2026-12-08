# ADR-0008 — Répartition de l'autorité entre serveur et jeux

Retour à l'[index des ADR](README.md)

## Statut
Accepté

## Contexte
Deux exigences du sujet semblent opposées :
- « Le serveur fait autorité : il valide les actions des joueurs, pour empêcher la triche par un client modifié » (section 03-B).
- Le SDK n'est pas un moteur de jeu. Les jeux utilisent leur propre bibliothèque, et un développeur extérieur crée un jeu « sans toucher au code de la plateforme » (section 02-E).

La question : où tourne la logique de chaque jeu, et que valide le serveur ?

> [!IMPORTANT]
> **Point à préparer pour la soutenance**
>
> Le jury posera sans doute la question « où est l'autorité ? ». Cet ADR donne la réponse.

## Options étudiées

### Option A — Logique de jeu sur la console, validation de plateforme sur le serveur
Le jeu tourne dans la console (iframe). Le serveur valide tout ce qui est commun à tous les jeux. Chaque jeu déclare dans son manifeste le schéma de ses actions.
- **Avantages :** un jeu reste un simple paquet front-end ; aucun code externe ne tourne sur le serveur ; les téléphones (les clients les plus faciles à modifier) sont contrôlés.
- **Inconvénients :** une règle propre à un jeu (par exemple un coup d'échecs illégal) est vérifiée par la console, pas par le serveur.

### Option B — Logique de jeu entièrement sur le serveur
Chaque jeu fournit un module serveur. La console affiche seulement l'état.
- **Avantages :** autorité totale du serveur.
- **Inconvénients :** chaque jeu externe exécute du code sur le serveur (risque de sécurité, isolation difficile) ; plus de latence pour les jeux d'action ; beaucoup plus de travail.

### Option C — Hybride : option A + module serveur facultatif
Un jeu peut ajouter un petit module de règles (fonction pure `validateAction(state, action)`) exécuté par le serveur.
- **Avantages :** autorité serveur sur les règles sensibles (tour par tour, informations privées).
- **Inconvénients :** exécution de code de jeu sur le serveur, à isoler ; complexité.

## Décision
La version 1 applique l'**option A** : la logique de chaque jeu tourne sur la console, et le serveur valide tout ce qui est commun à la plateforme. L'option C reste une évolution possible pour le jeu au tour par tour.

Pour chaque action, le serveur vérifie :
1. Le joueur appartient au salon et sa session est valide.
2. Le message respecte le schéma du protocole ([ADR-0005](ADR-0005-message-validation-zod.md)).
3. L'action correspond à un composant de la **manette actuellement affichée** chez ce joueur (pas de bouton « A » s'il n'y a pas de bouton A).
4. Les valeurs sont dans les bornes (joystick entre -1 et 1, texte de longueur limitée et filtré).
5. Si le jeu utilise le service de tours du SDK : c'est bien le tour de ce joueur.
6. Le débit reste sous la limite (30 messages/s par joueur, valeur à confirmer par les tests de charge).
7. Seul l'hôte peut lancer, mettre en pause ou arrêter une partie, et exclure un joueur.

Le serveur garde aussi les données sensibles de plateforme : scores enregistrés, succès, informations privées (un message privé ne part que vers le téléphone ciblé).

## Conséquences

### Positives
- La triche par un téléphone modifié est bloquée au niveau plateforme.
- Le SDK reste simple pour un développeur extérieur.

### Négatives et compromis
- La console est de confiance pour les règles de chaque jeu. Ce compromis est expliqué dans la documentation technique.
- Les scores envoyés par la console sont acceptés si leur format est valide.

## Notes de mise en œuvre
- Le manifeste déclare les actions possibles par disposition de manette.

> [!NOTE]
> **Note précisée le 2026-12-05**
>
> Le manifeste ne déclare plus les actions par disposition. Il déclare les types de composants utilisés (`controllerComponents`), et le serveur refuse une disposition qui contient un autre type. La règle 3 reste inchangée. Voir [le manifeste d'un jeu](../architecture/CONTROLLERS_AND_SDK.md#5-manifeste-dun-jeu).
- Tests obligatoires : un test par règle de validation ci-dessus (section 03-B, « validation des actions côté serveur »).

## Documents liés
- [Sécurité](../architecture/SECURITY.md)
- [Manettes et SDK](../architecture/CONTROLLERS_AND_SDK.md)
