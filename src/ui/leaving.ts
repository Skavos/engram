/** How long a card is on its way. */
export const LEAVE_MS = 240;

/**
 * The card just decided on is taken off the pile, the next one already lies under it. In a round
 * it always goes up, whatever was answered: the way it moves must not make one answer nicer than the other.
 * In „Prüfen“ what was taken goes up, what was not goes down. Copied before the decision is saved, played only once it is.
 */
export function leaving(card: HTMLElement, footer: HTMLElement): (to: 'up' | 'down') => void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => undefined;
  const { left, top, width, height } = card.getBoundingClientRect();
  const start = top + card.clientTop + window.scrollY; // where the next card begins, under its coloured edge
  const room = footer.getBoundingClientRect().top - start;
  const copy = card.cloneNode(true) as HTMLElement;
  Object.assign(copy.style, { position: 'absolute', top: `${top - start}px`, width: '100%', height: `${height}px` });
  // Under the buttons and below the tab, which stays: the next card is from the same deck.
  const stage = document.createElement('div');
  stage.inert = true;
  stage.dataset.tone = card.closest<HTMLElement>('[data-tone]')?.dataset.tone;
  Object.assign(stage.style, { position: 'fixed', zIndex: '5', overflow: 'hidden', left: `${left}px`, top: `${start}px`, width: `${width}px`, height: `${room}px` });
  stage.append(copy);
  return (to) => {
    document.body.append(stage);
    // Up: until its lower edge is out of sight, also for a card longer than the screen.
    const by = to === 'down' ? room : -Math.max(room, height) - (start - top);
    void copy.animate([{}, { transform: `translateY(${by}px)` }], { duration: LEAVE_MS, easing: 'cubic-bezier(0.5, 0, 0.8, 0.5)', fill: 'forwards' }).finished.catch(() => undefined).then(() => stage.remove());
  };
}
