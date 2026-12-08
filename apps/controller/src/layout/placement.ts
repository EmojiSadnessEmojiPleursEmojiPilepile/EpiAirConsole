import type { Component, Layout } from '@capslock/protocol';

export interface Cell {
  row: number;
  // null : toute la largeur (zones `top` et `bottom` seules).
  column: number | null;
}

const COLUMNS: Record<string, number> = { left: 1, center: 2, right: 3 };
const ROWS: Record<string, number> = { top: 1, bottom: 3 };

// Grille 3 × 3 : `left-top` → colonne 1, ligne 1. Sans ligne, le composant est au milieu.
export function cellOf(area: string): Cell {
  const parts = area.split('-');
  const row = parts.map((part) => ROWS[part]).find((value) => value !== undefined) ?? 2;
  const column = parts.map((part) => COLUMNS[part]).find((value) => value !== undefined);
  if (column !== undefined) return { row, column };
  return { row, column: row === 2 ? COLUMNS.center! : null };
}

export interface PlacedCell extends Cell {
  key: string;
  components: Component[];
}

// Les composants d'une même zone s'empilent, dans l'ordre de la disposition.
export function placeComponents(layout: Layout): PlacedCell[] {
  const cells = new Map<string, PlacedCell>();
  for (const component of layout.components) {
    const cell = cellOf(component.area);
    const key = `${cell.row}-${cell.column ?? 'all'}`;
    if (!cells.has(key)) cells.set(key, { ...cell, key, components: [] });
    cells.get(key)!.components.push(component);
  }
  return [...cells.values()].sort((a, b) => a.row - b.row || (a.column ?? 0) - (b.column ?? 0));
}
