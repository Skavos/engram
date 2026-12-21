/** Last 7 days, oldest first. Missed days are simply empty – never red. */
export function WeekDots({ days }: { days: boolean[] }) {
  return (
    <span className="inline-flex gap-1" aria-hidden="true">
      {days.map((on, i) => (
        <span
          key={i}
          className={`h-2 w-2 rounded-full ${on ? 'bg-accent' : 'border border-line-strong'}`}
        />
      ))}
    </span>
  );
}
