import { useEffect, useState } from 'react';

/**
 * Counts how often the app came back to the screen. Android keeps it open for days: without this the
 * start page would still say what was true yesterday evening, and hide what is due today.
 */
export function useReturns(): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    const onChange = () => document.visibilityState === 'visible' && setN((x) => x + 1);
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);
  return n;
}
