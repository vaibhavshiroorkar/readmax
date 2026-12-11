import { COVER_TONES } from "../query";

// Three plain covers fanned out, in the same tones generated covers use.
// The upright one is drawn last so it sits in front.
const FAN = [
  { tone: COVER_TONES[0], turn: -10 },
  { tone: COVER_TONES[4], turn: 10 },
  { tone: COVER_TONES[2], turn: 0 },
];

/** First run: no folders and no books yet. */
export function Welcome({
  onAddFolder,
  onOpenFile,
}: {
  onAddFolder: () => void;
  onOpenFile: () => void;
}) {
  return (
    <div className="welcome">
      <div className="welcome-fan" aria-hidden="true">
        {FAN.map((c, i) => (
          <span
            key={i}
            className="welcome-cover"
            style={{ background: c.tone, rotate: `${c.turn}deg` }}
          >
            <span className="welcome-line" />
            <span className="welcome-line short" />
          </span>
        ))}
      </div>
      <h1>Choose where your books live</h1>
      <p>
        Readmax reads only the folders you pick. Before it imports anything, it
        shows what it found and what it will leave out, like invoices and
        WhatsApp files.
      </p>
      <button className="primary welcome-add" onClick={onAddFolder}>
        Add a folder
      </button>
      <button className="link" onClick={onOpenFile}>
        or open a single file
      </button>
    </div>
  );
}
