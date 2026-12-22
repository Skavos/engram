import { expect, it } from 'vitest';
import { toggleStrong } from '../strong';

const S = 'Was ist ein Default?';

it('marks the word at the cursor and takes the mark off again', () => {
  const on = toggleStrong(S, 14, 14);
  expect(on.text).toBe('Was ist ein **Default**?');
  expect(on.text.slice(on.from, on.to)).toBe('Default');
  expect(toggleStrong(on.text, on.from, on.to).text).toBe(S);
  expect(toggleStrong(on.text, 16, 16).text).toBe(S);
});

it('marks a selection without its outer spaces, and a phrase comes off as a whole', () => {
  const on = toggleStrong(S, 7, 19);
  expect(on.text).toBe('Was ist **ein Default**?');
  expect(toggleStrong(on.text, 12, 12).text).toBe(S);
  expect(toggleStrong(on.text, 0, on.text.length).text).toBe(S);
});

it('leaves the text alone where there is no word', () => {
  expect(toggleStrong('', 0, 0).text).toBe('');
  expect(toggleStrong('a  b', 2, 2).text).toBe('a  b');
});
