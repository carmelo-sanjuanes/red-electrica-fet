/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** '1' en el build de demostración (GitHub Pages): la API corre en el navegador. */
  readonly VITE_DEMO?: string;
}
