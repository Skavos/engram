/**
 * Marks the key term of a card (`**…**`) without having to know the syntax: the selection, or the
 * word at the cursor. Marking it again takes the mark off.
 */
export function toggleStrong(text: string, from: number, to: number): { text: string; from: number; to: number } {
  let a = Math.min(from, to);
  let b = Math.max(from, to);
  const inWord = (i: number) => i >= 0 && i < text.length && /[^\s*.,;:!?()„“"]/.test(text[i]!);
  if (a === b) {
    while (inWord(a - 1)) a--;
    while (inWord(b)) b++;
    // Inside a marked phrase the whole phrase is meant, not one word of it.
    for (const m of text.matchAll(/\*\*(.+?)\*\*/g)) {
      const end = m.index + m[0].length;
      if (from >= m.index && from <= end) [a, b] = [m.index + 2, end - 2];
    }
  }
  while (a < b && /\s/.test(text[a]!)) a++;
  while (b > a && /\s/.test(text[b - 1]!)) b--;
  if (a === b) return { text, from, to };

  const inner = text.slice(a, b);
  if (text.slice(a - 2, a) === '**' && text.slice(b, b + 2) === '**') {
    return { text: text.slice(0, a - 2) + inner + text.slice(b + 2), from: a - 2, to: b - 2 };
  }
  const plain = inner.replaceAll('**', '');
  if (plain !== inner) return { text: text.slice(0, a) + plain + text.slice(b), from: a, to: a + plain.length };
  return { text: `${text.slice(0, a)}**${inner}**${text.slice(b)}`, from: a + 2, to: b + 2 };
}
