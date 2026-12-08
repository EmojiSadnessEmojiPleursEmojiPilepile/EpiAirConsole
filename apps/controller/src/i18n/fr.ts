// Tous les textes affichés par la manette. Une autre langue = un autre fichier de même forme.
export const fr = {
  appTitle: 'Manette',
  connection: {
    connecting: 'Connexion au serveur…',
    lost: 'Connexion perdue. Reconnexion en cours…',
  },
  join: {
    title: 'Rejoindre un salon',
    codeLabel: 'Code du salon',
    codeHint: '8 chiffres, affichés sur la console.',
    nicknameLabel: 'Pseudo',
    nicknameHint: '2 à 16 caractères.',
    submit: 'Rejoindre',
    submitting: 'Connexion…',
    invalidCode: 'Le code du salon a 8 chiffres.',
    invalidNickname: 'Le pseudo a 2 à 16 caractères.',
  },
  resuming: 'Retour dans le salon…',
  lobby: {
    title: 'Salon',
    you: 'toi',
    host: 'hôte',
    youAreHost: "Tu es l'hôte du salon.",
    disconnected: 'déconnecté',
    players: (count: number) => `Joueurs (${count})`,
    waiting: "En attente du lancement d'une partie.",
    inGame: 'Partie en cours. La manette arrive.',
    results: 'Partie terminée.',
  },
  layout: {
    title: 'Manette',
    rotate: {
      portrait: 'Tourne ton téléphone en mode portrait.',
      landscape: 'Tourne ton téléphone en mode paysage.',
    },
  },
  controls: {
    directions: { up: 'Haut', down: 'Bas', left: 'Gauche', right: 'Droite' },
    choiceSubmit: 'Valider',
    textSubmit: 'Envoyer',
    noCards: 'Aucune carte.',
    swipe: {
      up: 'Glisser vers le haut',
      down: 'Glisser vers le bas',
      left: 'Glisser vers la gauche',
      right: 'Glisser vers la droite',
    },
    tap: 'Toucher au centre',
    gestures: 'Gestes',
    drawingArea: 'Zone de dessin',
    drawingDescription: 'Description du dessin (facultative)',
    drawingSubmit: 'Valider le dessin',
    drawingClear: 'Effacer',
    tilt: {
      allowText: 'Ce jeu se joue en penchant le téléphone.',
      allow: 'Autoriser les mouvements',
      unavailable: 'Capteur de mouvement indisponible. Utilise les boutons.',
      recenter: 'Recentrer',
      directions: {
        up: 'Pencher en avant',
        down: 'Pencher en arrière',
        left: 'Pencher à gauche',
        right: 'Pencher à droite',
      },
    },
    unavailable: (kind: string) => `Composant « ${kind} » bientôt disponible.`,
  },
  accessibility: {
    open: "Options d'accessibilité",
    title: "Options d'accessibilité",
    colorblindMode: 'Mode daltonien',
    colorblindModes: {
      none: 'Aucun',
      protanopia: 'Protanopie',
      deuteranopia: 'Deutéranopie',
      tritanopia: 'Tritanopie',
    },
    textSize: 'Taille du texte',
    textSizes: { normal: 'Normale', large: 'Grande', 'x-large': 'Très grande' },
    slowMode: 'Mode lent',
    soundCaptions: 'Sous-titres des sons',
    noFlashing: 'Sans clignotement',
    noVibration: 'Sans vibration',
    close: 'Fermer',
  },
  notices: {
    closed: 'Le salon est fermé.',
    kicked: "L'hôte t'a retiré du salon.",
    expired: 'Ta place dans le salon a expiré.',
    sessionLost: 'Ta session a expiré. Rejoins de nouveau le salon.',
    noAnswer: "Le serveur n'a pas répondu. Réessaie.",
    unreadable: 'Réponse du serveur illisible.',
  },
  replaced: {
    title: 'Manette déconnectée',
    text: 'Cette manette est ouverte dans un autre onglet, ou le serveur l’a déconnectée.',
    retry: 'Reprendre ici',
  },
} as const;

export const t = fr;

// Texte fourni par le jeu, en français et en anglais.
export function localized(text: { fr: string; en: string }): string {
  return text.fr;
}
