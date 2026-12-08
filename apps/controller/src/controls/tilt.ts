import type { Vector } from './continuous-sender';

// Inclinaison qui donne la valeur maximale (1 ou -1).
export const TILT_MAX_DEGREES = 45;

// beta (avant/arrière) et gamma (gauche/droite) sont liés au téléphone, pas à l'écran :
// en paysage, on les tourne pour que « gauche » reste la gauche du joueur.
// Résultat : [avant/arrière, gauche/droite] ; en avant et à gauche sont négatifs.
export function screenTilt(beta: number, gamma: number, screenAngle: number): Vector {
  switch (((screenAngle % 360) + 360) % 360) {
    case 90:
      return [-gamma, beta];
    case 180:
      return [-beta, -gamma];
    case 270:
      return [gamma, -beta];
    default:
      return [beta, gamma];
  }
}

// Écart à la position de départ (le joueur tient rarement son téléphone à plat), borné à ±1.
export function normalizeTilt(angles: Vector, neutral: Vector): Vector {
  const scale = (value: number, rest: number) =>
    Math.max(-1, Math.min(1, (value - rest) / TILT_MAX_DEGREES));
  return [scale(angles[0], neutral[0]), scale(angles[1], neutral[1])];
}

type OrientationEventClass = { requestPermission?: () => Promise<'granted' | 'denied'> };

export type TiltSupport = 'none' | 'permission' | 'ready';

// iOS demande une autorisation, après un geste de l'utilisateur.
export function tiltSupport(win: Window & typeof globalThis = window): TiltSupport {
  const event = win.DeviceOrientationEvent as unknown as OrientationEventClass | undefined;
  if (!event) return 'none';
  return typeof event.requestPermission === 'function' ? 'permission' : 'ready';
}

export async function requestTiltPermission(
  win: Window & typeof globalThis = window,
): Promise<boolean> {
  const event = win.DeviceOrientationEvent as unknown as OrientationEventClass | undefined;
  try {
    return (await event?.requestPermission?.()) === 'granted';
  } catch {
    return false;
  }
}
