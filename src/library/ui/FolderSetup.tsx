// First launch: Windows gets Documents\Readmax with no question; Android
// shows this sheet once, since a shared folder needs the system picker.
import { useEffect, useRef, useState } from "react";
import { Icon } from "../../ui/Icon";
import { isAndroid } from "../../ui/platform";
import { usePresence } from "../../ui/presence";
import { Sheet } from "../../ui/Sheet";
import { logFailure } from "../../util/log";
import {
  markSetupDone,
  pickMainFolder,
  startFirstLaunch,
  SUGGESTED_FOLDER,
} from "../firstLaunch";

export function FolderSetup({ onAdded }: { onAdded: () => Promise<void> }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sheet = usePresence(asking ? true : null);
  // Once per launch, whatever the parent passes on later renders.
  const added = useRef(onAdded);

  useEffect(() => {
    startFirstLaunch(isAndroid)
      .then(async (step) => {
        if (step === "ask") setAsking(true);
        // Windows: Documents\Readmax was just made; show it in the list.
        if (step === "make") await added.current();
      })
      .catch((e: unknown) => logFailure("SETUP first launch", e));
  }, []);

  async function pick(startIn?: string) {
    setError(null);
    try {
      if (!(await pickMainFolder(startIn))) return;
      setAsking(false);
      await onAdded();
    } catch (e) {
      setError(logFailure("SETUP pick folder", e));
    }
  }

  function later() {
    markSetupDone();
    setAsking(false);
  }

  if (!sheet.shown) return null;
  return (
    <Sheet
      title="Where your books live"
      onClose={later}
      leaving={sheet.leaving}
    >
      <p className="hint">
        Readmax keeps downloads and books from your other devices in one folder.
        Pick {SUGGESTED_FOLDER} and Readmax makes it; then tap Use this folder
        and Allow.
      </p>
      {/* The picker refuses Download itself but takes a folder inside it.
          Readmax cannot see what is in Download, so it says this to all. */}
      <p className="hint">
        Books loose in Download? Android does not let apps use that folder
        itself. Move them into a folder inside it, such as Download/Books, then
        choose that folder.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button
        className="sheet-option"
        onClick={() => void pick(SUGGESTED_FOLDER)}
      >
        <Icon name="folder" size={24} />
        <span>
          Use {SUGGESTED_FOLDER}
          <small>Change it later in Settings, Folders.</small>
        </span>
      </button>
      <button className="sheet-option" onClick={() => void pick()}>
        <Icon name="folder" size={24} />
        <span>Choose another folder</span>
      </button>
      <button className="sheet-option" onClick={later}>
        <Icon name="close" size={24} />
        <span>
          Not now
          <small>Add a folder any time with +.</small>
        </span>
      </button>
    </Sheet>
  );
}
