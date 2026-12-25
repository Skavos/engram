import type { DecksToday, Week } from '../plan';
import { decksToday, weekLabel } from '../labels';

const DAY = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

/**
 * This week, Monday to Sunday, as seven small cards. A learned day shows the colours of the decks
 * learned on it; days still ahead are only faintly outlined, so the rest of the week reads as open,
 * not as missed. A line below marks today: open today is not the same as gone. Never red. The numbers stand beside it in words.
 */
function WeekDots({ week }: { week: Week }) {
  const today = week.future.lastIndexOf(false);
  return (
    <span className="inline-flex gap-1" aria-hidden="true">
      {week.days.map((on, i) => (
        <span
          key={i}
          title={DAY[i]}
          className={i === today ? 'relative after:absolute after:inset-x-0 after:-bottom-1.5 after:h-0.5 after:bg-ink' : undefined}
        >
          <span className={`flex h-5 w-3.5 flex-col overflow-hidden rounded-[3px] border ${on ? 'border-ink bg-ink' : `border-line-strong ${week.future[i] ? 'opacity-50' : ''}`}`}>
            {week.tones[i]?.map((tone, n) => <span key={n} data-tone={tone} className="flex-1 bg-[var(--tone-swatch)]" />)}
          </span>
        </span>
      ))}
    </span>
  );
}

/** The week with its numbers in words, the same on the start page and after a round. */
export function WeekLine({ week, today = week.today, className = '' }: { week: Week; today?: DecksToday; className?: string }) {
  const decks = decksToday(today);
  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted ${className}`}>
      <WeekDots week={week} />
      <div className="min-w-[min(100%,10rem)] flex-1">
        <p>{weekLabel(week.count)} diese Woche</p>
        {decks && <p>{decks}</p>}
      </div>
    </div>
  );
}
