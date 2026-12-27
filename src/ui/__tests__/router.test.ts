import { expect, it } from 'vitest';
import { href, parseHash, type Route } from '../router';

it('every address leads back to its page', () => {
  const routes: Route[] = [
    { name: 'why', deckId: 'a' },
    { name: 'improve', deckId: 'a', slipping: true },
    { name: 'improve', deckId: 'a', slipping: false },
    { name: 'topics', deckId: 'a' },
    { name: 'check', deckId: 'a' },
  ];
  for (const r of routes) expect(parseHash(href(r))).toEqual(r);
  expect(parseHash('#/why')).toEqual({ name: 'decks' });
});
