// The Settings page, from the menu drawer: a list of categories in two
// groups, each opening its own page. Account has its own drawer entry, so
// the list leaves it out. Reading settings are the ones the reader's sheets
// change too.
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
import { listedCategories, type SettingsCategory } from "./categories";
import { aboutHint, UpdateCheck } from "../update/UpdateCheck";
import type { Updates } from "../update/useUpdate";
import {
  ColoursCategory,
  PagesCategory,
  TextCategory,
} from "./ReadingCategories";
import { Section } from "./Section";
import "./settings.css";
import { onSettingsSynced, touches } from "../sync/signals";

export function SettingsView({
  updates,
  category,
  onCategory,
  foldersPage,
  problemsPage,
  problems,
}: {
  updates: Updates;
  category: SettingsCategory | undefined;
  onCategory: (category: SettingsCategory) => void;
  /** Folders needs the library's state, which the caller holds. */
  foldersPage: ReactNode;
  problemsPage: ReactNode;
  /** How many library problems there are to fix. */
  problems: number;
}) {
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
      case "problems":
        return problemsPage;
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
      case "window":
        return app && <WindowCategory app={app} onChange={changeApp} />;
      case "share":
        return <ShareCategory />;
      case "about":
        return <About updates={updates} />;
      case undefined:
        return (
          <CategoryList
            aboutHint={aboutHint(updates.state, updates.version)}
            problems={problems}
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
    </div>
  );
}

function CategoryList({
  aboutHint,
  problems,
  onCategory,
  onReset,
}: {
  aboutHint: string;
  problems: number;
  onCategory: (category: SettingsCategory) => void;
  onReset: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [reset, setReset] = useState(false);
  const shown = listedCategories(isAndroid);
  const groups = [
    ["reading", "Reading"],
    ["app", "Library and app"],
  ] as const;
  return (
    <>
      {groups.map(([group, title]) => (
        <section key={group} className="settings-section">
          <h2 className="settings-heading">{title}</h2>
          <nav className="settings-list" aria-label={title}>
            {shown
              .filter((c) => c.group === group)
              .map((c) => (
                <Row
                  key={c.id}
                  icon={c.icon}
                  label={c.label}
                  hint={c.id === "about" ? aboutHint : c.hint}
                  count={c.id === "problems" ? problems : 0}
                  onClick={() => onCategory(c.id)}
                />
              ))}
          </nav>
        </section>
      ))}
      <div className="settings-reset settings-after">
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
        {confirming && !reset && (
          <p className="settings-note">Your fonts, books and places stay.</p>
        )}
      </div>
    </>
  );
}

function Row({
  icon,
  label,
  hint,
  count,
  onClick,
}: {
  icon: IconName;
  label: string;
  hint: string;
  /** Things to fix; 0 shows nothing. */
  count: number;
  onClick: () => void;
}) {
  return (
    <button className="settings-row" onClick={onClick}>
      <Icon name={icon} size={22} />
      <span>
        {label}
        <small>{hint}</small>
      </span>
      {count > 0 && (
        <span className="count" aria-label={`${count} to fix`}>
          {count}
        </span>
      )}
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
    <Section>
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
        Hidden, Readmax still adds new books. Quit from the tray icon.
      </p>
    </Section>
  );
}

function About({ updates }: { updates: Updates }) {
  return (
    <>
      <UpdateCheck
        state={updates.state}
        version={updates.version}
        checkedAt={updates.checkedAt}
        onCheck={() => void updates.check()}
        onInstall={() => void updates.install()}
      />
      <Section title="Licences">
        <p className="settings-item">
          Fonts: EB Garamond and Literata (SIL Open Font License).
        </p>
        <p className="settings-item">
          Book display: foliate-js (MIT) and PDF.js (Apache 2.0).
        </p>
        <p className="settings-item">
          Word meanings: Open English WordNet 2026 by the Open English Wordnet
          team (CC BY 4.0), based on Princeton WordNet (WordNet License).
        </p>
      </Section>
    </>
  );
}
