import MarkdownIt, { type StateBlock, type StateInline } from 'markdown-it';
import katex from 'katex';
import 'katex/dist/katex.min.css';

function tex(src: string, displayMode: boolean): string {
  return katex.renderToString(src, { displayMode, throwOnError: false, strict: 'ignore' });
}

/** Inline `$…$` and `$$…$$`. A `$` followed by a space or digit-only money amounts is left alone. */
function mathInline(state: StateInline, silent: boolean): boolean {
  const src = state.src;
  const start = state.pos;
  if (src.charCodeAt(start) !== 0x24 /* $ */) return false;
  if (start > 0 && src.charCodeAt(start - 1) === 0x5c /* \ */) return false;
  const display = src.charCodeAt(start + 1) === 0x24;
  const open = display ? 2 : 1;
  const first = src[start + open];
  if (!first || (!display && /\s/.test(first))) return false;

  let end = start + open;
  for (;;) {
    end = src.indexOf(display ? '$$' : '$', end);
    if (end < 0) return false;
    if (src.charCodeAt(end - 1) !== 0x5c) break;
    end += 1;
  }
  const content = src.slice(start + open, end);
  if (!content.trim() || (!display && /\s$/.test(content))) return false;
  if (!display && /^\d/.test(src.slice(end + 1, end + 2))) return false; // "$5 und $6"
  if (!silent) {
    const token = state.push(display ? 'math_block_inline' : 'math_inline', 'math', 0);
    token.content = content;
  }
  state.pos = end + open;
  return true;
}

/** Block `$$` … `$$` across lines. */
function mathBlock(state: StateBlock, startLine: number, endLine: number, silent: boolean): boolean {
  const lineStart = state.bMarks[startLine]! + state.tShift[startLine]!;
  const lineEnd = state.eMarks[startLine]!;
  const first = state.src.slice(lineStart, lineEnd);
  if (!first.startsWith('$$')) return false;
  if (silent) return true;

  let content = first.slice(2);
  let line = startLine;
  let closed = content.trimEnd().endsWith('$$');
  if (closed) content = content.trimEnd().slice(0, -2);
  while (!closed && ++line < endLine) {
    const s = state.src.slice(state.bMarks[line]! + state.tShift[line]!, state.eMarks[line]!);
    if (s.trimEnd().endsWith('$$')) {
      content += '\n' + s.trimEnd().slice(0, -2);
      closed = true;
    } else content += '\n' + s;
  }
  if (!closed) return false;
  state.line = line + 1;
  const token = state.push('math_block', 'math', 0);
  token.block = true;
  token.content = content;
  token.map = [startLine, state.line];
  return true;
}

const md = new MarkdownIt({ html: false, linkify: false, breaks: true, typographer: false });
md.inline.ruler.before('escape', 'math_inline', mathInline);
md.block.ruler.before('fence', 'math_block', mathBlock, { alt: ['paragraph', 'reference', 'blockquote', 'list'] });
md.renderer.rules.math_inline = (tokens, idx) => tex(tokens[idx]!.content, false);
md.renderer.rules.math_block_inline = (tokens, idx) => tex(tokens[idx]!.content, true);
md.renderer.rules.math_block = (tokens, idx) => tex(tokens[idx]!.content, true);

/**
 * Images: only own media (from an Anki import) – the file is looked up in IndexedDB after
 * rendering (see media.ts). External URLs are not loaded: the app works offline and leaks nothing.
 */
md.renderer.rules.image = (tokens, idx) => {
  const t = tokens[idx]!;
  const src = String(t.attrGet('src') ?? '');
  if (!src || /^(https?:|data:|blob:)/i.test(src)) return '';
  let name = src;
  try {
    name = decodeURI(src);
  } catch {
    /* keep as is */
  }
  const alt = md.utils.escapeHtml(t.content || '');
  return `<img class="card-img" data-media="${md.utils.escapeHtml(name)}" alt="${alt}" decoding="async">`;
};

const cache = new Map<string, string>();

export function renderMarkdown(src: string): string {
  let html = cache.get(src);
  if (html === undefined) {
    html = md.render(src);
    if (cache.size > 500) cache.clear();
    cache.set(src, html);
  }
  return html;
}

/** Plain-text preview for lists (strips markdown/LaTeX markers). */
export function plainPreview(src: string, max = 120): string {
  const t = src
    .replace(/!\[[^\]]*\]\((?:<[^>]*>|[^)]*)\)/g, ' [Bild] ')
    .replace(/^\|?\s*-{3,}.*$/gm, '')
    .replace(/^\|\s*(.*?)\s*\|\s*$/gm, (_a, row: string) => `${row.replace(/\s*(?<!\\)\|\s*/g, ' · ')};`)
    .replace(/\\\|/g, '|')
    .replace(/\$\$?([^$]*)\$\$?/g, '$1').replace(/[*_`#>]/g, '').replace(/\s+/g, ' ').trim().replace(/;$/, '');
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}
