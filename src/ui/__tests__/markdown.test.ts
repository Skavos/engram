import { describe, expect, it } from 'vitest';
import { renderMarkdown, plainPreview } from '../markdown';

describe('Markdown + KaTeX', () => {
  it('renders inline and display math', () => {
    expect(renderMarkdown('Es gilt $a^2+b^2=c^2$.')).toContain('class="katex"');
    expect(renderMarkdown('$$\\int_0^1 x\\,dx$$')).toContain('katex-display');
    expect(renderMarkdown('Block:\n\n$$\n\\sum_i x_i\n$$\n\nDanach.')).toContain('katex-display');
  });

  it('leaves money amounts and escaped dollars alone', () => {
    const html = renderMarkdown('Kostet $5 und $6 im Monat');
    expect(html).not.toContain('katex');
    expect(renderMarkdown('\\$x\\$')).not.toContain('katex');
  });

  it('does not pass raw HTML through', () => {
    expect(renderMarkdown('<img src=x onerror=alert(1)>')).not.toContain('<img');
  });

  it('renders the key term as <strong>', () => {
    expect(renderMarkdown('Das **Arbeitsgedächtnis**')).toContain('<strong>Arbeitsgedächtnis</strong>');
  });

  it('builds plain previews', () => {
    expect(plainPreview('Was ist **$E=mc^2$**?')).toBe('Was ist E=mc^2?');
  });
});
