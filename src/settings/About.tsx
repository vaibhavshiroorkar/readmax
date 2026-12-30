// Settings, About: the version and updates, links to the documentation
// and the website, and the licences.
import { useState } from "react";
import { can } from "../platform/abilities";
import { UpdateCheck } from "../update/UpdateCheck";
import type { Updates } from "../update/useUpdate";
import { logFailure } from "../util/log";
import { OpenRow, Section } from "./Section";
import { openSitePage, type SitePage } from "./sitePage";

/** The web version: nothing to update, and one thing to know. */
function InBrowser({ version }: { version: string | null }) {
  return (
    <Section title={version ? `Readmax ${version}` : "Readmax"}>
      <p className="settings-item">
        Your books are only in this browser. Clearing its data for this site
        removes them. The Windows and Android apps are on the website.
      </p>
    </Section>
  );
}

export function About({ updates }: { updates: Updates }) {
  const [error, setError] = useState<string | null>(null);

  function open(page: SitePage) {
    setError(null);
    openSitePage(page).catch((e: unknown) =>
      setError(logFailure("SITE open failed", e)),
    );
  }

  return (
    <>
      {can.updater ? (
        <UpdateCheck
          state={updates.state}
          version={updates.version}
          checkedAt={updates.checkedAt}
          onCheck={() => void updates.check()}
          onInstall={() => void updates.install()}
        />
      ) : (
        <InBrowser version={updates.version} />
      )}
      <Section title="Documentation and website">
        {error && (
          <p className="settings-error" role="alert">
            {error}
          </p>
        )}
        <OpenRow
          icon="info"
          label="Documentation"
          hint="Short answers, in your browser"
          onClick={() => open("help")}
        />
        <OpenRow
          icon="globe"
          label="Readmax website"
          hint="readmax.shiroorkar.com"
          onClick={() => open("home")}
        />
      </Section>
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
