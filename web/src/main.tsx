import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import './index.css';
import App from './app';

const container = document.getElementById('root');
if (!container) throw new Error('No se encontró el nodo #root.');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
