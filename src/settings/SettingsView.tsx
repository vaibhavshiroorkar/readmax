// The Settings page, from the menu drawer: a list of categories, each
// opening its own page. Account has its own drawer entry, so the list
// leaves it out. Reading settings are the ones the reader's sheets
// change too; they apply to the next book opened on this device.
import { useEffect, useState, type ReactNode } from "react";
import {
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
  type ReaderSettings,
} from "../reader/settings/settings";
import { loadUserFonts, type FontFile } from "../reader/settings/userFonts";
import { Icon, type IconName } from "../ui/Icon";
import { isAndroid } from "../ui/platform";
import { logFailure } from "../util/log";
import {
  getAppSettings,
  setAppSettings,
  type AppSettings,
} from "./appSettings";
import { ShareCategory } from "../share/ShareCategory";
import { AccountCategory } from "./AccountCategory";
import { CATEGORIES, type SettingsCategory } from "./categories";
import { UpdateCheck } from "../update/UpdateCheck";
import type { Updates } from "../update/useUpdate";
import {
  ColoursCategory,
  PagesCategory,
  ScreenCategory,
  TextCategory,
} from "./ReadingCategories";
import "./settings.css";
import { onSettingsSynced, touches } from "../sync/signals";

export function SettingsView({
  updates,
  category,
  onCategory,
  foldersPage,
}: {
  updates: Updates;
  category: SettingsCategory | undefined;
  onCategory: (category: SettingsCategory) => void;
  /** Folders and rules needs the library's state, which the caller holds. */
  foldersPage: ReactNode;
}) {
  const version = updates.version;
  const [reader, setReader] = useState<ReaderSettings>(() => loadSettings());
  useEffect(
    () =>
      onSettingsSynced((keys) => {
        if (touches(keys, "reader.")) setReader(loadSettings());
      }),
    [],
  );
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
  function page() {
    switch (category) {
      case "account":
        return <AccountCategory />;
      case "folders":
        return foldersPage;
      case "text":
        return (
          <TextCategory
            {...controls}
            userFonts={userFonts}
            onFontsChange={setUserFonts}
          />
        );
      case "colours":
        return <ColoursCategory {...controls} />;
      case "pages":
        return <PagesCategory {...controls} />;
      case "screen":
        return <ScreenCategory {...controls} />;
      case "window":
        return app && <WindowCategory app={app} onChange={changeApp} />;
      case "share":
        return <ShareCategory />;
      case "about":
        return <About updates={updates} />;
      case undefined:
        return (
          <CategoryList
            onCategory={onCategory}
            onReset={() => changeReader(DEFAULT_SETTINGS)}
          />
        );
    }
  }

  return (
    <div className="settings">
      {error && (
        <p className="settings-error" role="alert">
          {error}
        </p>
      )}
      <div className="settings-page">{page()}</div>
      {category === undefined && version && (
        <p className="settings-note settings-version">Version {version}</p>
      )}
    </div>
  );
}

function CategoryList({
  onCategory,
  onReset,
}: {
  onCategory: (category: SettingsCategory) => void;
  onReset: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [reset, setReset] = useState(false);
  const shown = CATEGORIES.filter(
    (c) => c.id !== "account" && !(c.desktopOnly && isAndroid),
  );
  return (
    <>
      <p className="settings-note settings-intro">
        For this device. The Text, Theme and Layout buttons in a book change the
        same reading settings.
      </p>
      <nav className="settings-list" aria-label="Settings">
        {shown.map((c) => (
          <Row
            key={c.id}
            icon={c.icon}
            label={c.label}
            hint={c.hint}
            onClick={() => onCategory(c.id)}
          />
        ))}
      </nav>
      <div className="settings-reset">
        {reset ? (
          <p className="settings-note" role="status">
            Reading settings are back to their defaults.
          </p>
        ) : (
          <button
            className="settings-link"
            onClick={() => {
              if (!confirming) return setConfirming(true);
              onReset();
              setReset(true);
            }}
          >
            {confirming
              ? "Tap again to reset reading settings"
              : "Reset reading settings"}
          </button>
        )}
        {!reset && (
          <p className="settings-note">
            Fonts you added, your library and your place in each book stay.
          </p>
        )}
      </div>
    </>
  );
}

function Row({
  icon,
  label,
  hint,
  onClick,
}: {
  icon: IconName;
  label: string;
  hint: string;
  onClick: () => void;
}) {
  return (
    <button className="settings-row" onClick={onClick}>
      <Icon name={icon} size={22} />
      <span>
        {label}
        <small>{hint}</small>
      </span>
      <Icon name="chevron" size={20} />
    </button>
  );
}

function WindowCategory({
  app,
  onChange,
}: {
  app: AppSettings;
  onChange: (next: AppSettings) => Promise<void>;
}) {
  return (
    <>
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
            onClick={() => void onChange({ ...app, closeToTray })}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="settings-note">
        Hidden, Readmax keeps watching your folders for new books. Quit is also
        in the tray icon's menu.
      </p>
    </>
  );
}

function About({ updates }: { updates: Updates }) {
  const { version } = updates;
  return (
    <>
      <p className="settings-about-name">
        Readmax{version ? ` ${version}` : ""}
      </p>
      <p className="settings-note">
        A reader for EPUB, PDF and comic books, on Android and Windows.
      </p>
      <UpdateCheck
        state={updates.state}
        onCheck={() => void updates.check()}
        onInstall={() => void updates.install()}
      />
      <p className="sheet-label">Licences</p>
      <p className="settings-note">
        Reading fonts: EB Garamond and Literata, under the SIL Open Font
        License. Books are drawn with foliate-js (MIT) and PDF.js (Apache 2.0).
      </p>
      <p className="settings-note">
        Word meanings: Open English WordNet 2026 by the Open English Wordnet
        team (CC BY 4.0), based on Princeton WordNet (WordNet License).
      </p>
    </>
  );
}
