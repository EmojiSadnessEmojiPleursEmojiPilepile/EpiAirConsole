export interface ChatMessage {
  id: number;
  name: string;
  text: string;
}

export const GAMES = [
  { id: 'game1', name: 'Jeu 1', emoji: '🎯', description: 'Description du jeu 1' },
  { id: 'game2', name: 'Jeu 2', emoji: '🧩', description: 'Description du jeu 2' },
  { id: 'game3', name: 'Jeu 3', emoji: '🏁', description: 'Description du jeu 3' },
] as const;

export type GameId = (typeof GAMES)[number]['id'];

export type ClientMsg =
  | { type: 'join'; name: string }
  | { type: 'message'; text: string }
  | { type: 'start'; game: GameId }
  | { type: 'stop' };

export type ServerMsg =
  | { type: 'state'; players: string[]; messages: ChatMessage[]; game: GameId | null }
  | { type: 'players'; players: string[] }
  | { type: 'message'; message: ChatMessage }
  | { type: 'game'; game: GameId | null }
  | { type: 'joined' }
  | { type: 'error'; error: string };
