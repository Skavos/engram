import { splitSteps } from '../../core/steps';
import type { CardType } from '../../core/types';
import { Markdown } from './Markdown';

export interface FaceCard {
  front: string;
  back: string;
  cardType?: CardType;
  steps?: string[];
}

/** Successful reviews so far – drives how many solution steps are hidden. */
export function successesOf(fsrs?: { reps: number; lapses: number }): number {
  return fsrs ? Math.max(0, fsrs.reps - fsrs.lapses) : 0;
}

/** Question side. */
export function CardPrompt({ card, successes }: { card: FaceCard; successes: number }) {
  if (card.cardType === 'method') {
    return (
      <div>
        <p className="mb-2 text-sm text-muted">Welches Verfahren passt?</p>
        <Markdown text={card.front} />
      </div>
    );
  }
  if (card.cardType === 'steps' && card.steps && card.steps.length >= 2) {
    const { shown, hidden } = splitSteps(card.steps, successes);
    return (
      <div>
        <Markdown text={card.front} />
        <ol className="mt-4 space-y-2">
          {shown.map((s, i) => (
            <Step key={i} n={i + 1}>
              <Markdown text={s} />
            </Step>
          ))}
          {hidden.map((_, i) => (
            <Step key={`h${i}`} n={shown.length + i + 1}>
              <span className="block rounded-lg border border-dashed border-line px-3 py-1 text-faint">?</span>
            </Step>
          ))}
        </ol>
        <p className="mt-3 text-sm text-muted">
          {hidden.length === 1 ? 'Wie geht es weiter?' : `Wie geht es weiter? (${hidden.length} Schritte)`}
        </p>
      </div>
    );
  }
  return <Markdown text={card.front} />;
}

/** Answer side (shown below the question, never flipped). */
export function CardAnswer({ card, successes }: { card: FaceCard; successes: number }) {
  if (card.cardType === 'steps' && card.steps && card.steps.length >= 2) {
    const { shown, hidden } = splitSteps(card.steps, successes);
    return (
      <div>
        <ol className="space-y-2">
          {hidden.map((s, i) => (
            <Step key={i} n={shown.length + i + 1}>
              <Markdown text={s} />
            </Step>
          ))}
        </ol>
        {card.back.trim() && (
          <div className="mt-4 text-muted">
            <p className="text-sm text-faint">Kernidee</p>
            <Markdown text={card.back} />
          </div>
        )}
      </div>
    );
  }
  return <Markdown text={card.back} />;
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="w-6 shrink-0 pt-1 text-right text-sm text-faint">{n}.</span>
      <div className="min-w-0 flex-1">{children}</div>
    </li>
  );
}
