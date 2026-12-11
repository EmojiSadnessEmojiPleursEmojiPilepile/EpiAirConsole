import { SDK_VERSION, consoleHandshake } from '@capslock/protocol';
import { z } from 'zod';
import { ErrorReporter } from './error-reporter.ts';
import { SdkError } from './errors.ts';
import { Sdk } from './sdk.ts';
export type {
  ButtonState,
  Direction,
  DpadState,
  InputState,
  JoystickState,
  PlayerInputView,
  SwipeDirection,
  TiltState,
  TouchpadState,
} from './input-state.ts';

export { REQUEST_TIMEOUT_MS } from './channel.ts';
export { SdkError } from './errors.ts';
export type {
  JoinAnswer,
  LeaveReason,
  MatchResult,
  PlayerInput,
  PrivateUpdate,
  RefusedEvent,
  ResumeAnswer,
  Sdk,
  SdkEventName,
  SdkEvents,
} from './sdk.ts';

export const PROTOCOL_VERSION = 1;
export { SDK_VERSION };

const welcomeSchema = z.object({
  type: z.literal('sdk:welcome'),
  payload: consoleHandshake['sdk:welcome'],
});
const incompatibleSchema = z.object({
  type: z.literal('sdk:incompatible'),
  payload: consoleHandshake['sdk:incompatible'],
});

export function connect(): Promise<Sdk> {
  const reporter = new ErrorReporter(window);

  return new Promise((resolve, reject) => {
    const onMessage = (event: MessageEvent) => {
      // Seule la console, page parente de l'iframe, peut ouvrir le canal.
      if (event.source !== window.parent) return;

      const welcome = welcomeSchema.safeParse(event.data);
      const port = event.ports[0];
      if (welcome.success && port) {
        window.removeEventListener('message', onMessage);
        resolve(new Sdk(port, welcome.data.payload.protocol, welcome.data.payload.state, reporter));
        return;
      }

      const incompatible = incompatibleSchema.safeParse(event.data);
      if (incompatible.success) {
        window.removeEventListener('message', onMessage);
        const supported = incompatible.data.payload.supported.join(', ');
        reject(
          new SdkError(
            'protocol-version',
            `La console refuse le protocole ${PROTOCOL_VERSION}. Versions acceptées : ${supported}.`,
          ),
        );
      }
    };

    window.addEventListener('message', onMessage);
    // Le jeu est dans une iframe sans allow-same-origin : l'origine de la console est inconnue.
    window.parent.postMessage(
      { type: 'sdk:hello', payload: { protocol: PROTOCOL_VERSION, sdkVersion: SDK_VERSION } },
      '*',
    );
  });
}
