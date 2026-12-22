import type { Week } from '../plan';

const DAY = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

/**
 * This week, Monday to Sunday, as seven small cards. A learned day shows the colours of the decks
 * learned on it; days still ahead are only faintly outlined, so the rest of the week reads as open,
 * not as missed. Never red. The numbers stand beside it in words.
 */
export function WeekDots({ week }: { week: Week }) {
  return (
    <span className="inline-flex gap-1" aria-hidden="true">
      {week.days.map((on, i) => (
        <span
          key={i}
          title={DAY[i]}
          className={`flex h-5 w-3.5 flex-col overflow-hidden rounded-[3px] border ${on ? 'border-ink bg-ink' : `border-line-strong ${week.future[i] ? 'opacity-50' : ''}`}`}
        >
          {week.tones[i]?.map((tone, n) => <span key={n} data-tone={tone} className="flex-1 bg-[var(--tone-swatch)]" />)}
        </span>
      ))}
    </span>
  );
}
