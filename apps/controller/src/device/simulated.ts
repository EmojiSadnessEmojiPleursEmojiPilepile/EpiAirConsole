import type { InjectionKey } from 'vue';

// Vrai dans une manette du simulateur : pas de capteur ni de fonction du téléphone (ADR-0020).
export const SIMULATED: InjectionKey<boolean> = Symbol('simulated');
