import { db } from './db';
import { createCard, createDeck, type CardInput } from './repo';

/** Dev-only sample deck (§8.4). Imported dynamically behind `import.meta.env.DEV`. */
const CARDS: Array<Omit<CardInput, 'deckId'>> = [
  { topic: 'Gedächtnis', weight: 3, front: 'Was beschreibt das **Mehrspeichermodell** von Atkinson & Shiffrin?', back: 'Information fließt vom **sensorischen Register** über das **Kurzzeitgedächtnis** ins **Langzeitgedächtnis**; Aufmerksamkeit und Wiederholung steuern den Übergang.', source: { doc: 'Kognitionspsychologie_VL02.pdf', page: 8 } },
  { topic: 'Gedächtnis', weight: 2, front: 'Welche Kapazität schrieb Miller dem Kurzzeitgedächtnis zu?', back: 'Etwa **7 ± 2** Einheiten (Chunks); neuere Schätzungen liegen eher bei **4 ± 1**.', source: { doc: 'Kognitionspsychologie_VL02.pdf', page: 11 } },
  { topic: 'Gedächtnis', weight: 3, front: 'Welche vier Komponenten hat das **Arbeitsgedächtnismodell** nach Baddeley?', back: '**Phonologische Schleife**, **visuell-räumlicher Notizblock**, **zentrale Exekutive** und **episodischer Puffer**.', source: { doc: 'Kognitionspsychologie_VL03.pdf', page: 4 } },
  { topic: 'Gedächtnis', weight: 2, front: 'Was besagt der **Testungseffekt** (Retrieval Practice)?', back: 'Aktives Abrufen festigt Wissen stärker als erneutes Lesen derselben Information.', source: { doc: 'Kognitionspsychologie_VL04.pdf', page: 17 } },
  { topic: 'Gedächtnis', weight: 2, front: 'Wie lässt sich die Vergessenskurve nach Ebbinghaus beschreiben?', back: 'Das Behalten fällt kurz nach dem Lernen steil ab und flacht dann ab; grob $R(t) \\approx e^{-t/S}$ mit Stabilität $S$.', source: { doc: 'Kognitionspsychologie_VL04.pdf', page: 5 } },
  { topic: 'Gedächtnis', weight: 1, front: 'Was ist der Unterschied zwischen **deklarativem** und **prozeduralem** Gedächtnis?', back: 'Deklarativ: bewusst abrufbares Wissen über Fakten und Ereignisse. Prozedural: Fertigkeiten und Abläufe, meist ohne bewussten Abruf.', source: { doc: 'Kognitionspsychologie_VL03.pdf', page: 12 } },
  { topic: 'Aufmerksamkeit', weight: 3, front: 'Was zeigt der **Cocktailparty-Effekt**?', back: 'Auch unbeachtete Reize werden teilweise semantisch verarbeitet – etwa der eigene Name in einem nicht beachteten Gespräch.', source: { doc: 'Kognitionspsychologie_VL05.pdf', page: 6 } },
  { topic: 'Aufmerksamkeit', weight: 2, front: 'Worin unterscheiden sich **Früh-** und **Spätselektionstheorien** der Aufmerksamkeit?', back: 'Frühselektion (Broadbent): Filterung vor der Bedeutungsanalyse. Spätselektion (Deutsch & Deutsch): alles wird semantisch analysiert, gefiltert wird erst danach.', source: { doc: 'Kognitionspsychologie_VL05.pdf', page: 9 } },
  { topic: 'Aufmerksamkeit', weight: 2, front: 'Was misst der **Stroop-Test**?', back: 'Die Interferenz zwischen automatischem Lesen und der Benennung der Druckfarbe – ein Maß für kognitive Kontrolle.', source: { doc: 'Kognitionspsychologie_VL05.pdf', page: 14 } },
  { topic: 'Aufmerksamkeit', weight: 1, front: 'Was versteht man unter **Unaufmerksamkeitsblindheit**?', back: 'Auffällige, aber unerwartete Reize werden übersehen, wenn die Aufmerksamkeit auf eine andere Aufgabe gerichtet ist (z. B. Gorilla-Studie).', source: { doc: 'Kognitionspsychologie_VL05.pdf', page: 18 } },
  { topic: 'Wahrnehmung', weight: 2, front: 'Was unterscheidet **Bottom-up-** von **Top-down-Verarbeitung**?', back: 'Bottom-up geht von den Sinnesdaten aus; Top-down nutzt Vorwissen und Erwartungen, um Wahrnehmung zu deuten.', source: { doc: 'Kognitionspsychologie_VL01.pdf', page: 15 } },
  { topic: 'Wahrnehmung', weight: 1, front: 'Was besagt das **Gestaltgesetz der Nähe**?', back: 'Elemente, die nah beieinander liegen, werden als zusammengehörig wahrgenommen.', source: { doc: 'Kognitionspsychologie_VL01.pdf', page: 21 } },
  { topic: 'Denken', weight: 3, front: 'Was ist die **Verfügbarkeitsheuristik**?', back: 'Wir schätzen Häufigkeiten danach ein, wie leicht uns Beispiele einfallen – auffällige Ereignisse werden dadurch überschätzt.', source: { doc: 'Kognitionspsychologie_VL07.pdf', page: 6 } },
  { topic: 'Denken', weight: 2, front: 'Was zeigt die **Wason-Wahlaufgabe**?', back: 'Menschen suchen eher nach Bestätigung als nach Falsifikation einer Regel; im sozialen Kontext gelingt die Aufgabe deutlich besser.', source: { doc: 'Kognitionspsychologie_VL07.pdf', page: 12 } },
  { topic: 'Denken', weight: 2, front: 'Wie lautet der Satz von Bayes, und wofür steht er beim Urteilen?', back: '$P(H\\mid D) = \\dfrac{P(D\\mid H)\\,P(H)}{P(D)}$ – rationale Aktualisierung von Überzeugungen; Menschen vernachlässigen oft die Basisrate $P(H)$.', source: { doc: 'Kognitionspsychologie_VL07.pdf', page: 19 } },
];

export async function seedIfEmpty(): Promise<void> {
  if ((await db.decks.count()) > 0) return;
  const deck = await createDeck('Kognitionspsychologie', 'theorie');
  const t0 = Date.now() - CARDS.length;
  for (const [i, c] of CARDS.entries()) await createCard({ ...c, deckId: deck.id }, new Date(t0 + i));
}
