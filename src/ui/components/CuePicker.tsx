import { useState } from 'react';
import { CUE_MAX_LENGTH, CUE_PRESETS, normalizeCue } from '../../core/habit';
import { Chip, inputClass, SecondaryButton } from './ui';

/**
 * Picks the moment of the day for the Wenn-dann-Plan: one tap on a preset, or an own phrase.
 * Tapping the active chip again clears the plan. `not`: the moment already chosen above.
 */
export function CuePicker({
  value,
  onPick,
  label = 'Wann du lernst',
  not,
}: {
  value?: string;
  onPick: (cue: string | undefined) => void;
  label?: string;
  not?: string;
}) {
  const presets: readonly string[] = CUE_PRESETS.filter((p) => p !== not);
  const custom = value && !presets.includes(value) ? value : undefined;
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState(custom ?? '');

  const save = () => {
    const cue = normalizeCue(text);
    if (cue) onPick(cue);
    setTyping(false);
  };

  return (
    <div>
      <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
        {presets.map((p) => (
          <Chip key={p} active={value === p} onClick={() => onPick(value === p ? undefined : p)}>
            {p}
          </Chip>
        ))}
        {custom && !typing ? (
          <Chip active onClick={() => setTyping(true)}>
            {custom}
          </Chip>
        ) : (
          <Chip active={typing} onClick={() => setTyping((t) => !t)}>
            Anders …
          </Chip>
        )}
      </div>
      {typing && (
        <form
          className="fade-in mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <input
            autoFocus
            className={`${inputClass} min-w-0 flex-1`}
            value={text}
            maxLength={CUE_MAX_LENGTH}
            onChange={(e) => setText(e.target.value)}
            placeholder="z. B. Nach dem Training"
            aria-label="Eigene Zeit oder Gelegenheit"
          />
          <SecondaryButton type="submit" className="shrink-0 px-4" disabled={!normalizeCue(text)}>
            OK
          </SecondaryButton>
        </form>
      )}
    </div>
  );
}
