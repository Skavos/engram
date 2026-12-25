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

const IMAGE = /!\[[^\]]*\]\((?:<[^>]+>|[^)\s]+)\)/g;

/**
 * Picture cards (e.g. image occlusion from Anki): the answer is the same picture uncovered.
 * While learning it replaces the question picture in place instead of appearing below it.
 */
export function revealsInPlace(card: FaceCard): boolean {
  if ((card.cardType ?? 'basic') !== 'basic') return false;
  const back = card.back.trim();
  const backImages = back.match(IMAGE) ?? [];
  return backImages.length === 1 && backImages[0] === back && (card.front.match(IMAGE) ?? []).length > 0;
}

function withAnswerPicture(card: FaceCard): string {
  const last = [...card.front.matchAll(IMAGE)].pop()!;
  return card.front.slice(0, last.index) + card.back.trim() + card.front.slice(last.index! + last[0].length);
}

/** From about here on a question is a text to read, not a line to see at a glance. */
const LONG_QUESTION = 160;

function Question({ text }: { text: string }) {
  return <Markdown text={text} className={`question ${text.length > LONG_QUESTION ? 'question-long' : ''}`} />;
}

/** Question side. `revealed` only matters for picture cards (see revealsInPlace). */
export function CardPrompt({ card, successes, revealed = false }: { card: FaceCard; successes: number; revealed?: boolean }) {
  if (card.cardType === 'method') {
    return (
      <div>
        <p className="mb-2 text-sm text-muted">Welches Verfahren passt?</p>
        <Question text={card.front} />
      </div>
    );
  }
  if (card.cardType === 'steps' && card.steps && card.steps.length >= 2) {
    const { shown, hidden } = splitSteps(card.steps, successes);
    return (
      <div>
        <Question text={card.front} />
        <ol className="mt-4 space-y-2">
          {shown.map((s, i) => (
            <Step key={i} n={i + 1}>
              <Markdown text={s} />
            </Step>
          ))}
          {hidden.map((_, i) => (
            <Step key={`h${i}`} n={shown.length + i + 1}>
              <span className="block rounded-lg border border-dashed border-line px-3 py-1 text-muted">?</span>
            </Step>
          ))}
        </ol>
        <p className="mt-3 text-sm text-muted">
          {hidden.length === 1 ? 'Wie geht es weiter?' : `Wie geht es weiter? (${hidden.length} Schritte)`}
        </p>
      </div>
    );
  }
  return <Question text={revealed && revealsInPlace(card) ? withAnswerPicture(card) : card.front} />;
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
            <p className="text-sm text-muted">Kernidee</p>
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
      <span className="w-6 shrink-0 pt-1 text-right text-sm text-muted">{n}.</span>
      <div className="min-w-0 flex-1">{children}</div>
    </li>
  );
}
