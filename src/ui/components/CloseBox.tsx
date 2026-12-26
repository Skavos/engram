import { useEffect, useRef, type CSSProperties } from 'react';
import type { Tone } from '../../core/tones';
import { learningDayKey } from '../../core/time';

/** More than these could not be told apart on their way down. */
const MAX_DECKS = 5;
const START_MS = 180;
const DROP_MS = 300;
const NEXT_MS = 110;
const LID_MS = 240;
const PRESS_MS = 110;
const REST_MS = 520;
const TAB_STEPS = ['0%', '18%', '36%'];

const dateFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long' });

/**
 * The end of a day whose plan is done: the decks learned today go into the box one after the other, each
 * leaves its colour on the label, and the lid closes. Played when „Fertig für heute“ is tapped, once a
 * day; a tap skips it. The headline is the one of the start page and stays in its place there.
 */
export function CloseBox({ decks, onClosed }: { decks: Array<{ id: string; name: string; tone: Tone }>; onClosed: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const close = () => {
    if (done.current) return;
    done.current = true;
    onClosed();
  };
  const end = useRef(close);
  end.current = close;
  const shown = decks.slice(0, MAX_DECKS);

  useEffect(() => {
    const el = box.current!;
    const cards = [...el.querySelectorAll('.box-card')];
    const colours = [...el.querySelectorAll('.box-colours > span')];
    const lid = el.querySelector('.box-lid')!;
    // The card in front goes first.
    const at = (i: number) => START_MS + (cards.length - 1 - i) * NEXT_MS;
    const lidAt = at(0) + DROP_MS - 40;
    const fall = 'cubic-bezier(0.5, 0, 0.8, 0.5)';
    const running = [
      ...cards.map((c, i) => c.animate([{ transform: 'none' }, {}], { duration: DROP_MS, delay: at(i), easing: fall, fill: 'backwards' })),
      ...colours.map((c, i) => c.animate([{ transform: 'scaleY(0)' }, {}], { duration: 200, delay: at(i) + DROP_MS - 80, easing: 'ease-out', fill: 'backwards' })),
      lid.animate([{ transform: 'translateY(-14rem)', opacity: 0 }, { opacity: 1, offset: 0.4 }, {}], { duration: LID_MS, delay: lidAt, easing: fall, fill: 'backwards' }),
      // Pressed shut like every other piece of board (.key).
      lid.animate([{ translate: '0 -5px', boxShadow: '0 5px 0 var(--accent-edge)' }, {}], { duration: PRESS_MS, delay: lidAt + LID_MS + 40, fill: 'backwards' }),
    ];
    const t = window.setTimeout(() => end.current(), lidAt + LID_MS + 40 + PRESS_MS + REST_MS);
    return () => {
      window.clearTimeout(t);
      running.forEach((a) => a.cancel());
    };
  }, []);

  return (
    <div className="fixed inset-0 z-20 overflow-hidden bg-paper pt-[env(safe-area-inset-top)]" onClick={close}>
      <div className="mx-auto h-full max-w-measure px-6 pt-10 short:pt-3">
        <h1 className="headline" role="status">
          Heute geschafft.
        </h1>
      </div>
      <div ref={box} className="box" aria-hidden="true">
        {shown.map((d, i) => (
          <div key={d.id} data-tone={d.tone} className="box-card" style={{ '--tab': TAB_STEPS[i % 3], '--up': shown.length - i } as CSSProperties}>
            <span className="divider-row">
              <span className="divider-tab">
                <span>{d.name}</span>
              </span>
            </span>
            <span className="box-sheet" />
          </div>
        ))}
        <div className="box-front">
          <div className="box-label">
            <span className="box-colours">
              {shown.map((d) => (
                <span key={d.id} data-tone={d.tone} />
              ))}
            </span>
            {/* The learning day: after midnight it is still yesterday's. */}
            <span>{dateFmt.format(new Date(`${learningDayKey(new Date())}T12:00`))}</span>
          </div>
        </div>
        <div className="box-lid" />
      </div>
    </div>
  );
}
