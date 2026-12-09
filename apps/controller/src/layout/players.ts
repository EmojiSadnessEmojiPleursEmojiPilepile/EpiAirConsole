import type { PublicPlayer } from '@capslock/protocol';
import type { ComputedRef, InjectionKey } from 'vue';

export interface PlayersContext {
  players: PublicPlayer[];
  playerId: string | null;
}

// Joueurs du salon, donnés par la disposition aux composants qui en ont besoin (avatar).
export const PLAYERS: InjectionKey<ComputedRef<PlayersContext>> = Symbol('players');
