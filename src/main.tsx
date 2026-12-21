import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './ui/index.css';
import { App } from './ui/App';
import { requestPersistence } from './ui/storage';

async function start() {
  if (import.meta.env.DEV) {
    const { seedIfEmpty } = await import('./db/seed');
    await seedIfEmpty();
  }
  const root = document.getElementById('root');
  if (root) {
    createRoot(root).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  }
  void requestPersistence();
}

void start();
