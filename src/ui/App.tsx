import { Suspense, useEffect, useRef } from 'react';
import { startCloudSync } from './cloudSync';
import { keepPausedOn } from './paused';
import { isCalm, useRoute } from './router';
import { Dashboard } from './screens/Dashboard';
import { Failed } from './components/Failed';
import { SafetyNet } from './components/SafetyNet';
import { preloadScreens, screen } from './screens';
import { noteScreen } from './usage';
import { maybeOptimize } from '../optimizer/run';

// Dashboard is in the entry chunk; everything else follows right after it (screens.ts).
const Sprint = screen(() => import('./screens/Sprint').then((m) => m.Sprint));
const Done = screen(() => import('./screens/Done').then((m) => m.Done));
const Decks = screen(() => import('./screens/Decks').then((m) => m.Decks));
const DeckDetail = screen(() => import('./screens/DeckDetail').then((m) => m.DeckDetail));
const CardEditor = screen(() => import('./screens/CardEditor').then((m) => m.CardEditor));
const Create = screen(() => import('./screens/Create').then((m) => m.Create));
const Import = screen(() => import('./screens/Import').then((m) => m.Import));
const Review = screen(() => import('./screens/Review').then((m) => m.Review));
const AnkiImport = screen(() => import('./screens/AnkiImport').then((m) => m.AnkiImport));
const Check = screen(() => import('./screens/Check').then((m) => m.Check));
const Topics = screen(() => import('./screens/Topics').then((m) => m.Topics));
const Why = screen(() => import('./screens/Why').then((m) => m.Why));
const Improve = screen(() => import('./screens/Improve').then((m) => m.Improve));
const Stats = screen(() => import('./screens/Stats').then((m) => m.Stats));
const Settings = screen(() => import('./screens/Settings').then((m) => m.Settings));

export function App() {
  const route = useRoute();

  useEffect(() => {
    window.scrollTo({ top: 0 });
    keepPausedOn(route);
    noteScreen(route);
  }, [route.name]);

  // Right after the first paint: the other screens, so nothing has to load on a tap.
  useEffect(() => {
    const t = window.setTimeout(() => void preloadScreens(), 300);
    return () => window.clearTimeout(t);
  }, []);

  // Once per app start: re-fit the memory parameters if due. It is heavy, so it waits for a while on
  // a calm screen and never competes with a sprint.
  const calm = isCalm(route);
  const optimized = useRef(false);
  useEffect(() => {
    if (!calm || optimized.current) return;
    const t = window.setTimeout(() => {
      optimized.current = true;
      void maybeOptimize();
    }, 20_000);
    return () => window.clearTimeout(t);
  }, [calm]);

  // The backup to the own Nextcloud, if Klarheit is connected. Its hidden page starts on a calm screen,
  // after the first one is there, and never in the middle of a sprint.
  useEffect(() => {
    if (!calm) return;
    const t = window.setTimeout(startCloudSync, 2_000);
    return () => window.clearTimeout(t);
  }, [calm]);

  let view;
  switch (route.name) {
    case 'home':
      view = <Dashboard route={route} />;
      break;
    case 'sprint':
      view = <Sprint key={`${route.deckId}:${route.kind}:${route.topic ?? ''}`} deckId={route.deckId} kind={route.kind} topic={route.topic} />;
      break;
    case 'done':
      view = <Done />;
      break;
    case 'decks':
      view = <Decks route={route} />;
      break;
    case 'deck':
      view = <DeckDetail route={route} id={route.id} />;
      break;
    case 'cardNew':
      view = <CardEditor key={`new:${route.deckId}`} route={route} deckId={route.deckId} />;
      break;
    case 'cardEdit':
      view = <CardEditor key={route.id} route={route} id={route.id} />;
      break;
    case 'import':
      view = <Import key={route.deckId} route={route} deckId={route.deckId} />;
      break;
    case 'create':
      view = <Create key={route.deckId ?? ''} route={route} deckId={route.deckId} />;
      break;
    case 'review':
      view = <Review key={route.deckId ?? 'all'} route={route} deckId={route.deckId} />;
      break;
    case 'anki':
      view = <AnkiImport route={route} />;
      break;
    case 'improve':
      view = <Improve key={route.deckId} route={route} deckId={route.deckId} slipping={route.slipping} />;
      break;
    case 'check':
      view = <Check key={route.deckId} route={route} deckId={route.deckId} />;
      break;
    case 'topics':
      view = <Topics key={route.deckId} route={route} deckId={route.deckId} />;
      break;
    case 'why':
      view = <Why key={route.deckId} route={route} deckId={route.deckId} />;
      break;
    case 'settings':
      view = <Settings route={route} />;
      break;
    case 'stats':
      view = <Stats route={route} />;
      break;
  }
  return (
    <SafetyNet>
      <Failed />
      <Suspense fallback={<div className="min-h-full" />}>{view}</Suspense>
    </SafetyNet>
  );
}
