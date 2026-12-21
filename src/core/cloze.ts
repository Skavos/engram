/**
 * Own cloze cards: type a sentence, tap the words to leave out. Every gap becomes a card of its own
 * (one idea per card); neighbouring tapped words form one gap, punctuation stays visible.
 */
export interface ClozeToken {
  /** Position of `core` in the text. */
  start: number;
  end: number;
  lead: string;
  core: string;
  trail: string;
  /** Whitespace before the token (line breaks matter for display). */
  space: string;
}

export interface ClozeCard {
  front: string;
  back: string;
}

/** Words; a formula `$…$` counts as one, even with spaces inside. */
export function clozeTokens(text: string): ClozeToken[] {
  const out: ClozeToken[] = [];
  let last = 0;
  for (const m of text.matchAll(/(?:\$\$?[^$\n]+\$\$?|[^\s$]|\$)+/g)) {
    const word = m[0];
    const lead = /^[([{"'„“‚‘«»*_]*/.exec(word)![0];
    let trail = /[)\]}"'“”‘’«»*_.,;:!?…]*$/.exec(word.slice(lead.length))![0];
    let core = word.slice(lead.length, word.length - trail.length);
    // „f(x)“, „[0,1]“: a bracket opened inside the word belongs to it.
    while (trail && /^[)\]}]/.test(trail) && opens(core) > 0) {
      core += trail[0];
      trail = trail.slice(1);
    }
    const start = m.index + lead.length;
    out.push({ start, end: start + core.length, lead, core, trail, space: text.slice(last, m.index) });
    last = m.index + word.length;
  }
  return out;
}

function opens(s: string): number {
  return (s.match(/[([{]/g)?.length ?? 0) - (s.match(/[)\]}]/g)?.length ?? 0);
}

/** A token that can be a gap (not a lone dash or bracket). */
export function canBlank(t: ClozeToken): boolean {
  return /[\p{L}\p{N}$]/u.test(t.core);
}

/** Tapped words grouped into gaps: neighbours belong together unless punctuation separates them. */
export function clozeGaps(tokens: readonly ClozeToken[], picked: ReadonlySet<number>): number[][] {
  const gaps: number[][] = [];
  tokens.forEach((t, i) => {
    if (!picked.has(i)) return;
    const prev = tokens[i - 1];
    const joins = picked.has(i - 1) && prev!.trail === '' && t.lead === '' && !t.space.includes('\n');
    if (joins) gaps.at(-1)!.push(i);
    else gaps.push([i]);
  });
  return gaps;
}

export function clozeCards(text: string, picked: ReadonlySet<number>): ClozeCard[] {
  const tokens = clozeTokens(text);
  const plain = (s: string) => s.replace(/\*\*/g, '');
  return clozeGaps(tokens, picked).map((gap) => {
    const start = tokens[gap[0]!]!.start;
    const end = tokens[gap.at(-1)!]!.end;
    return {
      front: `${plain(text.slice(0, start))}**[…]**${plain(text.slice(end))}`.trim(),
      back: plain(text.slice(start, end)).trim(),
    };
  });
}

/** Keeps the tapped words while the sentence is edited: unchanged words at both ends stay picked. */
export function keepPicked(before: string, after: string, picked: ReadonlySet<number>): Set<number> {
  const a = clozeTokens(before);
  const b = clozeTokens(after);
  const max = Math.min(a.length, b.length);
  let head = 0;
  while (head < max && a[head]!.core === b[head]!.core) head++;
  let tail = 0;
  while (tail < max - head && a[a.length - 1 - tail]!.core === b[b.length - 1 - tail]!.core) tail++;
  const out = new Set<number>();
  for (const i of picked) {
    if (i < head) out.add(i);
    else if (i >= a.length - tail) out.add(i + b.length - a.length);
    else if (a.length === b.length) out.add(i); // the picked word itself is being corrected
  }
  return new Set([...out].filter((i) => b[i] && canBlank(b[i]!)));
}
