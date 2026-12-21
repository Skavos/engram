import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './ui/index.css';
import { App } from './ui/App';

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
