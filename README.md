# CAPSLOCK

<!-- Badge CI : à activer quand .github/workflows/ci.yml existe.
![CI](https://github.com/EmojiSadnessEmojiPleursEmojiPilepile/EpiAirConsole/actions/workflows/ci.yml/badge.svg)
-->

**CAPSLOCK** *Completely Absurd, Partly Serious, Living-room Olympics Console Kit*  
**VERR MAJ** *Vraiment Étrange, Relativement Rigoureuse, Machine À Jeux*

CAPSLOCK est une console de jeux dans le navigateur. La console s'ouvre sur un ordinateur ou sur une télévision. Chaque joueur rejoint la partie avec son smartphone, qui devient sa manette. 

Le cœur du produit est la plateforme : les salons, la communication en temps réel, les manettes dynamiques et le kit de développement (SDK). Trois jeux originaux montrent que la plateforme fonctionne.

## Sommaire
- [Fonctionnalités](#fonctionnalités)
- [Prérequis](#prérequis)
- [Installation](#installation)
- [Lancement](#lancement)
- [Tests](#tests)
- [Structure du dépôt](#structure-du-dépôt)
- [Documentation](#documentation)
- [Pour contribuer](#pour-contribuer)
- [Équipe](#équipe)
- [Licence](#licence)

## Fonctionnalités
- La console crée un salon avec un code court et un QR code.
- Le joueur utilise le navigateur de son téléphone comme manette, sans application.
- Le serveur relie la console et les manettes en temps réel, jusqu'à huit joueurs.
- Un joueur déconnecté retrouve sa place. Si l'hôte part, un autre joueur devient l'hôte.
- Chaque jeu décrit sa manette : boutons, joystick, capteurs, vibration.
- À partir du guide du SDK, un développeur peut créer un jeu multijoueur.
- Les interfaces respectent WCAG 2.2 AA.
- Le joueur joue en invité. Un compte facultatif garde son historique et ses statistiques.

## Prérequis
- [Node.js](https://nodejs.org/) 26 (LTS), avec npm.
- [Git](https://git-scm.com/).
- [Docker](https://www.docker.com/) et Docker Compose, pour le lancement complet. En développement, Docker est facultatif.
- Un smartphone sur le même réseau Wi-Fi que l'ordinateur, pour les contrôles (ou le simulateur de manettes).

## Installation
1. Clone le dépôt :
   ```bash
   git clone https://github.com/EmojiSadnessEmojiPleursEmojiPilepile/EpiAirConsole.git
   cd EpiAirConsole
   ```
2. Installe les dépendances :
   ```bash
   npm ci
   ```
3. Copie le fichier d'environnement :
   ```bash
   cp .env.example .env
   ```
   Les valeurs par défaut suffisent pour le développement. Le fichier `.env.example` décrit chaque variable.
4. Installe le navigateur des tests de bout en bout :
   ```bash
   npx playwright install chromium
   ```

## Lancement
1. *(Facultatif — comptes uniquement)* Si tu veux activer la base de données PostgreSQL en local, lance le conteneur puis applique les migrations (le mode invité fonctionne sans base de données) :
   ```bash
   docker compose up -d --wait postgres
   npm run db:deploy -w @capslock/server
   ```
2. Depuis la racine du dépôt, lance la console, la manette et le serveur ensemble :
   ```bash
   npm run dev
   ```
   Ne lance pas seulement `npm run dev` depuis `apps/console` : le proxy de la console relaie `/controller/` vers le serveur Vite de la manette sur le port 5174.
3. Ouvre l'adresse de la console. Le terminal affiche cette adresse.
4. Pour rejoindre le salon sans téléphone, coche « Mode développeur » dans les réglages de la console. Puis clique sur « Ajouter une manette ».
5. Pour jouer avec un smartphone, scanne le QR code de la console. Le téléphone doit être sur le même réseau.

### Lancement avec Docker Compose

Depuis la racine du dépôt, construis et démarre l'application :

```bash
docker compose up --build -d
```

Sur l'ordinateur qui héberge Docker, ouvre `http://localhost:3000`. Pour un appareil sur le même réseau, utilise l'adresse IP locale de cet ordinateur, par exemple `http://192.168.1.20:3000` — pas `localhost` — puis scanne le QR code affiché. Si la connexion échoue, vérifie que le pare-feu de l'ordinateur autorise les connexions entrantes sur le port 3000.

En mode Docker, utilise bien le port `3000`, pas le port `5173` de Vite : l'application Docker sert directement la console et la manette, sans proxy de développement vers le port 5174.

Pour arrêter l'application :

```bash
docker compose down
```

## Tests
- `npm test` lance les tests unitaires et fonctionnels (Vitest).
- `npm test -- <nom>` lance seulement les fichiers de test dont le nom contient `<nom>`.
- `npm run test:watch` relance les tests à chaque modification du code.
- `npm run test:e2e` lance les tests de bout en bout sur des mobiles émulés. Ces tests contrôlent aussi l'accessibilité (Playwright, axe).
- `npm run test:all` lance tous les tests en une seule commande.
- `npm run lint` analyse le code (ESLint).
- `npm run format:check` vérifie le format du code (Prettier).
- `npm run typecheck` vérifie les types (TypeScript).

La CI lance ces contrôles à chaque pull request. La [documentation CI/CD](docs/operations/CI_CD.md) donne le détail.

## Structure du dépôt
```text
/
├── apps/
│   ├── console/          # Écran principal (télévision ou ordinateur)
│   ├── controller/       # Manette sur le téléphone
│   └── server/           # Serveur temps réel et API des comptes
├── packages/
│   ├── protocol/         # Schémas et types des messages
│   ├── sdk-screen/       # SDK côté écran
│   ├── sdk-controller/   # SDK côté manette
│   └── ui/               # Composants partagés
├── games/                # Un paquet par jeu
├── tools/load-test/      # Robots pour les tests de charge
├── e2e/                  # Tests de bout en bout
├── docs/                 # Documentation
└── .github/              # CI/CD, modèles d'issue et de PR
```


## Documentation
- [Accueil de la documentation](docs/README.md) : liste de tous les documents.
- [Périmètre du projet](docs/scope/SCOPE.md) : vision, objectifs, livrables et calendrier.
- [Architecture](docs/architecture/ARCHITECTURE.md) : composants et flux principaux.
- [Protocole temps réel](docs/architecture/REALTIME_PROTOCOL.md) : messages entre la console, les manettes et le serveur.
- [Manettes et SDK](docs/architecture/CONTROLLERS_AND_SDK.md) : format des manettes et API du SDK.
- [Décisions d'architecture](docs/adr/README.md) : index des ADR.
- [CI/CD](docs/operations/CI_CD.md) : pipeline, déploiement et secrets.

## Pour contribuer
1. Choisis une issue dans le projet.
2. Crée une branche depuis `dev`, au format `<type>/<numéro-issue>-<description-courte>`.
3. Écris tes commits au format `<emoji>(<Message>)`.
4. Ouvre une pull request vers `dev`.
5. Demande la relecture à un autre membre de l'équipe.

Lis le guide [CONTRIBUTING.md](CONTRIBUTING.md) pour plus de précisions.
Les [ADR 0013 et 0014](docs/adr/README.md) donnent les normes de nommage complètes.

## Équipe
*Emoji Sadness Emoji Pleurs Emoji PiléPilé (😥😭💸)*
- [@RodietNicolas](https://github.com/RodietNicolas)
- [@Myskaa78](https://github.com/Myskaa78)
- [@AdrianLalardie](https://github.com/AdrianLalardie)

## Licence
Le code et la documentation utilisent la licence MIT. Le texte complet est dans [LICENSE](LICENSE).

### Ressources tierces
- Liste de mots interdits en français et en anglais : [List of Dirty, Naughty, Obscene, and Otherwise Bad Words](https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words), © 2012–2020 Shutterstock, Inc., sous licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Le serveur la lit sans modification dans le paquet npm `naughty-words`.
