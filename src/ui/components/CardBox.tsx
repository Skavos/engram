import type { CSSProperties, ReactNode } from 'react';
import type { Tone } from '../../core/tones';

export interface Divider {
  key: string;
  /** „paper“: not a deck but the pile to check. */
  tone: Tone | 'paper';
  name: string;
  /** On the tab behind the name, never cut off. */
  note?: string;
  /** Shown under the tab, on the part of the card that sticks out. */
  info?: ReactNode;
  /** Wraps tab and info in a button or link. */
  head: (content: ReactNode, className: string) => ReactNode;
}

const TAB_STEPS = ['0%', '18%', '36%'];

/** Dividers one behind the other, tabs staggered; `front` is the open card at the very front. */
export function CardBox({ dividers, front, className = '' }: { dividers: Divider[]; front?: ReactNode; className?: string }) {
  return dividers.reduceRight<ReactNode>(
    (inner, d, i) => (
      <div key={d.key} data-tone={d.tone} data-again={dividers[i - 1]?.tone === d.tone || undefined} className={i === 0 ? className : 'flex flex-1 flex-col'} style={{ '--tab': TAB_STEPS[i % 3] } as CSSProperties}>
        {d.head(
          <>
            <span className="divider-row">
              <span className="divider-tab">
                <span>{d.name}</span>
                {d.note && <span className="divider-note">{d.note}</span>}
              </span>
            </span>
            {d.info && <span className="on-tone divider-edge block px-6 pb-3 pt-3 text-sm text-muted">{d.info}</span>}
          </>,
          'divider-head',
        )}
        <div className={`on-tone flex flex-1 flex-col ${d.info ? '' : 'divider-body divider-edge'}`}>{inner}</div>
      </div>
    ),
    front ?? null,
  );
}
