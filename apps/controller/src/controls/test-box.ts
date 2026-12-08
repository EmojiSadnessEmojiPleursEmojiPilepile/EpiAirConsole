import { vi } from 'vitest';

// jsdom ne calcule pas la mise en page : chaque zone fait 100 × 100 px en haut à gauche.
export function giveBox(wrapper: { element: Element }): void {
  vi.spyOn(wrapper.element, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 100));
}
