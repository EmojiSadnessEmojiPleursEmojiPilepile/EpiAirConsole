import { z } from 'zod';

export const MAX_PLAYERS = 8;
export const ROOM_CODE_LENGTH = 8;
export const NICKNAME_MIN_LENGTH = 2;
export const NICKNAME_MAX_LENGTH = 16;
export const PLAYER_COLOR_COUNT = 8;
export const HAPTICS_MAX_STEPS = 10;
export const HAPTICS_MAX_STEP_MS = 2000;
export const REASON_MAX_LENGTH = 200;

export const idSchema = z.string().min(1).max(64);
export const slugSchema = z
  .string()
  .max(64)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
export const roomCodeSchema = z.string().regex(new RegExp(`^\\d{${ROOM_CODE_LENGTH}}$`));
export const nicknameSchema = z.string().trim().min(NICKNAME_MIN_LENGTH).max(NICKNAME_MAX_LENGTH);
export const localeSchema = z.enum(['fr', 'en']);
export const timestampSchema = z.number().nonnegative().finite();

// Le dessin d'avatar sera ajouté avec la manette qui le dessine.
export const avatarSchema = z.object({ type: z.literal('preset'), id: slugSchema });

// L'interface associe une couleur et une forme à chaque index : jamais la couleur seule.
export const playerColorSchema = z
  .int()
  .min(0)
  .max(PLAYER_COLOR_COUNT - 1);

export const accessibilityOptionsSchema = z.object({
  colorblindMode: z.enum(['none', 'protanopia', 'deuteranopia', 'tritanopia']),
  textSize: z.enum(['normal', 'large', 'x-large']),
  slowMode: z.boolean(),
  soundCaptions: z.boolean(),
  noFlashing: z.boolean(),
  noVibration: z.boolean(),
});
export type AccessibilityOptions = z.infer<typeof accessibilityOptionsSchema>;

export const publicPlayerSchema = z.object({
  playerId: idSchema,
  nickname: nicknameSchema,
  avatar: avatarSchema,
  color: playerColorSchema,
  status: z.enum(['connected', 'disconnected']),
  simulated: z.boolean(),
});
export type PublicPlayer = z.infer<typeof publicPlayerSchema>;

export const roomStateSchema = z.enum(['lobby', 'in-game', 'results']);

export const INPUT_COMPONENT_KINDS = [
  'button',
  'dpad',
  'joystick',
  'touchpad',
  'text',
  'choice',
  'drawing',
  'tilt',
] as const;
export const DISPLAY_COMPONENT_KINDS = ['label', 'status', 'cards'] as const;
export const componentKindSchema = z.enum([...INPUT_COMPONENT_KINDS, ...DISPLAY_COMPONENT_KINDS]);

const AREA = '(left|right|center|top|bottom)';
export const localizedTextSchema = z.object({
  fr: z.string().min(1).max(80),
  en: z.string().min(1).max(80),
});

// Schéma de base : #51 ajoute les options propres à chaque composant.
// looseObject garde ces options au lieu de les retirer.
export const layoutComponentSchema = z.looseObject({
  id: slugSchema,
  kind: componentKindSchema,
  area: z.string().regex(new RegExp(`^${AREA}(-${AREA})?$`)),
  label: localizedTextSchema,
});

export const layoutSchema = z.object({
  id: slugSchema,
  orientation: z.enum(['portrait', 'landscape']),
  components: z.array(layoutComponentSchema).min(1),
});
export type Layout = z.infer<typeof layoutSchema>;

export const inputEventSchema = z.enum([
  'down',
  'up',
  'move',
  'release',
  'start',
  'end',
  'swipe',
  'submit',
  'stroke',
  'clear',
]);

// `d` dépend du composant : la disposition du joueur le valide (#51).
export const controllerInputSchema = z.object({
  c: slugSchema,
  k: inputEventSchema,
  d: z.unknown().optional(),
});

export const hapticsPatternSchema = z
  .array(z.int().min(0).max(HAPTICS_MAX_STEP_MS))
  .min(1)
  .max(HAPTICS_MAX_STEPS);
