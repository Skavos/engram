import { beforeEach, expect, test, vi } from 'vitest';
import { importPrompt } from '../../db/importSchema';

/** localStorage as far as the exchange uses it: entries are own keys. */
const stub = () => {
  const s = Object.create({
    getItem(this: Record<string, string>, k: string) {
      return Object.hasOwn(this, k) ? this[k] : null;
    },
    setItem(this: Record<string, string>, k: string, v: string) {
      this[k] = v;
    },
    removeItem(this: Record<string, string>, k: string) {
      delete this[k];
    },
  });
  return s as Storage;
};
let store: Storage;
const put = (place: string, hoursAgo: number, cards: unknown[] = []) =>
  store.setItem(`engram.chat:${place}`, JSON.stringify({ place, at: Date.now() - hoursAgo * 3600_000, cards }));

beforeEach(() => {
  store = stub();
  vi.stubGlobal('localStorage', store);
  vi.stubGlobal('window', Object.assign(new EventTarget(), { localStorage: store, location: { hash: '' } }));
});

test('each deck has its own exchange, the latest first; other screens stay out', async () => {
  const { openChats } = await import('../components/ChatExchange');
  put('import/a', 3);
  put('import/b', 1, [{ front: 'x', back: 'y' }]);
  put('improve/a', 0);
  expect(openChats('import/')).toEqual([
    { place: 'import/b', held: 1 },
    { place: 'import/a', held: 0 },
  ]);
});

test('after a day an exchange is over and cleared away', async () => {
  const { openChats } = await import('../components/ChatExchange');
  put('import/a', 25);
  expect(openChats('import/')).toEqual([]);
  expect(store.getItem('engram.chat:import/a')).toBeNull();
});

test('the import prompt says which deck it is for', () => {
  expect(importPrompt('theorie', [], 'Biologie')).toContain('Fach: Biologie');
  expect(importPrompt('theorie')).not.toContain('Fach:');
});
