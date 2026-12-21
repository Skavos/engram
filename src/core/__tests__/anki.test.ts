import { describe, expect, it } from 'vitest';
import { State } from 'ts-fsrs';
import {
  clozeSides,
  convertCollection,
  convertRevlog,
  convertScheduling,
  htmlToMarkdown,
  mediaRefs,
  parseAnkiText,
  parseOcclusions,
  splitTopic,
  templateRefs,
  weightFromTags,
  type AnkiCard,
} from '../anki';
import { DAY_MS } from '../time';

describe('Anki HTML → Markdown', () => {
  it('keeps line breaks, bold/italic and decodes entities', () => {
    expect(htmlToMarkdown('<div>Erste&nbsp;Zeile</div><div>Zweite <b>wichtig </b>und <i>kursiv</i></div>')).toBe(
      'Erste Zeile\nZweite **wichtig** und *kursiv*',
    );
    expect(htmlToMarkdown('a<br>b<br/><br>c')).toBe('a\nb\n\nc');
    expect(htmlToMarkdown('<div>a<br></div><div><br></div><div>b</div>')).toBe('a\n\nb');
    expect(htmlToMarkdown('&lt;S&gt; &amp; &#8594; &#x2192;')).toBe('<S> & → →');
  });

  it('drops styles and scripts, keeps lists', () => {
    expect(htmlToMarkdown('<style>p{}</style><ul><li>eins</li><li>zwei</li></ul>')).toBe('- eins\n- zwei');
    expect(htmlToMarkdown('Liste:<ul><li>eins</li></ul>danach')).toBe('Liste:\n\n- eins\n\ndanach');
  });

  it('turns MathJax into $…$ and $$…$$', () => {
    expect(htmlToMarkdown('Ableitung von \\(x^2\\) ist \\[2x\\]')).toBe('Ableitung von $x^2$ ist $$2x$$');
  });

  it('turns tables into Markdown tables (pipes escaped)', () => {
    expect(htmlToMarkdown('<table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2 | 3</td></tr></table>')).toBe(
      '| A | B |\n| --- | --- |\n| 1 | 2 \\| 3 |',
    );
  });

  it('keeps images as references to own media', () => {
    const md = htmlToMarkdown('Was zeigt das?<br><img src="bild 1.jpg" style="width:200px">');
    expect(md).toBe('Was zeigt das?\n![](<bild 1.jpg>)');
    expect(mediaRefs(md)).toEqual(['bild 1.jpg']);
    expect(mediaRefs('![](https://example.org/x.png)')).toEqual([]);
  });

  it('takes a small grey heading at the start as topic', () => {
    const html = '<div style="max-width:560px"><div style="font-size:13px; color:#888;">Einführung · Wurzeln</div>Was ist Empirismus?</div>';
    const r = splitTopic(html);
    expect(r.topic).toBe('Einführung · Wurzeln');
    expect(htmlToMarkdown(r.html)).toBe('Was ist Empirismus?');
    expect(splitTopic('Frage <div style="font-size:12px">klein</div>').topic).toBeUndefined();
  });
});

describe('Lückentext', () => {
  it('marks the asked gap (with hint), shows other gaps filled, answer = the gap', () => {
    const t = 'Mitochondrien sind die {{c1::Kraftwerke::Bild}} der Zelle und haben {{c2::eigene DNA}}.';
    const c1 = clozeSides(t, 1);
    expect(htmlToMarkdown(c1.front)).toBe('Mitochondrien sind die **[Bild]** der Zelle und haben eigene DNA.');
    expect(c1.back).toBe('Kraftwerke');
    const c2 = clozeSides(t, 2);
    expect(htmlToMarkdown(c2.front)).toBe('Mitochondrien sind die Kraftwerke der Zelle und haben **[…]**.');
    expect(c2.back).toBe('eigene DNA');
  });

  it('joins several gaps with the same number', () => {
    expect(clozeSides('{{c1::A}} und {{c1::B}}', 1).back).toBe('A · B');
  });
});

describe('Bildverdeckung', () => {
  it('reads rectangles, ellipses and polygons', () => {
    const s = parseOcclusions(
      '{{c1::image-occlusion:rect:left=.1:top=.2:width=.3:height=.1:oi=1}}<br>{{c2::image-occlusion:ellipse:left=.5:top=.5:rx=.1:ry=.05:oi=1}}{{c3::image-occlusion:polygon:points=.1,.1 .3,.1 .2,.4}}',
    );
    expect(s.map((x) => [x.ordinal, x.kind])).toEqual([
      [1, 'rect'],
      [2, 'ellipse'],
      [3, 'polygon'],
    ]);
    expect(s[0]).toMatchObject({ left: 0.1, top: 0.2, width: 0.3, height: 0.1, occludeInactive: true });
    expect(s[1]).toMatchObject({ width: 0.2, height: 0.1 });
    expect(s[2]!.occludeInactive).toBe(false);
    expect(s[2]!.height).toBeCloseTo(0.3);
  });
});

describe('Vorlagen, Gewicht', () => {
  it('finds fields a template shows (filters and special fields aside)', () => {
    expect(templateRefs('{{#Hint}}{{hint:Hint}}{{/Hint}} {{Front}}')).toEqual([
      { name: 'Hint', typed: false },
      { name: 'Front', typed: false },
    ]);
    expect(templateRefs('{{FrontSide}}<hr id=answer>{{type:Back}}')).toEqual([{ name: 'Back', typed: true }]);
  });

  it('Klausurfrage → sehr wichtig, sonst normal', () => {
    expect(weightFromTags(['Lernen', 'Klausurfrage'])).toBe(3);
    expect(weightFromTags(['Psy::klausurfrage'])).toBe(3);
    expect(weightFromTags(['Audit::Behalten'])).toBe(1);
  });
});

describe('Lernstand', () => {
  const crt = Date.UTC(2026, 10, 1, 3) / 1000; // collection day 0 starts at the rollover
  const base: AnkiCard = { id: 1, nid: 1, did: 1, ord: 0, type: 2, queue: 2, due: 40, ivl: 20, reps: 5, lapses: 1, odue: 0, odid: 0, data: '' };
  const now = new Date(Date.UTC(2026, 11, 1));

  it("keeps Anki's FSRS memory state, due day and last review", () => {
    const lrt = Date.UTC(2026, 10, 20, 9) / 1000;
    const c = convertScheduling({ ...base, data: JSON.stringify({ s: 23.4, d: 6.1, lrt }) }, [], crt, new Date(0), now);
    expect(c.state).toBe(State.Review);
    expect(c.stability).toBe(23.4);
    expect(c.difficulty).toBe(6.1);
    expect(c.due.getTime()).toBe(crt * 1000 + 40 * DAY_MS);
    expect(c.last_review!.getTime()).toBe(lrt * 1000);
    expect(c.scheduled_days).toBe(20);
    expect(c.lapses).toBe(1);
  });

  it('uses the original due of cards in a filtered deck, and seconds for intraday learning', () => {
    const f = convertScheduling({ ...base, odid: 5, odue: 50, due: -100000, data: '{"s":3,"d":5}' }, [], crt, new Date(0), now);
    expect(f.due.getTime()).toBe(crt * 1000 + 50 * DAY_MS);
    const due = Date.UTC(2026, 11, 1, 10) / 1000;
    const l = convertScheduling({ ...base, type: 1, queue: 1, due, data: '{"s":0.5,"d":5}' }, [], crt, new Date(0), now);
    expect(l.state).toBe(State.Learning);
    expect(l.due.getTime()).toBe(due * 1000);
  });

  it('replays the history through ts-fsrs when no memory state was stored', () => {
    const t0 = Date.UTC(2026, 10, 2, 9);
    const logs = [
      { id: t0, cid: 1, ease: 3, ivl: -600, time: 4000, type: 0 },
      { id: t0 + DAY_MS, cid: 1, ease: 3, ivl: 3, time: 3000, type: 1 },
    ];
    const c = convertScheduling({ ...base, data: '' }, logs, crt, new Date(0), now);
    expect(c.stability).toBeGreaterThan(1);
    expect(c.last_review!.getTime()).toBe(t0 + DAY_MS);
  });

  it('new cards start empty', () => {
    const created = new Date(Date.UTC(2026, 10, 3));
    const c = convertScheduling({ ...base, type: 0, queue: 0, due: 7, ivl: 0, reps: 0 }, [], crt, created, now);
    expect(c.state).toBe(State.New);
    expect(c.due.getTime()).toBe(created.getTime());
  });

  it('review history keeps rating, time and the state before each review; manual entries drop out', () => {
    const t0 = Date.UTC(2026, 10, 2, 9);
    const logs = convertRevlog([
      { id: t0 + 3 * DAY_MS, cid: 1, ease: 1, ivl: -600, time: 9000, type: 1 },
      { id: t0, cid: 1, ease: 3, ivl: -600, time: 4000, type: 0 },
      { id: t0 + 600_000, cid: 1, ease: 3, ivl: 3, time: 3000, type: 0 },
      { id: t0 + 4 * DAY_MS, cid: 1, ease: 3, ivl: 1, time: 3000, type: 2 },
      { id: t0 + 5 * DAY_MS, cid: 1, ease: 0, ivl: 10, time: 0, type: 4 },
    ]);
    expect(logs.map((l) => [l.rating, l.state])).toEqual([
      [3, State.New],
      [3, State.Learning],
      [1, State.Review],
      [3, State.Relearning],
    ]);
    expect(logs[0]!.durationMs).toBe(4000);
    expect(logs[2]!.elapsed_days).toBe(2);
  });
});

describe('Textexport', () => {
  const txt = [
    '#separator:tab',
    '#html:true',
    '#guid column:1',
    '#notetype column:2',
    '#deck column:3',
    '#tags column:7',
    'g1\tEinfach\tPsychologie\t"<div style=""font-size:13px; color:#888;"">Thema A</div>Frage?"\tAntwort\t\tKlausurfrage',
    'g2\tLückentext\tPsychologie\tDie {{c1::eins}} und {{c2::zwei}}\t\t\tLernen',
    'g3\tBildverdeckung\tPsychologie\t{{c1::image-occlusion:rect:left=.1:top=.1:width=.2:height=.2:oi=1}}\t<img src="a.jpg">\tKopf\t',
    'g4\tEinfach\tDefault\t"mehr-\nzeilig"\tok\t\t',
  ].join('\n');

  it('reads notes, decks and tags; every card starts new', () => {
    const col = parseAnkiText(txt, new Date(Date.UTC(2026, 11, 21)));
    expect(col.hasScheduling).toBe(false);
    const conv = convertCollection(col, new Date());
    expect(conv.decks).toEqual(['Psychologie', 'Standard']);
    expect(conv.cards).toHaveLength(5);
    const [basic, c1, c2, io, multi] = conv.cards;
    expect(basic).toMatchObject({ front: 'Frage?', back: 'Antwort', topic: 'Thema A', weight: 3, studied: false, key: 'g1#0' });
    expect(c1!.front).toBe('Die **[…]** und zwei');
    expect(c2!.back).toBe('zwei');
    expect(io!.occlusion).toMatchObject({ image: 'a.jpg', ordinal: 1 });
    expect(io!.front).toContain('Kopf');
    expect(multi!.front).toBe('mehr- zeilig');
  });
});
