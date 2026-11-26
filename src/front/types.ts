export interface ChatMessage {
  id: number;
  name: string;
  text: string;
}

export type ClientMsg =
  | { type: 'join'; name: string }
  | { type: 'message'; text: string };

export type ServerMsg =
  | { type: 'state'; players: string[]; messages: ChatMessage[] }
  | { type: 'players'; players: string[] }
  | { type: 'message'; message: ChatMessage }
  | { type: 'joined' }
  | { type: 'error'; error: string };