import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import type { SessionKind } from '../core/session';

export type Route =
  | { name: 'home' }
  /** `topic`: a round through one topic only (core/topics key). */
  | { name: 'sprint'; deckId: string; kind: SessionKind; topic?: string }
  | { name: 'done' }
  | { name: 'decks' }
  | { name: 'deck'; id: string }
  | { name: 'cardNew'; deckId: string }
  | { name: 'cardEdit'; id: string }
  /** Where new cards begin; `deckId`: opened from that deck. */
  | { name: 'create'; deckId?: string }
  | { name: 'import'; deckId: string }
  | { name: 'anki' }
  /** `slipping`: begins with the cards that keep slipping. */
  | { name: 'improve'; deckId: string; slipping?: boolean }
  | { name: 'check'; deckId: string }
  | { name: 'topics'; deckId: string }
  /** Why so much of the deck was forgotten (core/why). */
  | { name: 'why'; deckId: string }
  | { name: 'review'; deckId?: string }
  | { name: 'settings' }
  | { name: 'stats' };

/** Screens without anything unfinished on them: updates and heavy work may happen here. */
export function isCalm(r: Route): boolean {
  return r.name === 'home' || r.name === 'decks' || r.name === 'deck' || r.name === 'settings';
}

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const [a, b, c, d] = parts;
  switch (a) {
    case 'sprint':
      return b ? { name: 'sprint', deckId: b, kind: c === 'extra' || c === 'fresh' || c === 'all' ? c : 'goal', topic: d } : { name: 'home' };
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
      return b ? { name: 'import', deckId: b } : { name: 'create' };
    case 'create':
      return { name: 'create', deckId: b };
    case 'review':
      return { name: 'review', deckId: b };
    case 'anki':
      return { name: 'anki' };
    case 'improve':
      return b ? { name: 'improve', deckId: b, slipping: c === 'hakt' } : { name: 'decks' };
    case 'check':
    case 'topics':
    case 'why':
      return b ? { name: a, deckId: b } : { name: 'decks' };
    case 'settings':
    case 'stats':
      return { name: a };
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
      return `#/sprint/${e(r.deckId)}/${r.kind}${r.topic ? `/${e(r.topic)}` : ''}`;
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
      return `#/import/${e(r.deckId)}`;
    case 'create':
      return r.deckId ? `#/create/${e(r.deckId)}` : '#/create';
    case 'review':
      return r.deckId ? `#/review/${e(r.deckId)}` : '#/review';
    case 'anki':
      return '#/anki';
    case 'improve':
      return `#/improve/${e(r.deckId)}${r.slipping ? '/hakt' : ''}`;
    case 'check':
    case 'topics':
    case 'why':
      return `#/${r.name}/${e(r.deckId)}`;
    case 'settings':
    case 'stats':
      return `#/${r.name}`;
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

/** Shows a change by blending into it (timing in index.css) where the browser can. */
export function blend(change: () => void): void {
  if (!document.startViewTransition || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return change();
  const t = document.startViewTransition(() => flushSync(change));
  // Skipped (e.g. the next change came at once): the new screen is shown all the same.
  t.ready.catch(() => undefined);
  t.finished.catch(() => undefined);
}

/** Screens blend into each other. */
function subscribe(cb: () => void) {
  const onChange = () => blend(cb);
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return parseHash(hash);
}
