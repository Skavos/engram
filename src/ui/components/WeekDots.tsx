const DAY = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

/**
 * This week, Monday to Sunday. Learned days filled; days still ahead only faintly outlined, so
 * the rest of the week reads as open, not as missed. Missed days are simply empty – never red.
 */
export function WeekDots({ days, future }: { days: boolean[]; future?: boolean[] }) {
  return (
    <span className="inline-flex gap-1" aria-hidden="true">
      {days.map((on, i) => (
        <span
          key={i}
          title={DAY[i]}
          className={`h-2 w-2 rounded-full ${
            on ? 'bg-accent' : future?.[i] ? 'border border-line-strong opacity-40' : 'border border-line-strong'
          }`}
        />
      ))}
    </span>
  );
}
