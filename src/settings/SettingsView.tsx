// The Settings page, from the menu drawer. Reading settings are the same
// ones the reader's sheets change, shown here all at once; they apply to
// the next book opened on this device.
import { useEffect, useState } from "react";
import {
  FlowControls,
  PageFitControls,
  TextControls,
  ThemeControls,
  VolumeKeyControls,
} from "../reader/ReaderSheets";
import {
  loadSettings,
  saveSettings,
  type ReaderSettings,
} from "../reader/settings";
import { loadUserFonts, type FontFile } from "../reader/userFonts";
import { isAndroid } from "../ui/platform";
import { logFailure } from "../util/log";
import {
  getAppSettings,
  setAppSettings,
  type AppSettings,
} from "./appSettings";
import "./settings.css";

export function SettingsView({
  version,
  onFolders,
}: {
  version: string | null;
  onFolders: () => void;
}) {
  const [reader, setReader] = useState<ReaderSettings>(() => loadSettings());
  const [userFonts, setUserFonts] = useState<readonly FontFile[]>([]);
  const [app, setApp] = useState<AppSettings | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadUserFonts().then(setUserFonts, (e: unknown) =>
      setError(logFailure("FONTS load failed", e)),
    );
    if (!isAndroid)
      getAppSettings().then(setApp, (e: unknown) =>
        setError(logFailure("APP_SETTINGS load failed", e)),
      );
  }, []);

  function changeReader(next: ReaderSettings) {
    setReader(next);
    saveSettings(next);
  }

  async function changeApp(next: AppSettings) {
    setError(null);
    try {
      await setAppSettings(next);
      setApp(next);
    } catch (e) {
      setError(logFailure("APP_SETTINGS save failed", e));
    }
  }

  const controls = { settings: reader, onChange: changeReader };
  return (
    <div className="settings">
      {error && (
        <p className="settings-error" role="alert">
          {error}
        </p>
      )}
      <section>
        <h2>Reading</h2>
        <p className="settings-note">
          For every book on this device. The Text, Theme and Layout buttons in a
          book change the same settings.
        </p>
        <TextControls
          {...controls}
          userFonts={userFonts}
          onFontsChange={setUserFonts}
        />
        <p className="sheet-label">Theme</p>
        <ThemeControls {...controls} />
        <p className="sheet-label">EPUB books</p>
        <FlowControls {...controls} />
        <p className="sheet-label">PDF and comic pages</p>
        <PageFitControls {...controls} />
        <VolumeKeyControls {...controls} />
      </section>

      {app && (
        <section>
          <h2>Window</h2>
          <p className="sheet-label">Close button</p>
          <div className="seg">
            {(
              [
                [true, "Hide to the tray"],
                [false, "Quit Readmax"],
              ] as const
            ).map(([closeToTray, label]) => (
              <button
                key={label}
                aria-pressed={app.closeToTray === closeToTray}
                onClick={() => void changeApp({ ...app, closeToTray })}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="settings-note">
            Hidden, Readmax keeps watching your folders for new books. Quit is
            also in the tray icon's menu.
          </p>
        </section>
      )}

      <section>
        <h2>Library</h2>
        <p className="settings-note">
          Folders, rescans and which files to skip are in Folders and rules.
        </p>
        <button className="settings-link" onClick={onFolders}>
          Open Folders and rules
        </button>
      </section>

      <section>
        <h2>About</h2>
        <p className="settings-note">
          {version ? `Readmax ${version}.` : "Readmax."} Reading fonts: EB
          Garamond and Literata, under the SIL Open Font License.
        </p>
      </section>
    </div>
  );
}
