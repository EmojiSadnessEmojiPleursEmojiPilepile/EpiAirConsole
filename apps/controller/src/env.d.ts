/// <reference types="vite/client" />

// Types des fichiers .vue, pour les outils qui ne passent pas par vue-tsc.
declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<object, object, unknown>;
  export default component;
}
