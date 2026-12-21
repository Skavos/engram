const DAY = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

/**
 * This week, Monday to Sunday, as seven small cards. Learned days are filled; days still ahead are
 * only faintly outlined, so the rest of the week reads as open, not as missed. Never red.
 */
export function WeekDots({ days, future }: { days: boolean[]; future?: boolean[] }) {
  return (
    <span className="inline-flex gap-1" aria-hidden="true">
      {days.map((on, i) => (
        <span
          key={i}
          title={DAY[i]}
          className={`h-4 w-3 rounded-[3px] ${on ? 'bg-ink' : future?.[i] ? 'border border-line-strong opacity-50' : 'border border-line-strong'}`}
        />
      ))}
    </span>
  );
}
