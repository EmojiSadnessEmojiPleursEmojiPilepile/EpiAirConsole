import { z } from 'zod';

export const MAX_PLAYERS = 8;
export const ROOM_CODE_LENGTH = 8;
export const NICKNAME_MIN_LENGTH = 2;
export const NICKNAME_MAX_LENGTH = 16;
export const PLAYER_COLOR_COUNT = 8;
export const HAPTICS_MAX_STEPS = 10;
export const HAPTICS_MAX_STEP_MS = 2000;
export const REASON_MAX_LENGTH = 200;
// Mesure de la latence (REALTIME_PROTOCOL.md, section 7).
export const NET_PING_INTERVAL_MS = 2000;
export const NET_DURATION_MAX_MS = 60_000;

export const idSchema = z.string().min(1).max(64);
export const slugSchema = z
  .string()
  .max(64)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
export const roomCodeSchema = z.string().regex(new RegExp(`^\\d{${ROOM_CODE_LENGTH}}$`));
export const nicknameSchema = z.string().trim().min(NICKNAME_MIN_LENGTH).max(NICKNAME_MAX_LENGTH);
export const localeSchema = z.enum(['fr', 'en']);
export const timestampSchema = z.number().nonnegative().finite();
export const durationSchema = z.number().min(0).max(NET_DURATION_MAX_MS);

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

// Toutes les options désactivées : le joueur ne les a pas encore choisies sur sa manette.
export const DEFAULT_ACCESSIBILITY_OPTIONS: AccessibilityOptions = {
  colorblindMode: 'none',
  textSize: 'normal',
  slowMode: false,
  soundCaptions: false,
  noFlashing: false,
  noVibration: false,
};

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

export const localizedTextSchema = z.object({
  fr: z.string().min(1).max(80),
  en: z.string().min(1).max(80),
});

export const LAYOUT_MAX_COMPONENTS = 12;
export const TEXT_INPUT_MAX_LENGTH = 120;
export const TEXT_INPUT_DEFAULT_MAX_LENGTH = 100;
export const CHOICES_MIN = 2;
export const CHOICES_MAX = 8;

const AREA = '(left|right|center|top|bottom)';
const areaSchema = z.string().regex(new RegExp(`^${AREA}(-${AREA})?$`));

const base = { id: slugSchema, area: areaSchema, label: localizedTextSchema };

export function hasUniqueIds(items: readonly { id: string }[]): boolean {
  return new Set(items.map((item) => item.id)).size === items.length;
}

// strictObject : une option mal écrite par un jeu est refusée, pas ignorée en silence.
const buttonSchema = z.strictObject({ ...base, kind: z.literal('button') });
const dpadSchema = z.strictObject({
  ...base,
  kind: z.literal('dpad'),
  axes: z.enum(['horizontal', 'vertical', 'both']).default('both'),
});
const joystickSchema = z.strictObject({ ...base, kind: z.literal('joystick') });
const touchpadSchema = z.strictObject({ ...base, kind: z.literal('touchpad') });
const textSchema = z.strictObject({
  ...base,
  kind: z.literal('text'),
  maxLength: z.int().min(1).max(TEXT_INPUT_MAX_LENGTH).default(TEXT_INPUT_DEFAULT_MAX_LENGTH),
});
const choiceSchema = z.strictObject({
  ...base,
  kind: z.literal('choice'),
  choices: z
    .array(z.strictObject({ id: slugSchema, label: localizedTextSchema }))
    .min(CHOICES_MIN)
    .max(CHOICES_MAX)
    .refine(hasUniqueIds, 'Deux choix ont le même id.'),
});
const drawingSchema = z.strictObject({ ...base, kind: z.literal('drawing') });
const tiltSchema = z.strictObject({ ...base, kind: z.literal('tilt') });
const labelSchema = z.strictObject({
  ...base,
  kind: z.literal('label'),
  text: localizedTextSchema.optional(),
});
const statusSchema = z.strictObject({ ...base, kind: z.literal('status') });
const cardsSchema = z.strictObject({ ...base, kind: z.literal('cards') });

export const componentSchema = z.discriminatedUnion('kind', [
  buttonSchema,
  dpadSchema,
  joystickSchema,
  touchpadSchema,
  textSchema,
  choiceSchema,
  drawingSchema,
  tiltSchema,
  labelSchema,
  statusSchema,
  cardsSchema,
]);
export type Component = z.infer<typeof componentSchema>;

export const layoutSchema = z.strictObject({
  id: slugSchema,
  orientation: z.enum(['portrait', 'landscape']),
  components: z
    .array(componentSchema)
    .min(1)
    .max(LAYOUT_MAX_COMPONENTS)
    .refine(hasUniqueIds, 'Deux composants ont le même id.'),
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

// `d` dépend du composant : `matchesLayout` le valide avec la disposition du joueur.
export const controllerInputSchema = z.object({
  c: slugSchema,
  k: inputEventSchema,
  d: z.unknown().optional(),
});

export const hapticsPatternSchema = z
  .array(z.int().min(0).max(HAPTICS_MAX_STEP_MS))
  .min(1)
  .max(HAPTICS_MAX_STEPS);
