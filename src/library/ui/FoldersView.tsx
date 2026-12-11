import { useEffect, useState } from "react";
import {
  defaultRules,
  describeReport,
  displayPath,
  getRules,
  removeFolder,
  rescanFolder,
  setRules,
  type Folder,
  type ImportReport,
  type Rules,
} from "../library";
import { logFailure } from "../../util/log";

function when(ms: number | null): string {
  return ms ? new Date(ms).toLocaleString() : "not yet";
}

export function FoldersView({
  folders,
  lastReport,
  onAdd,
  onChanged,
}: {
  folders: Folder[];
  lastReport: ImportReport | null;
  onAdd: () => void;
  onChanged: () => Promise<void>;
}) {
  const [rules, setDraft] = useState<Rules | null>(null);
  const [saved, setSaved] = useState<Rules | null>(null);
  const [confirm, setConfirm] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getRules()
      .then((r) => {
        setDraft(r);
        setSaved(r);
      })
      .catch((e: unknown) => setError(logFailure("GET_RULES_FAILED", e)));
  }, []);

  async function run(tag: string, action: () => Promise<void>) {
    setError(null);
    try {
      await action();
      await onChanged();
    } catch (e) {
      setError(logFailure(tag, e));
    }
  }

  const dirty = JSON.stringify(rules) !== JSON.stringify(saved);

  return (
    <div className="folders">
      <section>
        <div className="folders-head">
          <h2>Folders</h2>
          <button className="primary" onClick={onAdd}>
            Add a folder
          </button>
        </div>
        <p className="folders-note">
          Readmax reads only these folders. It looks for new books when it
          starts, when you rescan, and on Windows as soon as files change.
        </p>
        {error && <p className="error">{error}</p>}
        <ul className="folders-list">
          {folders.map((f) => (
            <li key={f.id}>
              <div>
                <p className="folders-path">{displayPath(f.path)}</p>
                <p className="folders-meta">
                  {f.books} books, scanned {when(f.lastScanAt)}
                  {lastReport?.folderId === f.id &&
                    `. Last scan: ${describeReport(lastReport)}`}
                </p>
                {lastReport?.folderId === f.id &&
                  lastReport.problems.length > 0 && (
                    <details className="folders-problems">
                      <summary>
                        {lastReport.problems.length} files had problems
                      </summary>
                      <ul>
                        {lastReport.problems.map((p) => (
                          <li key={p}>{p}</li>
                        ))}
                      </ul>
                    </details>
                  )}
              </div>
              <div className="folders-actions">
                <button
                  onClick={() =>
                    void run("RESCAN_FAILED", () => rescanFolder(f.id))
                  }
                >
                  Rescan
                </button>
                {confirm === f.id ? (
                  <button
                    className="danger"
                    onClick={() =>
                      void run("REMOVE_FOLDER_FAILED", async () => {
                        await removeFolder(f.id);
                        setConfirm(null);
                      })
                    }
                  >
                    Remove, keeping reading progress
                  </button>
                ) : (
                  <button onClick={() => setConfirm(f.id)}>Remove</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {rules && (
        <section className="rules">
          <h2>What to leave out</h2>
          <p className="folders-note">
            One pattern per line, in the same syntax as a .gitignore file. A
            name ending in / is a folder. A line starting with ! takes something
            back. A .readmaxignore file inside a folder adds rules for that
            folder only.
          </p>
          <textarea
            aria-label="Patterns to leave out"
            rows={Math.max(6, rules.exclude.length + 1)}
            value={rules.exclude.join("\n")}
            onChange={(e) =>
              setDraft({ ...rules, exclude: e.target.value.split("\n") })
            }
          />
          <div className="rules-numbers">
            <label>
              Leave out PDFs under
              <input
                type="number"
                min={0}
                value={rules.minPdfKb}
                onChange={(e) =>
                  setDraft({ ...rules, minPdfKb: Number(e.target.value) })
                }
              />
              KB
            </label>
            <label>
              or under
              <input
                type="number"
                min={0}
                value={rules.minPdfPages}
                onChange={(e) =>
                  setDraft({ ...rules, minPdfPages: Number(e.target.value) })
                }
              />
              pages
            </label>
          </div>
          <div className="rules-actions">
            <button
              className="primary"
              disabled={!dirty}
              onClick={() =>
                void run("SET_RULES_FAILED", async () => {
                  const clean = {
                    ...rules,
                    exclude: rules.exclude.map((l) => l.trim()).filter(Boolean),
                  };
                  await setRules(clean);
                  setDraft(clean);
                  setSaved(clean);
                })
              }
            >
              Save and rescan
            </button>
            <button
              onClick={() =>
                void defaultRules()
                  .then(setDraft)
                  .catch((e: unknown) =>
                    setError(logFailure("DEFAULT_RULES_FAILED", e)),
                  )
              }
            >
              Use the defaults
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
