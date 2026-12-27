import { Component, type ReactNode } from 'react';
import { noteSlip } from '../usage';
import { PrimaryButton } from './ui';

const KEY = 'engram.reloadedAt';

/** If a screen ever fails, there is a way on instead of an empty page. Every answer is already saved. */
export class SafetyNet extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    noteSlip(error);
    // A file of an older version is gone: a reload fetches the current one. Once, not in a loop.
    if (!/dynamically imported module|importing a module script|error loading/i.test(String(error))) return;
    try {
      if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < 60_000) return;
      sessionStorage.setItem(KEY, String(Date.now()));
    } catch {
      return;
    }
    window.location.reload();
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="mx-auto flex min-h-full max-w-measure flex-col justify-center gap-6 px-6">
        <div>
          <h1 className="headline">Etwas ist schiefgegangen.</h1>
          <p className="mt-3 text-muted">Dein Lernstand ist gespeichert.</p>
        </div>
        <PrimaryButton
          big
          onClick={() => {
            window.location.hash = '#/';
            window.location.reload();
          }}
        >
          Neu laden
        </PrimaryButton>
      </div>
    );
  }
}
