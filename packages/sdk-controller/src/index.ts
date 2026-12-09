import { z } from 'zod';
import {
  componentSchema,
  hapticsPatternSchema,
  layoutSchema,
  localizedTextSchema,
  privateValueSchemas,
  SDK_VERSION,
  assetSrcset,
  assetUrl,
  type Component,
  type ComponentState,
  type Grid,
  type GridRect,
  type Layout,
} from '@capslock/protocol';

export { SDK_VERSION, assetSrcset, assetUrl };
export type { Component, ComponentState, Grid, GridRect, Layout };
// Modèles de dispositions prêts à l'emploi : templates.action(...), templates.vote(...)…
export * as templates from './templates.ts';
export type ComponentKind = Component['kind'];
export type ComponentOf<K extends ComponentKind> = Extract<Component, { kind: K }>;
export type ComponentOptions<K extends ComponentKind> = Omit<
  Extract<z.input<typeof componentSchema>, { kind: K }>,
  'kind'
>;
export type LayoutOptions = z.input<typeof layoutSchema>;
export type LocalizedText = z.infer<typeof localizedTextSchema>;

export type PrivateValues = {
  [K in keyof typeof privateValueSchemas]: z.infer<(typeof privateValueSchemas)[K]>;
};
export type Card = PrivateValues['cards'][number];
export type PrivateMessage = {
  [K in keyof PrivateValues]: { component: string; value: PrivateValues[K] };
}[keyof PrivateValues];

export type HapticsPattern = z.infer<typeof hapticsPatternSchema>;

export type LayoutCheck = { ok: true; layout: Layout } | { ok: false; error: string };

function parseOrThrow<T>(schema: z.ZodType<T>, value: unknown, subject: string): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new Error(`${subject} invalide :\n${z.prettifyError(result.error)}`);
  return result.data;
}

function helper<K extends ComponentKind>(kind: K) {
  return (options: ComponentOptions<K>): ComponentOf<K> =>
    parseOrThrow(
      componentSchema,
      { ...options, kind },
      `Composant ${options.id}`,
    ) as ComponentOf<K>;
}

export const button = helper('button');
export const dpad = helper('dpad');
export const joystick = helper('joystick');
export const touchpad = helper('touchpad');
export const text = helper('text');
export const choice = helper('choice');
export const drawing = helper('drawing');
export const tilt = helper('tilt');
export const label = helper('label');
export const status = helper('status');
export const cards = helper('cards');
export const avatar = helper('avatar');

export function layout(options: LayoutOptions): Layout {
  return parseOrThrow(layoutSchema, options, `Disposition ${options.id}`);
}

export function validateLayout(value: unknown): LayoutCheck {
  const result = layoutSchema.safeParse(value);
  return result.success
    ? { ok: true, layout: result.data }
    : { ok: false, error: `Disposition invalide :\n${z.prettifyError(result.error)}` };
}
