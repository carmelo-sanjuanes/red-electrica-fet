import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { applyPrefs, loadPrefs } from './lib/prefs';
// Fuentes autoalojadas (sin peticiones a terceros: CSP 'self' y Ley 1581 de 2012).
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import './styles/theme.css';
import './styles/energia.css';

// Tema, tamaño de texto y movimiento se aplican en <html> ANTES del primer render (sin destello).
// La CSP (script-src 'self') no permite scripts en línea en index.html: por eso se hace aquí, al inicio del módulo.
applyPrefs(loadPrefs());

const root = document.getElementById('root');

if (!root) {
  throw new Error('No se encontró el elemento raíz #root.');
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
