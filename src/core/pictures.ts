/** Pictures in card texts: `![](<name>)`, the file itself lives in the media table. */
export const imageRef = (name: string): string => `![](<${name}>)`;

const LAST = /\s*!\[[^\]]*\]\((?:<([^>]+)>|([^)\s]+))\)\s*$/;

/** Pictures at the end of a text, apart from the text – so the editor can show them as pictures. */
export function splitPictures(md: string): { text: string; pictures: string[] } {
  let text = md;
  const pictures: string[] = [];
  for (let m = LAST.exec(text); m; m = LAST.exec(text)) {
    pictures.unshift(m[1] ?? m[2]!);
    text = text.slice(0, m.index);
  }
  return pictures.length ? { text, pictures } : { text: md, pictures };
}

export function joinPictures(text: string, pictures: readonly string[]): string {
  if (!pictures.length) return text;
  return [text.trimEnd(), ...pictures.map(imageRef)].filter(Boolean).join('\n\n');
}
