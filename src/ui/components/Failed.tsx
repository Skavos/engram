import Dexie from 'dexie';
import { useEffect, useState } from 'react';
import { noteSlip } from '../usage';

const NOT_SAVED = 'Nicht gespeichert. Bitte nochmal versuchen.';
const EVENT = 'recall:failed';

export function sayFailed(text = NOT_SAVED): void {
  noteSlip(text);
  window.dispatchEvent(new CustomEvent(EVENT, { detail: text }));
}

/**
 * Says so if anything could not be written, on every screen the same way. Writes are transactions:
 * one that fails leaves everything as it was, so trying again is safe. Gone with the next tap.
 */
export function Failed() {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    const onSaid = (e: Event) => setText((e as CustomEvent<string>).detail);
    const onRejected = (e: PromiseRejectionEvent) => {
      if (e.reason instanceof Dexie.DexieError) setText(NOT_SAVED);
    };
    const clear = () => setText(null);
    window.addEventListener(EVENT, onSaid);
    window.addEventListener('unhandledrejection', onRejected);
    window.addEventListener('pointerdown', clear);
    return () => {
      window.removeEventListener(EVENT, onSaid);
      window.removeEventListener('unhandledrejection', onRejected);
      window.removeEventListener('pointerdown', clear);
    };
  }, []);
  return (
    <div role="alert" className="pointer-events-none fixed inset-x-0 top-0 z-50">
      {text && <p className="bg-ink px-6 pb-4 pt-[calc(1rem+env(safe-area-inset-top))] text-center text-paper">{text}</p>}
    </div>
  );
}
