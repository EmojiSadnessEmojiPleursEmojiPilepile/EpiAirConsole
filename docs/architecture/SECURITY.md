# Sécurité et robustesse

Retour à l'[architecture](ARCHITECTURE.md)

## 1. Exigences du sujet
| Exigence | Section | Réponse |
|---|---|---|
| Le serveur fait autorité | 03-B | Section 2 |
| Limitation du nombre de messages | 03-B | Section 4 |
| Codes de salon non devinables | 03-B | Section 3 |
| Exclusion d'un joueur par l'hôte | 03-B | `room:kick`, section 5 |
| Mots de passe hachés, sessions sécurisées | 03-B | Section 7 |
| Pseudos et textes filtrés avant affichage | 01-C | Section 6 |
| Aucun secret dans le dépôt ni dans l'historique | 03-B | Section 8 |
| Données minimales | 01-C | [Modèle de données](DATA_MODEL.md) |

## 2. Menaces principales
| Menace | Exemple | Protection |
|---|---|---|
| Client modifié | Une manette envoie un score ou une action impossible | Validation serveur ([ADR-0008](../adr/ADR-0008-authority-split.md)) |
| Inondation de messages | Script qui envoie 10 000 messages/s | Limitation de débit, coupure de la connexion |
| Devinette de codes | Script qui essaie tous les codes | Codes longs + limite d'essais par adresse IP |
| Usurpation de place | Reprendre la place d'un autre joueur | `sessionToken` secret, jamais diffusé |
| Contenu offensant | Pseudo injurieux affiché sur la TV | Filtre de texte |
| Injection HTML | Pseudo `<img onerror=…>` | Rendu en texte (Vue échappe par défaut) ; jamais `v-html` sur une donnée de joueur |
| Jeu malveillant | Un jeu tente de lire la console | iframe sandbox ([ADR-0007](../adr/ADR-0007-game-isolation-iframe.md)) |
| Fuite de données par un jeu importé | Un jeu envoie les pseudos vers un serveur extérieur | CSP `connect-src 'none'` ([ADR-0017](../adr/ADR-0017-external-game-import.md)) |
| Archive piégée | Une release contient un chemin `../`, un lien symbolique ou une archive énorme | Vérification de l'archive par le serveur, section 11 |
| Hameçonnage dans un jeu importé | Un faux écran « connecte-toi » dans le jeu | Import réservé à la console et à l'hôte, bandeau « Jeu non vérifié » |
| Contournement de l'import | Charger n'importe quel site comme « jeu local » pour éviter la vérification | Mode développeur, console et hôte seulement, adresses locales seulement, bandeau « Jeu local » ([ADR-0021](../adr/ADR-0021-sdk-distribution.md)) |
| Faux joueurs | Une personne remplit son salon de manettes simulées sur la console en ligne | Simulateur limité au salon de cette console, 8 joueurs au maximum, limitation de débit, badge « Simulée » ([ADR-0020](../adr/ADR-0020-controller-simulator.md)) |
| Vol de session de compte | Lecture du cookie par un script | Cookie `HttpOnly`, `Secure`, `SameSite=Lax` |

## 3. Codes de salon
- **8 chiffres** (`0` à `9`) : 100 millions de combinaisons. Affichage en deux groupes de 4 (`4827 1593`) ; l'espace n'est pas saisie.
- Chiffres seulement : aucune lettre ambiguë (`0/O`, `5/S`, `8/B`…), et la manette ouvre le clavier numérique (`inputmode="numeric"`).
- La console est accessible depuis Internet ([ADR-0011](../adr/ADR-0011-hosting-continuous-deployment.md)) : être sur le même réseau n'est pas une protection. Avec 100 salons ouverts et la limite d'essais ci-dessous, une adresse IP trouve un salon au hasard environ tous les 70 jours.
- Tirage par un générateur cryptographique (`crypto.randomInt`).
- Un code n'est réutilisé qu'après la fermeture du salon.
- Limite d'essais de `room:join` : **10 échecs par minute et par adresse IP (proposé)**, puis attente.
- Le code est affiché en zoundbro eYe/FS (Atkinson Hyperlegible Next en mode accessible) et lu à voix haute sur demande, pour l'accessibilité. Le QR code reste le moyen principal pour rejoindre.

## 4. Limitation de débit
| Flux | Limite | Au-delà |
|---|---|---|
| Messages d'une manette | 30 messages/s, rafale de 10 (proposé) | Message ignoré + `error` (`rate-limited`) |
| Dépassement répété (proposé : 5 s de suite) | — | Déconnexion de la socket |
| Création de salons | 5 par minute et par adresse IP (proposé) | Refus |
| Connexion à un compte | 5 échecs par 15 min et par compte (proposé) | Attente |

Algorithme : seau à jetons (token bucket) par joueur. Testé avec une horloge simulée.

## 5. Exclusion
- Seul l'hôte peut exclure (`room:kick`).
- Le `sessionToken` du joueur exclu est invalidé : il ne peut pas revenir avec `room:resume`.
- Il peut rejoindre à nouveau avec le code comme un nouveau joueur, sauf si l'hôte change le code.

## 6. Filtrage des textes
Appliqué par le serveur à tous les pseudos et à toutes les saisies de texte, avant toute diffusion.
1. Normalisation Unicode (NFKC), suppression des caractères invisibles et de contrôle.
2. Longueur : pseudo 2 à 16 caractères ; saisie de jeu selon `maxLength` du composant (plafond **proposé** : 120).
3. Liste de mots interdits en français et en anglais, comparée après mise en minuscules, retrait des accents et remplacement des substitutions courantes (`4` → `a`, `3` → `e`, `@` → `a`…).
4. Pseudo refusé : la manette demande un autre pseudo. Texte de jeu : mots masqués (`***`).

Tests unitaires obligatoires (sujet 03-B) : mots interdits, variantes, faux positifs connus (un mot correct qui contient un mot interdit).

## 7. Comptes
- Mots de passe : **argon2id**, jamais en clair, jamais dans les logs.
- Longueur minimale du mot de passe : 10 caractères (proposé). Pas de règles de composition imposées.
- Session : identifiant aléatoire dans un cookie `HttpOnly`, `Secure`, `SameSite=Lax` ; expiration **30 jours (proposé)** ; suppression à la déconnexion.
- La connexion WebSocket d'un joueur avec compte vérifie le cookie au moment du `room:join`.
- Vérification de l'en-tête `Origin` sur les connexions WebSocket et les requêtes de l'API.

## 8. Secrets et dépendances
- Aucun secret dans le code : variables d'environnement documentées dans `.env.example` (valeurs factices).
- Secrets de déploiement dans les secrets GitHub ; secrets d'exécution dans le fichier `.env` de la VM, hors dépôt ([ADR-0011](../adr/ADR-0011-hosting-continuous-deployment.md)).
- Analyse des secrets dans la CI (par exemple gitleaks) et protection « push protection » de GitHub.
- Dependabot pour les mises à jour de sécurité.
- Le binaire et les fichiers compilés actuels (`src/back/serv`) sont retirés du dépôt.

## 9. VM de production
- Accès SSH par clé uniquement ; connexion par mot de passe désactivée.
- Utilisateur de déploiement dédié, sans mot de passe.
- Pare-feu : ports 22, 80 et 443 seulement. PostgreSQL n'est pas exposé sur Internet.
- HTTPS obligatoire (reverse proxy, certificat automatique) : sessions `Secure` et capteurs iOS en dépendent.
- Mises à jour de sécurité du système appliquées chaque semaine (proposé).
- Sauvegarde quotidienne de la base, gardée 7 jours (proposé).

## 10. Robustesse
| Situation | Comportement attendu |
|---|---|
| Jeu planté ou bloqué | Retour à l'écran d'attente, salon gardé ([ADR-0007](../adr/ADR-0007-game-isolation-iframe.md)) |
| Serveur ou VM redémarré | Salons perdus ; consoles et manettes affichent « Connexion perdue » et proposent de créer ou rejoindre un nouveau salon |
| Base de données indisponible | Le jeu en invité continue ; les fonctions de compte affichent un message clair |
| Salon inactif | Fermeture après le délai d'inactivité |
| Message invalide | Refusé, journalisé (sans données personnelles), jamais transmis |
| Import refusé | La console affiche la raison (archive trop grande, manifeste invalide…) ; aucun fichier n'est gardé |

## 11. Jeux importés
Un jeu extérieur est importé depuis une release GitHub ([ADR-0017](../adr/ADR-0017-external-game-import.md)). Son code et son contenu ne sont pas de confiance.

Vérification de l'archive par le serveur :
1. Refuser une archive plus grande que la taille maximale : 50 Mo, pour l'archive et pour le jeu décompressé (`IMPORT_MAX_MB`).
2. Refuser un chemin qui sort du dossier du jeu (`../`, chemin absolu) et tout lien symbolique.
3. Limiter le nombre de fichiers (500, `IMPORT_MAX_FILES`) et accepter seulement une liste d'extensions.
4. Valider `manifest.json` avec le schéma Zod. Vérifier que le fichier d'entrée et le fichier de crédits existent.
5. Stocker le jeu dans un dossier propre à sa version (`<id>/<version>/` dans `IMPORTED_GAMES_DIR`). Ne jamais écraser une version déjà importée. Le fichier `<id>/current` donne la version servie.

Exécution :
- iframe sandbox sans `allow-same-origin` ([ADR-0007](../adr/ADR-0007-game-isolation-iframe.md)).
- CSP `connect-src 'none'` : le jeu ne parle qu'à la console, par le SDK. Les ressources viennent seulement des fichiers du jeu, de la banque d'assets et du SDK servi par la console (`/sdk/`, [ADR-0021](../adr/ADR-0021-sdk-distribution.md)).
- Seuls la console et l'hôte du salon peuvent importer un jeu. La console affiche le bandeau « Jeu non vérifié ».
- Le contenu d'un jeu importé n'est pas filtré : le bandeau prévient les joueurs.

Tests : archive avec un chemin `../`, archive trop grande, manifeste invalide, jeu qui tente une requête réseau.

Jeu local (mode développeur, [ADR-0021](../adr/ADR-0021-sdk-distribution.md)) :
- Seuls la console et l'hôte chargent un jeu local, et seulement en mode développeur.
- La console accepte seulement les adresses locales (`localhost`, `127.0.0.1`, `[::1]`). Sinon, ce chargement contournerait la vérification de l'import.
- Le jeu tourne dans la même iframe sandbox. La console affiche le bandeau « Jeu local ».
- Tests : adresse non locale refusée ; chargement refusé hors du mode développeur ou par un joueur qui n'est pas l'hôte.
