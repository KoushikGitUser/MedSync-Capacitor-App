import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { defineCustomElements as jeepSqlite } from 'jeep-sqlite/loader';
import '@/assets/styles/main.css';
import App from './App';

// Start jeep-sqlite registration in parallel with React rendering.
// db.init() uses customElements.whenDefined('jeep-sqlite') to synchronise —
// so rendering does not need to wait for the loader to finish.
jeepSqlite(window);

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
