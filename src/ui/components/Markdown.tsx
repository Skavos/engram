import { renderMarkdown } from '../markdown';

export function Markdown({ text, className = '' }: { text: string; className?: string }) {
  // Safe: markdown-it runs with html:false, KaTeX escapes its input.
  return <div className={`card-text ${className}`} dangerouslySetInnerHTML={{ __html: renderMarkdown(text) }} />;
}
