import { useSyncExternalStore } from 'react';
import type { SessionKind } from '../core/session';

export type Route =
  | { name: 'home' }
  | { name: 'sprint'; deckId: string; kind: SessionKind }
  | { name: 'done' }
  | { name: 'decks' }
  | { name: 'deck'; id: string }
  | { name: 'cardNew'; deckId: string }
  | { name: 'cardEdit'; id: string }
  | { name: 'import'; deckId?: string }
  | { name: 'review' }
  | { name: 'pretest'; deckId: string }
  | { name: 'settings' };

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const [a, b, c] = parts;
  switch (a) {
    case 'sprint':
      return b ? { name: 'sprint', deckId: b, kind: c === 'extra' || c === 'fresh' ? c : 'goal' } : { name: 'home' };
    case 'done':
      return { name: 'done' };
    case 'decks':
      return { name: 'decks' };
    case 'deck':
      return b ? { name: 'deck', id: b } : { name: 'decks' };
    case 'card':
      if (b === 'new' && c) return { name: 'cardNew', deckId: c };
      return b ? { name: 'cardEdit', id: b } : { name: 'decks' };
    case 'import':
      return { name: 'import', deckId: b };
    case 'review':
      return { name: 'review' };
    case 'pretest':
      return b ? { name: 'pretest', deckId: b } : { name: 'decks' };
    case 'settings':
      return { name: 'settings' };
    default:
      return { name: 'home' };
  }
}

export function href(r: Route): string {
  const e = encodeURIComponent;
  switch (r.name) {
    case 'home':
      return '#/';
    case 'sprint':
      return `#/sprint/${e(r.deckId)}/${r.kind}`;
    case 'done':
      return '#/done';
    case 'decks':
      return '#/decks';
    case 'deck':
      return `#/deck/${e(r.id)}`;
    case 'cardNew':
      return `#/card/new/${e(r.deckId)}`;
    case 'cardEdit':
      return `#/card/${e(r.id)}`;
    case 'import':
      return r.deckId ? `#/import/${e(r.deckId)}` : '#/import';
    case 'review':
      return '#/review';
    case 'pretest':
      return `#/pretest/${e(r.deckId)}`;
    case 'settings':
      return '#/settings';
  }
}

export function navigate(r: Route, opts: { replace?: boolean } = {}): void {
  const target = href(r);
  if (opts.replace) {
    history.replaceState(null, '', target);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = target;
  }
}

function subscribe(cb: () => void) {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return parseHash(hash);
}
