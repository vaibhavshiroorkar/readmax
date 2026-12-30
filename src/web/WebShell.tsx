// The web version around the apps' screens: it opens the library first, and
// steps aside when another tab uses it.
import { useEffect, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import App from "../App";
import { acceptDrops } from "./drop";
import { session, type Stage } from "./session";
import "../library/ui/library.css";
import "./web.css";

/** At once, not at React's next chance: a book on screen must save its place
 *  before the library closes. */
const subscribe = (changed: () => void) =>
  session.subscribe(() => flushSync(changed));
const stageNow = (): Stage => session.stage;

function Notice({ text }: { text: string }) {
  const [shown, setShown] = useState(true);
  if (!shown) return null;
  return (
    <aside className="lib web-notice" role="alert">
      <p>{text}</p>
      <button onClick={() => setShown(false)}>Close</button>
    </aside>
  );
}

export default function WebShell() {
  const stage = useSyncExternalStore(subscribe, stageNow);
  useEffect(() => void session.begin(), []);
  const ready = stage.kind === "ready";
  useEffect(() => (ready ? acceptDrops() : undefined), [ready]);

  switch (stage.kind) {
    case "starting":
      return (
        <main className="lib web-page">
          <p className="web-starting">Opening your library...</p>
        </main>
      );
    case "ready":
      return (
        <>
          <App />
          {stage.notice && <Notice text={stage.notice} />}
        </>
      );
    case "elsewhere":
      return (
        <main className="lib web-page">
          <h1>Readmax is open in another tab</h1>
          <p>One tab at a time can use your library.</p>
          {stage.error && (
            <p className="error" role="alert">
              {stage.error}
            </p>
          )}
          <button className="primary" onClick={() => void session.takeOver()}>
            Use it here
          </button>
        </main>
      );
    case "failed":
      return (
        <main className="lib web-page">
          <h1>Your library did not open</h1>
          <p className="error" role="alert">
            {stage.message}
          </p>
          <p>
            Your books are still in this browser. If a reload does not help,
            close every Readmax tab and open it again.
          </p>
          <button className="primary" onClick={() => location.reload()}>
            Reload
          </button>
        </main>
      );
  }
}
