export interface ChatMessage {
  id: number;
  name: string;
  text: string;
}

// Message affiché par la console : prototype ws ou chat du salon (avec l'avatar de l'auteur).
export interface DisplayedMessage {
  id: number | string;
  name: string;
  text: string;
  avatar?: { shape: number; color: number };
}

export type ClientMsg = { type: 'join'; name: string } | { type: 'message'; text: string };

export type ServerMsg =
  | { type: 'state'; players: string[]; messages: ChatMessage[] }
  | { type: 'players'; players: string[] }
  | { type: 'message'; message: ChatMessage }
  | { type: 'joined' }
  | { type: 'error'; error: string };
