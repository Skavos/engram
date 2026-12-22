import { registerSW } from 'virtual:pwa-register';
import { isCalm, parseHash } from './router';

const CHECK_EVERY_MS = 60 * 60 * 1000;

/**
 * New versions wait until they cannot get in the way: they take over when the app is in the
 * background on a calm screen, or at the next start. Never during a sprint – replacing the files
 * under a running page is what left the end screen blank.
 */
export function setUpUpdates(): void {
  let ready = false;
  const update = registerSW({
    onNeedRefresh() {
      ready = true;
      apply();
    },
    onRegisteredSW(_url, registration) {
      let checked = Date.now();
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible' || Date.now() - checked < CHECK_EVERY_MS) return;
        checked = Date.now();
        void registration?.update().catch(() => undefined); // offline
      });
    },
  });
  const apply = () => {
    if (ready && document.visibilityState === 'hidden' && isCalm(parseHash(window.location.hash))) void update(true);
  };
  document.addEventListener('visibilitychange', apply);
}
