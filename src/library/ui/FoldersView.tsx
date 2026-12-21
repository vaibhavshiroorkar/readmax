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
import { currentMainFolder, setMainFolder } from "../mainFolder";
import { More, Section } from "../../settings/Section";
import { sinceText, useNow } from "../../settings/SyncControls";

export function scannedText(ms: number | null, now: number): string {
  return ms ? `scanned ${sinceText(ms, now)}` : "not scanned yet";
}

export function FoldersView({
  folders,
  lastReport,
  onChanged,
}: {
  folders: Folder[];
  lastReport: ImportReport | null;
  onChanged: () => Promise<void>;
}) {
  const [rules, setDraft] = useState<Rules | null>(null);
  const [saved, setSaved] = useState<Rules | null>(null);
  const [confirm, setConfirm] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mainId, setMainId] = useState<number | null>(null);
  const now = useNow();

  useEffect(() => {
    currentMainFolder()
      .then((f) => setMainId(f?.id ?? null))
      .catch((e: unknown) => setError(logFailure("MAIN_FOLDER load", e)));
  }, [folders]);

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
      {folders.length > 0 && mainId !== null && (
        <Section title="Main folder">
          <label className="sheet-label" htmlFor="main-folder">
            Downloads and synced books go here
          </label>
          <select
            id="main-folder"
            className="settings-direction"
            value={mainId}
            onChange={(e) => {
              const id = Number(e.target.value);
              void run("SET_MAIN_FOLDER_FAILED", async () => {
                await setMainFolder(id);
                setMainId(id);
              });
            }}
          >
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {displayPath(f.path)}
              </option>
            ))}
          </select>
          <p className="settings-note">Changing it moves no books.</p>
        </Section>
      )}
      <Section title="Watched folders">
        {folders.length === 0 && (
          <p className="settings-item">Use + to add a folder.</p>
        )}
        {error && <p className="settings-item error">{error}</p>}
        <ul className="folders-list">
          {folders.map((f) => (
            <li key={f.id}>
              <div>
                <p className="folders-path">{displayPath(f.path)}</p>
                <p className="folders-meta">
                  {f.books} books, {scannedText(f.lastScanAt, now)}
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
      </Section>

      {rules && (
        <div className="rules">
          <More title="What to leave out">
            <p className="settings-note">
              One pattern per line, as in .gitignore. A .readmaxignore file in a
              folder adds rules for that folder.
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
                      exclude: rules.exclude
                        .map((l) => l.trim())
                        .filter(Boolean),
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
          </More>
        </div>
      )}
    </div>
  );
}
