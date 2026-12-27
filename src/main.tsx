import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './ui/index.css';
import { App } from './ui/App';
import { setUpUpdates } from './ui/updates';
import { setUpPress } from './ui/press';
import { setUpUsage } from './ui/usage';
import { requestPersistence } from './ui/storage';
import { getTheme, setTheme } from './ui/theme';
import { ensureTones, getSettings } from './db/repo';
import { configureScheduler } from './core/scheduler';

async function start() {
  setUpUsage();
  // The colour of the system bars follows a chosen appearance as well, not only the page (index.html).
  setTheme(getTheme());
  if (import.meta.env.DEV) {
    const { seedIfEmpty } = await import('./db/seed');
    await seedIfEmpty();
  }
  // Own memory parameters must be active before the first queue is built.
  try {
    configureScheduler((await getSettings()).fsrsWeights);
  } catch {
    /* fall back to defaults */
  }
  await ensureTones().catch(() => undefined);
  setUpPress();
  const root = document.getElementById('root');
  if (root) {
    createRoot(root).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  }
  void requestPersistence();
  setUpUpdates();
}

void start();
