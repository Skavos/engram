import { useState } from 'react';
import { dayKey } from '../../core/time';
import type { Deck } from '../../core/types';
import { updateDeck } from '../../db/repo';
import { formatExam } from '../screens/Decks';
import { Field, inputClass, QuietButton, Row, SecondaryButton } from './ui';

/** Never answered: no date, and neither „noch nicht bekannt“ nor „keine Klausur“. */
export const examUnasked = (d: Deck): boolean => !d.examDate && !d.examStatus;

/**
 * The exam of a deck, always at the same visible place. Asked once by itself (open until answered);
 * after that one row like every other that opens in place. `withDays`: unless they stand below the curves.
 */
export function ExamRow({ deck, withDays }: { deck: Deck; withDays: boolean }) {
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState(deck.examDate ?? '');
  const [justLater, setJustLater] = useState(false);

  const answer = async (patch: Pick<Deck, 'examDate' | 'examStatus'>) => {
    await updateDeck(deck.id, { examDate: patch.examDate, examStatus: patch.examStatus });
    setDate(patch.examDate ?? '');
    setJustLater(patch.examStatus === 'unknown');
    setEditing(false);
  };

  const form = (
    <form
      className="mt-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (date) void answer({ examDate: date });
      }}
    >
      <Field label="Wann ist die Klausur?" hint="Danach richtet sich, wann du welche Karte wiederholst.">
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
  );

  if (examUnasked(deck)) return <div className="fade-in pb-3">{form}</div>;
  return (
    <>
      <Row
        small
        name="Klausur"
        value={deck.examDate ? formatExam(deck.examDate, withDays) : deck.examStatus === 'none' ? 'keine' : 'Datum noch offen'}
        open={editing}
        onToggle={() => setEditing((e) => !e)}
      >
        {form}
      </Row>
      {justLater && !editing && (
        <p className="mt-2 text-sm text-muted" role="status">
          Tipp hier drauf, sobald du es weißt.
        </p>
      )}
    </>
  );
}
