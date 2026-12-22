/**
 * Rules shared by the prompts that read lecture material. A script is far longer than what was taught,
 * so the prompt has to say what counts – otherwise a model takes every footnote for a gap.
 */
export const MATERIAL_RULES = `Material:
- Was ich in dieser Nachricht selbst dazuschreibe, geht allen Regeln hier vor, nur das Format bleibt. Das kann zum Beispiel sein, bis wohin wir gekommen sind, welches Thema neu ist oder was wichtig ist. Sind wir nur bis zu einer Stelle gekommen, zählt alles danach nicht.
- Es können mehrere Dateien sein, zum Beispiel Folien, Mitschrift, Skript, Lernziele oder alte Klausuren. Bestimme zuerst bei jeder, was sie ist, und lies sie bis zum Ende.
- So viel zählt es, von oben nach unten: 1. Lernziele, Klausurhinweise und alte Klausuren. 2. Die Mitschrift, denn sie zeigt, was in der Vorlesung betont wurde. 3. Die Folien. 4. Skript oder Buch: Sie gehen meist tiefer als die Vorlesung und dienen zum Verstehen und Nachschlagen.
- Steht etwas nur im Skript, obwohl es auch Folien oder eine Mitschrift gibt, ist es in der Regel kein Prüfungsstoff. Ist nur ein Skript dabei, zählen Definitionen, Modelle, Verfahren, zentrale Befunde und was es selbst hervorhebt.
- Mitschriften haben Lücken und Hörfehler. Widersprechen sie den Folien oder dem Skript, gelten diese.
- Randdetails, Anekdoten, Literaturangaben und Organisatorisches sind kein Prüfungsstoff.`;

/**
 * The prompt ends here on purpose: pasted into a chat, one can go on typing or speaking right away.
 * Free words instead of a form – they fit whatever happened in the lecture.
 */
export const OWN_WORDS = '\n\nMeine Hinweise dazu (dürfen fehlen): ';

export const IMPORTANCE_RULES = `- "importance" ist 1, 2 oder 3 und braucht einen Beleg im Material:
  3 = ausdrücklich, auch von mir, als wichtig oder klausurrelevant genannt, ein Lernziel oder schon in einer Klausur gefragt.
  2 = Grundbegriff, auf dem anderes aufbaut, oder an mehreren Stellen ausführlich behandelt.
  1 = alles andere, auch im Zweifel.
  Mehr als die Hälfte der Karten ist 1, höchstens jede fünfte 3. Sonst sagt die Einstufung nichts aus.
- Bei 2 und 3 nennt "why" den Beleg in höchstens 8 Wörtern, zum Beispiel „Lernziel 3“ oder „auf Folie 12 hervorgehoben“. Bei 1 lässt du "why" weg.`;

const MAX_TOPICS = 60;

export function topicRules(topics: readonly string[]): string {
  const base = '- "topic" ist ein Überthema, wie es in der Gliederung stehen könnte (1 bis 4 Wörter), kein Einzelbegriff. Meist teilen sich 5 bis 20 Karten eines.';
  if (topics.length === 0) return base;
  return `${base} Diese Themen gibt es schon: ${topics
    .slice(0, MAX_TOPICS)
    .map((t) => `„${t}“`)
    .join(', ')}. Passt eines davon, übernimm es wörtlich. Ein neues nur, wenn keines passt.`;
}
