import type { SwipeDirection } from '@capslock/protocol';

export type { SwipeDirection };
export type Direction = 'up' | 'down' | 'left' | 'right';

export type ButtonState = { held: boolean; pressed: boolean; released: boolean };
export type DpadState = Record<Direction, boolean> & {
  pressed: Record<Direction, boolean>;
  released: Record<Direction, boolean>;
};
export type JoystickState = { x: number; y: number };
export type TouchpadState = { active: boolean; x: number; y: number; swipe: SwipeDirection | null };
export type TiltState = { beta: number; gamma: number };

export type PlayerInputView = {
  button: (id: string) => ButtonState;
  dpad: (id: string) => DpadState;
  joystick: (id: string) => JoystickState;
  touchpad: (id: string) => TouchpadState;
  tilt: (id: string) => TiltState;
};

export type RawInput = { c: string; k: string; d?: unknown };

const DIRECTIONS: readonly Direction[] = ['up', 'down', 'left', 'right'];

type Pair = [number, number];
type Touch = { active: boolean; x: number; y: number };

class PlayerInputs {
  readonly held = new Set<string>();
  readonly pressed = new Set<string>();
  readonly released = new Set<string>();
  readonly axes = new Map<string, Pair>();
  readonly touches = new Map<string, Touch>();
  readonly swipes = new Map<string, SwipeDirection>();

  startFrame(): void {
    this.pressed.clear();
    this.released.clear();
    this.swipes.clear();
  }

  apply({ c, k, d }: RawInput): void {
    // Croix directionnelle : une touche par direction (`move:left`).
    const key = typeof d === 'string' ? `${c}:${d}` : c;
    switch (k) {
      case 'down':
        this.held.add(key);
        this.pressed.add(key);
        return;
      case 'up':
        this.held.delete(key);
        this.released.add(key);
        return;
      case 'start': {
        const [x, y] = d as Pair;
        this.touches.set(c, { active: true, x, y });
        return;
      }
      case 'move': {
        const [x, y] = d as Pair;
        // Même événement pour la zone tactile (doigt posé), le joystick et l'inclinaison.
        if (this.touches.get(c)?.active) this.touches.set(c, { active: true, x, y });
        else this.axes.set(c, [x, y]);
        return;
      }
      case 'end': {
        const touch = this.touches.get(c);
        if (touch) touch.active = false;
        return;
      }
      case 'release':
        this.axes.set(c, [0, 0]);
        return;
      case 'swipe':
        this.swipes.set(c, d as SwipeDirection);
        return;
    }
  }

  view(): PlayerInputView {
    const button = (key: string): ButtonState => ({
      held: this.held.has(key),
      pressed: this.pressed.has(key),
      released: this.released.has(key),
    });
    const byDirection = (id: string, set: Set<string>) =>
      Object.fromEntries(DIRECTIONS.map((dir) => [dir, set.has(`${id}:${dir}`)])) as Record<
        Direction,
        boolean
      >;
    return {
      button,
      dpad: (id) => ({
        ...byDirection(id, this.held),
        pressed: byDirection(id, this.pressed),
        released: byDirection(id, this.released),
      }),
      joystick: (id) => {
        const [x, y] = this.axes.get(id) ?? [0, 0];
        return { x, y };
      },
      touchpad: (id) => {
        const { active, x, y } = this.touches.get(id) ?? { active: false, x: 0, y: 0 };
        return { active, x, y, swipe: this.swipes.get(id) ?? null };
      },
      tilt: (id) => {
        const [beta, gamma] = this.axes.get(id) ?? [0, 0];
        return { beta, gamma };
      },
    };
  }
}

// Lecture des entrées par état, image par image (CONTROLLERS_AND_SDK.md, section 6.1).
export class InputState {
  readonly #players = new Map<string, PlayerInputs>();
  #queue: { playerId: string; input: RawInput }[] = [];
  #paused = false;

  update(): void {
    for (const player of this.#players.values()) player.startFrame();
    for (const { playerId, input } of this.#queue) this.#player(playerId).apply(input);
    this.#queue = [];
  }

  get(playerId: string): PlayerInputView {
    return this.#player(playerId).view();
  }

  /** @internal */
  push(playerId: string, input: RawInput): void {
    if (!this.#paused) this.#queue.push({ playerId, input });
  }

  /** @internal Déconnexion, départ ou changement de manette : aucune touche ne reste tenue. */
  reset(playerId: string): void {
    this.#players.delete(playerId);
    this.#queue = this.#queue.filter((entry) => entry.playerId !== playerId);
  }

  /** @internal Pendant la pause, l'état reste à zéro. */
  setPaused(paused: boolean): void {
    this.#paused = paused;
    if (paused) {
      this.#players.clear();
      this.#queue = [];
    }
  }

  #player(playerId: string): PlayerInputs {
    let player = this.#players.get(playerId);
    if (!player) {
      player = new PlayerInputs();
      this.#players.set(playerId, player);
    }
    return player;
  }
}
