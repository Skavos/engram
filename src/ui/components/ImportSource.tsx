import { navigate, type Route } from '../router';
import { Segmented } from './ui';

export type ImportSource = 'gemini' | 'chat' | 'anki';

/** Where the cards come from – the same switch on top of every import screen. */
export function ImportSourceSwitch({ value, hasGemini, onChange }: { value: ImportSource; hasGemini: boolean; onChange?: (s: 'gemini' | 'chat') => void }) {
  return (
    <Segmented<ImportSource>
      className="mt-2"
      label="Woher kommen die Karten?"
      value={value}
      onChange={(s) => {
        if (s === value) return;
        if (s !== 'anki') setImportMode(s);
        if (s !== 'anki' && onChange) onChange(s);
        else navigate((s === 'anki' ? { name: 'anki' } : { name: 'import' }) as Route, { replace: true });
      }}
      options={
        hasGemini
          ? [
              { value: 'gemini', label: 'Mit Gemini' },
              { value: 'chat', label: 'Über Chat' },
              { value: 'anki', label: 'Aus Anki' },
            ]
          : [
              { value: 'chat', label: 'Aus Skript' },
              { value: 'anki', label: 'Aus Anki' },
            ]
      }
    />
  );
}

let lastMode: 'gemini' | 'chat' | null = null;
export const importMode = () => lastMode;
function setImportMode(m: 'gemini' | 'chat') {
  lastMode = m;
}
