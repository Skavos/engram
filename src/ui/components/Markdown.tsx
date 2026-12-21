import { useLayoutEffect, useRef } from 'react';
import { renderMarkdown } from '../markdown';
import { hydrateImages } from '../media';

export function Markdown({ text, className = '' }: { text: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const html = renderMarkdown(text);
  useLayoutEffect(() => hydrateImages(ref.current), [html]);
  // Safe: markdown-it runs with html:false, KaTeX escapes its input, images only get blob: URLs.
  return <div ref={ref} className={`card-text ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
}
