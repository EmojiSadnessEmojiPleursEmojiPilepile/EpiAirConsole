import type { ComputedRef, InjectionKey } from 'vue';

// Option d'accessibilité du joueur : les zones tactiles deviennent des boutons fléchés.
export const GESTURE_BUTTONS: InjectionKey<ComputedRef<boolean>> = Symbol('gesture-buttons');
