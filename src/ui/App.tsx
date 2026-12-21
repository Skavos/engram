import { lazy, Suspense, useEffect } from 'react';
import { useRoute } from './router';
import { Dashboard } from './screens/Dashboard';
import { maybeOptimize } from '../optimizer/run';

// Dashboard is in the entry chunk; everything else loads on demand (and is precached by the SW).
const Sprint = lazy(() => import('./screens/Sprint').then((m) => ({ default: m.Sprint })));
const Done = lazy(() => import('./screens/Done').then((m) => ({ default: m.Done })));
const Decks = lazy(() => import('./screens/Decks').then((m) => ({ default: m.Decks })));
const DeckDetail = lazy(() => import('./screens/DeckDetail').then((m) => ({ default: m.DeckDetail })));
const CardEditor = lazy(() => import('./screens/CardEditor').then((m) => ({ default: m.CardEditor })));
const Import = lazy(() => import('./screens/Import').then((m) => ({ default: m.Import })));
const Review = lazy(() => import('./screens/Review').then((m) => ({ default: m.Review })));
const Pretest = lazy(() => import('./screens/Pretest').then((m) => ({ default: m.Pretest })));
const Settings = lazy(() => import('./screens/Settings').then((m) => ({ default: m.Settings })));

export function App() {
  const route = useRoute();

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [route.name]);

  // Once per app start, when the phone is idle: re-fit the memory parameters if due.
  useEffect(() => {
    const run = () => void maybeOptimize();
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(run, { timeout: 15_000 });
      return () => window.cancelIdleCallback(id);
    }
    const t = globalThis.setTimeout(run, 5_000);
    return () => globalThis.clearTimeout(t);
  }, []);

  let screen;
  switch (route.name) {
    case 'home':
      screen = <Dashboard route={route} />;
      break;
    case 'sprint':
      screen = <Sprint key={`${route.deckId}:${route.kind}`} deckId={route.deckId} kind={route.kind} />;
      break;
    case 'done':
      screen = <Done />;
      break;
    case 'decks':
      screen = <Decks route={route} />;
      break;
    case 'deck':
      screen = <DeckDetail route={route} id={route.id} />;
      break;
    case 'cardNew':
      screen = <CardEditor key={`new:${route.deckId}`} route={route} deckId={route.deckId} />;
      break;
    case 'cardEdit':
      screen = <CardEditor key={route.id} route={route} id={route.id} />;
      break;
    case 'import':
      screen = <Import route={route} deckId={route.deckId} />;
      break;
    case 'review':
      screen = <Review route={route} />;
      break;
    case 'pretest':
      screen = <Pretest route={route} deckId={route.deckId} />;
      break;
    case 'settings':
      screen = <Settings route={route} />;
      break;
  }
  return <Suspense fallback={<div className="min-h-full" />}>{screen}</Suspense>;
}
