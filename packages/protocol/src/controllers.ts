import { z } from 'zod';
import { hasUniqueIds, slugSchema, type Component, type Layout } from './common.ts';

export const STROKE_MAX_POINTS = 200;
export const DRAWING_DESCRIPTION_MAX_LENGTH = 200;
export const DISPLAY_TEXT_MAX_LENGTH = 200;
export const CARDS_MAX = 20;
export const CARD_TEXT_MAX_LENGTH = 80;

const none = z.undefined();
const direction = z.enum(['up', 'down', 'left', 'right']);
const unit = z.number().min(-1).max(1);
const ratio = z.number().min(0).max(1);
const vector = z.tuple([unit, unit]);
const point = z.tuple([ratio, ratio]);

function event<K extends string, D extends z.ZodType>(k: K, d: D) {
  return z.strictObject({ k: z.literal(k), d });
}

const DPAD_DIRECTIONS = {
  horizontal: ['left', 'right'],
  vertical: ['up', 'down'],
  both: ['up', 'down', 'left', 'right'],
} as const;

// Schéma de { k, d } pour un composant d'entrée ; null pour un composant d'affichage.
export function inputSchemaFor(component: Component): z.ZodType | null {
  switch (component.kind) {
    case 'button':
      return z.union([event('down', none), event('up', none)]);
    case 'dpad': {
      const allowed = z.enum(DPAD_DIRECTIONS[component.axes]);
      return z.union([event('down', allowed), event('up', allowed)]);
    }
    case 'joystick':
      return z.union([event('move', vector), event('release', none)]);
    case 'touchpad':
      return z.union([
        event('start', point),
        event('move', point),
        event('end', none),
        event('swipe', direction),
      ]);
    case 'text':
      return event('submit', z.string().min(1).max(component.maxLength));
    case 'choice': {
      const ids = component.choices.map((choice) => choice.id);
      return event(
        'submit',
        z.string().refine((id) => ids.includes(id), 'Choix inconnu.'),
      );
    }
    case 'drawing':
      return z.union([
        event('stroke', z.array(point).min(1).max(STROKE_MAX_POINTS)),
        event('submit', z.string().max(DRAWING_DESCRIPTION_MAX_LENGTH).optional()),
        event('clear', none),
      ]);
    case 'tilt':
      return event('move', vector);
    default:
      return null;
  }
}

const displayText = z.string().max(DISPLAY_TEXT_MAX_LENGTH);

export const privateValueSchemas = {
  label: displayText,
  status: displayText,
  cards: z
    .array(z.strictObject({ id: slugSchema, text: z.string().min(1).max(CARD_TEXT_MAX_LENGTH) }))
    .max(CARDS_MAX)
    .refine(hasUniqueIds, 'Deux cartes ont le même id.'),
} as const;

export type MatchResult = { ok: true } | { ok: false; message: string };

function findComponent(layout: Layout, id: string): Component | undefined {
  return layout.components.find((component) => component.id === id);
}

export function matchesLayout(
  input: { c: string; k: string; d?: unknown },
  layout: Layout,
): MatchResult {
  const component = findComponent(layout, input.c);
  if (!component) return { ok: false, message: `Composant absent de la manette : ${input.c}.` };
  const schema = inputSchemaFor(component);
  if (!schema) return { ok: false, message: `${input.c} est un composant d'affichage.` };
  const result = schema.safeParse({ k: input.k, d: input.d });
  return result.success
    ? { ok: true }
    : { ok: false, message: `Entrée invalide pour ${input.c} : ${z.prettifyError(result.error)}` };
}

export function matchesPrivateValue(
  componentId: string,
  value: unknown,
  layout: Layout,
): MatchResult {
  const component = findComponent(layout, componentId);
  if (!component) return { ok: false, message: `Composant absent de la manette : ${componentId}.` };
  if (!Object.hasOwn(privateValueSchemas, component.kind)) {
    return { ok: false, message: `${componentId} n'est pas un composant d'affichage.` };
  }
  const schema = privateValueSchemas[component.kind as keyof typeof privateValueSchemas];
  const result = schema.safeParse(value);
  return result.success
    ? { ok: true }
    : {
        ok: false,
        message: `Valeur invalide pour ${componentId} : ${z.prettifyError(result.error)}`,
      };
}
