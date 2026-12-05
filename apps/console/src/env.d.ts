/// <reference types="vite/client" />

// Types des fichiers .vue, pour les outils qui ne passent pas par vue-tsc.
declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<object, object, unknown>;
  export default component;
}

// Variables d'environnement lues par la console (voir .env.example à la racine).
interface ImportMetaEnv {
  readonly VITE_SERVER_URL?: string;
  readonly VITE_HOST_IP?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
