# ADR-0001 — Consigner les décisions d'architecture dans des ADR

Retour à l'[index des ADR](README.md)

## Statut
Accepté

## Contexte
Le sujet demande un « journal des décisions d'architecture (ADR) : contexte, options, choix retenu, conséquences » (section 03-C).

L'équipe compte trois personnes. Chaque membre doit pouvoir expliquer tout le code en soutenance (section 03-D). Une décision prise à l'oral se perd vite.

## Options étudiées

### Option A — ADR au format Markdown, un fichier par décision
- **Avantages :** format exigé par le sujet ; versionné avec le code ; lisible sur GitHub et dans Obsidian.
- **Inconvénients :** demande de la discipline pour tenir l'index à jour.

### Option B — Décisions dans les issues GitHub ou sur Discord
- **Avantages :** aucun effort de rédaction.
- **Inconvénients :** difficile à retrouver ; ne correspond pas au format demandé.

## Décision
L'équipe enregistre chaque décision d'architecture importante dans un ADR.
- Un fichier par décision, numéroté sur 4 chiffres, à partir du modèle [ADR-0000](ADR-0000-TEMPLATE.md).
- Statuts : Proposé, Accepté, Obsolète, Remplacé.
- Un ADR accepté ne change plus. Une nouvelle décision crée un nouvel ADR, qui remplace l'ancien.
- Les ADR sont rédigés d'abord dans le coffre Obsidian, puis copiés dans `docs/adr/` du dépôt par une PR.
- Claude rédige les options et une recommandation. L'équipe décide.

Une décision est « d'architecture » si elle est difficile à annuler ou si elle touche plusieurs parties du projet (stack, protocole, structure, outils de qualité, hébergement, conventions).

## Conséquences

### Positives
- Les choix sont justifiés pour le jury et pour un nouvel arrivant.
- Les questions de soutenance du type « pourquoi ce choix ? » ont une réponse écrite.

### Négatives et compromis
- Temps de rédaction pour chaque décision.
- Deux copies (coffre et dépôt) à garder identiques.

## Notes de mise en œuvre
- Tenir l'[index des ADR](README.md) à jour à chaque ajout.
- Dans le dépôt, convertir les liens `[[...]]` en liens Markdown relatifs.

## Documents liés
- [Index des ADR](README.md)
- [Charte d'équipe](../team/TEAM_CHARTER.md) (prise de décision)
