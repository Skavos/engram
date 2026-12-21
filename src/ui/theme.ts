export type ThemeChoice = 'system' | 'light' | 'dark';

const KEY = 'engram.theme';
const COLORS = { light: '#f7f3ea', dark: '#15171b' } as const;

export function getTheme(): ThemeChoice {
  try {
    const t = localStorage.getItem(KEY);
    return t === 'light' || t === 'dark' ? t : 'system';
  } catch {
    return 'system';
  }
}

/** Applies the choice at once; `system` follows Android's light/dark setting. */
export function setTheme(t: ThemeChoice) {
  try {
    if (t === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, t);
  } catch {
    /* private mode */
  }
  const root = document.documentElement;
  if (t === 'system') delete root.dataset.theme;
  else root.dataset.theme = t;
  const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  metas.forEach((m) => {
    const media = m.getAttribute('data-media') ?? m.media;
    m.setAttribute('data-media', media);
    if (t === 'system') m.media = media;
    else m.media = '';
    m.content = t === 'system' ? (media.includes('dark') ? COLORS.dark : COLORS.light) : COLORS[t];
  });
}
