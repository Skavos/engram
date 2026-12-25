/** Shown at least this long: a quick tap is over before anything could be seen. */
const HOLD_MS = 70;

/**
 * Buttons go down the moment the finger touches them. `:active` is not enough on a phone: the browser
 * waits whether the touch becomes a scroll, so a quick tap showed nothing at all.
 */
export function setUpPress(): void {
  let down: HTMLElement | null = null;
  const release = () => {
    const el = down;
    down = null;
    if (el) window.setTimeout(() => el !== down && delete el.dataset.down, HOLD_MS);
  };
  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !(e.target instanceof Element)) return;
    release();
    down = e.target.closest<HTMLElement>('.key, .press');
    if (down) down.dataset.down = '';
  });
  // „cancel“: it became a scroll.
  for (const end of ['pointerup', 'pointercancel']) document.addEventListener(end, release);
}
