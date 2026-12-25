import css from '../tokens.css?raw';
import { TONES } from '../../core/tones';
import { describe, expect, it } from 'vitest';

/** WCAG contrast of the design tokens, light and dark (text ≥ 4.5:1, meaningful outlines ≥ 3:1). */

function block(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)) out[m[1]!] = m[2]!;
  return out;
}

function lum(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const f = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(b!);
}
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};

/** `color-mix(in srgb, a share, b)` */
const mix = (a: string, share: number, b: string) =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * share + parseInt(b.slice(i, i + 2), 16) * (1 - share)).toString(16).padStart(2, '0')).join('')}`;

// Dark only names what differs from light.
const light = block(':root {');
const themes = { light, dark: { ...light, ...block(":root[data-theme='dark']") } };
const backgrounds = ['paper', 'surface', 'surface-sunk'];

describe.each(Object.entries(themes))('Kontraste %s', (_, t) => {
  it.each(['ink', 'ink-muted', 'ink-faint', 'accent'])('%s is readable on every background', (fg) => {
    for (const bg of [...backgrounds, 'accent-soft']) expect(ratio(t[fg]!, t[bg]!)).toBeGreaterThanOrEqual(4.5);
  });
  it('text on the accent button', () => {
    expect(ratio(t['accent-ink']!, t['accent']!)).toBeGreaterThanOrEqual(4.5);
  });
  it.each([...TONES, 'pile'])('ink and explaining text on the card colour %s', (tone) => {
    for (const fg of ['ink', 'on-tone-muted']) expect(ratio(t[fg]!, t[tone]!)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(themes.light.ink!, themes.light[`${tone}-swatch`]!)).toBeGreaterThanOrEqual(4.5); // tab, night button
    // the curves and the swatch edge
    expect(ratio(tone === 'pile' ? t.ink! : t[`${tone}-line`]!, t[tone]!)).toBeGreaterThanOrEqual(3);
  });
  it('the two grades are readable and none stands out more than the other', () => {
    for (const g of ['again', 'good']) expect(ratio(t['grade-ink']!, t[g]!)).toBeGreaterThanOrEqual(7);
    for (const g of ['again-edge', 'good-edge']) expect(ratio(t[g]!, t.paper!)).toBeGreaterThanOrEqual(3);
    expect(ratio(t.again!, t.good!)).toBeLessThan(1.15);
    expect(ratio(t['again-edge']!, t['good-edge']!)).toBeLessThan(1.15);
  });
  it('a button that is not ready yet can be read, in every deck colour', () => {
    const share = Number(new RegExp(`${_ === 'light' ? ':root' : 'dark'}[^}]*--wait-mix: (\\d+)%`).exec(css)![1]) / 100;
    for (const accent of _ === 'light' ? [t.accent!] : TONES.map((x) => t[`${x}-swatch`]!))
      expect(ratio(t['wait-ink']!, mix(accent, share, t.paper!))).toBeGreaterThanOrEqual(4.5);
  });
  it('meaningful outlines (fields, empty week dots) are visible', () => {
    for (const bg of backgrounds) expect(ratio(t['line-strong']!, t[bg]!)).toBeGreaterThanOrEqual(3);
  });
});
