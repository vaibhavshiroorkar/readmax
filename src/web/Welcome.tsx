// The library with no books yet, in a browser: often the first thing anyone
// sees of Readmax.
import { FORMAT_NAMES } from "../library/formats";
import { session } from "./session";

const RELEASES_URL =
  "https://github.com/vaibhavshiroorkar/readmax/releases/latest";

export default function Welcome({ onAdd }: { onAdd: () => void }) {
  const { stage } = session;
  const lasts = stage.kind !== "ready" || stage.kept === "browser";
  return (
    <section className="web-welcome">
      <h2>Read your books here</h2>
      <p>
        Add {FORMAT_NAMES} files
        <span className="web-drop">, or drop them on this page</span>.{" "}
        {lasts
          ? "They stay in this browser: nothing is uploaded."
          : "This window keeps nothing: your books and places go when you close it. Use a normal window, not a private one, to keep them."}
      </p>
      <button className="primary" onClick={onAdd}>
        Add books
      </button>
      <ul>
        <li>
          <a href={RELEASES_URL} target="_blank" rel="noreferrer">
            Get the Windows or Android app
          </a>
        </li>
        <li>
          <a href="/help/" target="_blank">
            Documentation
          </a>
        </li>
        <li>
          <a href="/privacy.html" target="_blank">
            Privacy
          </a>
        </li>
      </ul>
    </section>
  );
}
