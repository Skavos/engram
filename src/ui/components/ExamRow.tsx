import { useState } from 'react';
import { dayKey } from '../../core/time';
import type { Deck } from '../../core/types';
import { updateDeck } from '../../db/repo';
import { formatExam } from '../screens/Decks';
import { Disclosure, Field, inputClass, QuietButton, SecondaryButton } from './ui';

/** Never answered: no date, and neither „noch nicht bekannt“ nor „keine Klausur“. */
export const examUnasked = (d: Deck): boolean => !d.examDate && !d.examStatus;

/**
 * The exam of a deck, always at the same visible place. Asked once by itself (open until answered);
 * after that one quiet line that opens the same form on tap.
 */
export function ExamRow({ deck }: { deck: Deck }) {
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState(deck.examDate ?? '');
  const [justLater, setJustLater] = useState(false);
  const open = editing || examUnasked(deck);

  const answer = async (patch: Pick<Deck, 'examDate' | 'examStatus'>) => {
    await updateDeck(deck.id, { examDate: patch.examDate, examStatus: patch.examStatus });
    setDate(patch.examDate ?? '');
    setJustLater(patch.examStatus === 'unknown');
    setEditing(false);
  };

  return (
    <div>
      {!examUnasked(deck) && (
        <Disclosure open={open} onToggle={() => setEditing((e) => !e)}>
          {deck.examDate
            ? `Klausur ${formatExam(deck.examDate)}`
            : deck.examStatus === 'none'
              ? 'Ohne Klausur'
              : 'Klausurdatum noch offen'}
        </Disclosure>
      )}
      {justLater && !open && (
        <p className="text-sm text-muted" role="status">
          Alles klar – tipp hier drauf, sobald du es weißt.
        </p>
      )}
      {open && (
        <form
          className="fade-in mt-2 rounded-2xl border border-line bg-surface p-6 pb-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (date) void answer({ examDate: date });
          }}
        >
          <Field label="Wann ist die Klausur?" hint="Recall lernt dann gezielt auf diesen Tag hin.">
            <input type="date" className={inputClass} value={date} min={dayKey(new Date())} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <SecondaryButton type="submit" className="mt-4 w-full" disabled={!date || date === deck.examDate}>
            Datum speichern
          </SecondaryButton>
          <div className="mt-1 flex flex-wrap justify-between">
            <QuietButton className="!px-1 !text-sm" onClick={() => void answer({ examStatus: 'unknown' })}>
              Noch nicht bekannt
            </QuietButton>
            <QuietButton className="!px-1 !text-sm" onClick={() => void answer({ examStatus: 'none' })}>
              Keine Klausur
            </QuietButton>
          </div>
        </form>
      )}
    </div>
  );
}
