import { canBlank, clozeGaps, clozeTokens, keepPicked } from '../../core/cloze';
import { Field, TextArea } from './ui';

/** Type a sentence, tap the words to leave out – no syntax to learn. */
export function ClozeInput({
  text,
  picked,
  onChange,
}: {
  text: string;
  picked: ReadonlySet<number>;
  onChange: (text: string, picked: Set<number>) => void;
}) {
  const tokens = clozeTokens(text);
  const gaps = clozeGaps(tokens, picked);
  const toggle = (i: number) => {
    const next = new Set(picked);
    if (!next.delete(i)) next.add(i);
    onChange(text, next);
  };
  /** Words of one gap are drawn as one marked stretch. */
  const joined = (i: number) => gaps.some((g) => g.includes(i) && g.includes(i + 1));

  return (
    <div className="space-y-5">
      <Field label="Satz">
        <TextArea rows={1} className="!text-lg" value={text} onChange={(e) => onChange(e.target.value, keepPicked(text, e.target.value, picked))} />
      </Field>
      {tokens.some(canBlank) && (
        <div>
          <p className="text-sm text-muted" id="cloze-words">
            Tipp an, was fehlen soll
          </p>
          <div role="group" aria-labelledby="cloze-words" className="text-lg">
            {tokens.map((t, i) => (
              <span key={i}>
                {t.space.includes('\n') && <br />}
                {canBlank(t) ? (
                  <button
                    type="button"
                    aria-pressed={picked.has(i)}
                    onClick={() => toggle(i)}
                    className={`min-h-12 max-w-full break-words py-2 text-left transition-colors duration-150 ${joined(i) ? 'pr-1' : ''}`}
                  >
                    {t.lead}
                    <span className={picked.has(i) ? 'cloze-gap' : ''}>{t.core}</span>
                    {t.trail}
                  </button>
                ) : (
                  <span>
                    {t.lead}
                    {t.core}
                    {t.trail}
                  </span>
                )}
                {joined(i) ? null : ' '}
              </span>
            ))}
          </div>
          {gaps.length > 1 && <p className="text-sm text-muted">Je Lücke eine Karte</p>}
        </div>
      )}
    </div>
  );
}
