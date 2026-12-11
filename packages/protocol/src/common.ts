import { z } from 'zod';

export const MAX_PLAYERS = 8;
export const ROOM_CODE_LENGTH = 8;
export const NICKNAME_MIN_LENGTH = 2;
export const NICKNAME_MAX_LENGTH = 16;
export const PLAYER_COLOR_COUNT = 8;
export const PLAYER_SHAPE_COUNT = 10;
export const HAPTICS_MAX_STEPS = 10;
export const HAPTICS_MAX_STEP_MS = 2000;
export const REASON_MAX_LENGTH = 200;
export const CHAT_MESSAGE_MAX_LENGTH = 200;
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
// Image de la banque d'assets partagée, sans densité ni extension : `avatar/star-red`.
export const assetIdSchema = z
  .string()
  .max(128)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)*$/);
export const ASSET_BANK_PATH = '/assets/bank/';
export const ASSET_DENSITIES = [1, 2, 3] as const;

// Adresse d'une image de la banque, sur le site de la console : `<id>@<densité>x.webp`.
export function assetUrl(id: string, density = 1): string {
  return `${ASSET_BANK_PATH}${id}@${density}x.webp`;
}

// Valeur de srcset : le navigateur choisit l'image selon la densité de l'écran.
export function assetSrcset(id: string, densities: readonly number[] = ASSET_DENSITIES): string {
  return densities.map((density) => `${assetUrl(id, density)} ${density}x`).join(', ');
}
export const localeSchema = z.enum(['fr', 'en']);
export const timestampSchema = z.number().nonnegative().finite();
export const durationSchema = z.number().min(0).max(NET_DURATION_MAX_MS);

// Le dessin d'avatar sera ajouté avec la manette qui le dessine.
export const avatarSchema = z.object({ type: z.literal('preset'), id: slugSchema });

// Chaque joueur a une couleur et une forme : l'interface ne compte jamais sur la couleur seule.
export const playerColorSchema = z
  .int()
  .min(0)
  .max(PLAYER_COLOR_COUNT - 1);
export const playerShapeSchema = z
  .int()
  .min(0)
  .max(PLAYER_SHAPE_COUNT - 1);

export const accessibilityOptionsSchema = z.object({
  colorblindMode: z.enum(['none', 'protanopia', 'deuteranopia', 'tritanopia']),
  textSize: z.enum(['normal', 'large', 'x-large']),
  slowMode: z.boolean(),
  soundCaptions: z.boolean(),
  noFlashing: z.boolean(),
  noVibration: z.boolean(),
  // Zones tactiles remplacées par des boutons fléchés. Absente des anciens réglages : désactivée.
  gestureButtons: z.boolean().default(false),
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
  gestureButtons: false,
};

export const publicPlayerSchema = z.object({
  playerId: idSchema,
  nickname: nicknameSchema,
  avatar: avatarSchema,
  color: playerColorSchema,
  shape: playerShapeSchema,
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
// `cards` affiche la main envoyée par message privé et renvoie la carte choisie, puis jouée.
export const DISPLAY_COMPONENT_KINDS = ['label', 'status', 'cards', 'avatar'] as const;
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

export const GRID_MAX_SIZE = 12;

export const COMPONENT_STATES = ['normal', 'disabled', 'highlighted'] as const;
export const componentStateSchema = z.enum(COMPONENT_STATES);
export type ComponentState = z.infer<typeof componentStateSchema>;

// accent : couleur d'un joueur (0 à 7) ; sans accent, la manette prend la couleur de son joueur.
const base = {
  id: slugSchema,
  label: localizedTextSchema,
  accent: playerColorSchema.optional(),
  state: componentStateSchema.optional(),
};
const axesSchema = z.enum(['horizontal', 'vertical', 'both']).default('both');

export function hasUniqueIds(items: readonly { id: string }[]): boolean {
  return new Set(items.map((item) => item.id)).size === items.length;
}

// strictObject : une option mal écrite par un jeu est refusée, pas ignorée en silence.
const buttonSchema = z.strictObject({ ...base, kind: z.literal('button') });
const dpadSchema = z.strictObject({
  ...base,
  kind: z.literal('dpad'),
  axes: axesSchema,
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
const tiltSchema = z.strictObject({ ...base, kind: z.literal('tilt'), axes: axesSchema });
const labelSchema = z.strictObject({
  ...base,
  kind: z.literal('label'),
  text: localizedTextSchema.optional(),
});
const statusSchema = z.strictObject({ ...base, kind: z.literal('status') });
// single : une carte en grand ; hand : la main en éventail.
const cardsSchema = z.strictObject({
  ...base,
  kind: z.literal('cards'),
  spread: z.enum(['single', 'hand']).default('hand'),
});
// player : id d'un autre joueur ; sans player, la manette montre son propre joueur.
const avatarComponentSchema = z.strictObject({
  ...base,
  kind: z.literal('avatar'),
  player: idSchema.optional(),
});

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
  avatarComponentSchema,
]);
export type Component = z.infer<typeof componentSchema>;

export const ORIENTATIONS = ['portrait', 'landscape'] as const;
export type Orientation = (typeof ORIENTATIONS)[number];

const gridIndex = z
  .int()
  .min(0)
  .max(GRID_MAX_SIZE - 1);
const gridSpan = z.int().min(1).max(GRID_MAX_SIZE);

// Place d'un composant : x et y partent de 0 en haut à gauche ; w et h comptent des cases.
export const gridRectSchema = z.strictObject({
  x: gridIndex,
  y: gridIndex,
  w: gridSpan.default(1),
  h: gridSpan.default(1),
});
export type GridRect = z.infer<typeof gridRectSchema>;

// Grille déclarée par le jeu pour une orientation : sa taille et la place de chaque composant.
export const gridSchema = z.strictObject({
  columns: gridSpan,
  rows: gridSpan,
  positions: z.record(slugSchema, gridRectSchema),
});
export type Grid = z.infer<typeof gridSchema>;

function overlaps(a: GridRect, b: GridRect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

// Chaque composant a une place dans la grille, sans en sortir ni en chevaucher un autre.
function checkGrid(
  grid: Grid,
  ids: readonly string[],
  orientation: Orientation,
  ctx: z.RefinementCtx,
): void {
  const issue = (message: string): void => {
    ctx.addIssue({ code: 'custom', path: [orientation], message });
  };
  for (const id of Object.keys(grid.positions)) {
    if (!ids.includes(id)) issue(`Composant inconnu dans la grille : ${id}.`);
  }
  const placed: [string, GridRect][] = [];
  for (const id of ids) {
    const rect = grid.positions[id];
    if (!rect) {
      issue(`${id} n'a pas de place dans la grille.`);
      continue;
    }
    if (rect.x + rect.w > grid.columns || rect.y + rect.h > grid.rows) {
      issue(`${id} sort de la grille (${grid.columns} × ${grid.rows}).`);
    }
    const other = placed.find(([, taken]) => overlaps(rect, taken));
    if (other) issue(`${id} chevauche ${other[0]}.`);
    placed.push([id, rect]);
  }
}

// Une grille par orientation. Avec une seule grille, la manette force cette orientation.
export const layoutSchema = z
  .strictObject({
    id: slugSchema,
    components: z
      .array(componentSchema)
      .min(1)
      .max(LAYOUT_MAX_COMPONENTS)
      .refine(hasUniqueIds, 'Deux composants ont le même id.'),
    portrait: gridSchema.optional(),
    landscape: gridSchema.optional(),
  })
  .superRefine((layout, ctx) => {
    if (!layout.portrait && !layout.landscape) {
      ctx.addIssue({
        code: 'custom',
        message: 'Donne au moins une grille : portrait ou landscape.',
      });
      return;
    }
    const ids = layout.components.map((component) => component.id);
    for (const orientation of ORIENTATIONS) {
      const grid = layout[orientation];
      if (grid) checkGrid(grid, ids, orientation, ctx);
    }
  });
export type Layout = z.infer<typeof layoutSchema>;

export function layoutOrientations(layout: Layout): Orientation[] {
  return ORIENTATIONS.filter((orientation) => layout[orientation] !== undefined);
}

// L'orientation imposée par le jeu, ou null si la manette suit le téléphone.
export function forcedOrientation(layout: Layout): Orientation | null {
  const orientations = layoutOrientations(layout);
  return orientations.length === 1 ? orientations[0]! : null;
}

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
  'select',
  'play',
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
