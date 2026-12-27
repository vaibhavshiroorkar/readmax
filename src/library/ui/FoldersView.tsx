import { Fragment, useEffect, useState } from "react";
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
import { ActionRow, Button, Expand, Section } from "../../settings/Section";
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
  const now = useNow();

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
    <Section title="Watched folders">
      {folders.length === 0 && (
        <p className="settings-item">Use + to add a folder.</p>
      )}
      {error && (
        <p className="settings-item error" role="alert">
          {error}
        </p>
      )}
      {folders.map((f) => {
        const report = lastReport?.folderId === f.id ? lastReport : null;
        return (
          <Fragment key={f.id}>
            <ActionRow
              label={displayPath(f.path)}
              hint={
                confirm === f.id
                  ? "Remove this folder? Your reading progress stays."
                  : `${f.books} books, ${scannedText(f.lastScanAt, now)}${
                      report ? `. Last scan: ${describeReport(report)}` : ""
                    }`
              }
            >
              {confirm === f.id ? (
                <>
                  <Button
                    kind="danger"
                    onClick={() =>
                      void run("REMOVE_FOLDER_FAILED", async () => {
                        await removeFolder(f.id);
                        setConfirm(null);
                      })
                    }
                  >
                    Remove
                  </Button>
                  <Button onClick={() => setConfirm(null)}>Cancel</Button>
                </>
              ) : (
                <>
                  <Button
                    onClick={() =>
                      void run("RESCAN_FAILED", () => rescanFolder(f.id))
                    }
                  >
                    Rescan
                  </Button>
                  <Button kind="danger" onClick={() => setConfirm(f.id)}>
                    Remove
                  </Button>
                </>
              )}
            </ActionRow>
            {report && report.problems.length > 0 && (
              <Expand label={`${report.problems.length} files had problems`}>
                <ul className="folders-problems">
                  {report.problems.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </Expand>
            )}
          </Fragment>
        );
      })}
      {rules && (
        <Expand label="What to leave out" hint="File patterns, small PDFs">
          <p className="settings-note">
            One pattern per line, as in .gitignore. A .readmaxignore file in a
            folder adds rules for that folder.
          </p>
          <textarea
            className="rules-patterns"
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
              <span>KB</span>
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
              <span>pages</span>
            </label>
          </div>
          <div className="settings-actions">
            <Button
              kind="main"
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
            </Button>
            <Button
              onClick={() =>
                void defaultRules()
                  .then(setDraft)
                  .catch((e: unknown) =>
                    setError(logFailure("DEFAULT_RULES_FAILED", e)),
                  )
              }
            >
              Use the defaults
            </Button>
          </div>
        </Expand>
      )}
    </Section>
  );
}
