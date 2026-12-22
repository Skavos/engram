import type { CardType } from '../../core/types';
import { SideField } from './PictureField';
import { Field, TextArea } from './ui';

const LABELS: Record<CardType, { front: string; back: string; hint?: string }> = {
  basic: { front: 'Frage', back: 'Antwort' },
  method: { front: 'Aufgabe', back: 'Passendes Verfahren', hint: 'und woran man es erkennt' },
  steps: { front: 'Aufgabe', back: 'Kernidee', hint: 'der Trick in einem Satz' },
};

/** Front and back of a card, written right on it (editor and „Prüfen“). */
export function CardSides({
  type,
  front,
  back,
  steps,
  onFront,
  onBack,
  onSteps,
  pictures,
}: {
  type: CardType;
  front: string;
  back: string;
  steps?: string[];
  onFront: (v: string) => void;
  onBack: (v: string) => void;
  onSteps: (v: string[]) => void;
  pictures?: boolean;
}) {
  const l = LABELS[type];
  return (
    <div className="space-y-4">
      <SideField label={l.front} value={front} onChange={onFront} pictures={pictures} />
      {type === 'steps' && (
        <Field label="Lösungsweg, ein Schritt pro Zeile">
          <TextArea rows={3} className="!text-lg" value={(steps ?? []).join('\n')} onChange={(e) => onSteps(e.target.value.split('\n'))} />
        </Field>
      )}
      <SideField label={l.back} placeholder={l.hint} value={back} onChange={onBack} pictures={pictures} />
    </div>
  );
}
