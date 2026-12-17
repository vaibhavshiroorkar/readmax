// The Internet tab: saved sites, and the one open now. The open site stays
// loaded while the user visits other screens (SiteBrowser).
import { useEffect, useState } from "react";
import { useSaveFolder } from "../catalog/useSaveFolder";
import type { Folder } from "../library/library";
import { SiteBrowser } from "./SiteBrowser";
import { SiteList } from "./SiteList";
import { loadSites, type Site } from "./sites";
import "../catalog/catalog.css";
import "./internet.css";
import { onSettingsSynced, touches } from "../sync/signals";

let lastOpen: Site | null = null;

export function InternetView({
  folders,
  covered,
}: {
  folders: Folder[];
  covered: boolean;
}) {
  const [sites, setSites] = useState(() => loadSites());
  useEffect(
    () =>
      onSettingsSynced((keys) => {
        if (touches(keys, "site.")) setSites(loadSites());
      }),
    [],
  );
  const [open, setOpen] = useState<Site | null>(lastOpen);
  const { target } = useSaveFolder(folders);

  useEffect(() => {
    lastOpen = open;
  }, [open]);

  if (open)
    return (
      <SiteBrowser
        site={open}
        folderId={target?.id ?? null}
        covered={covered}
        onClose={() => setOpen(null)}
      />
    );
  return (
    <SiteList
      sites={sites}
      target={target}
      onOpen={setOpen}
      onChange={() => setSites(loadSites())}
    />
  );
}
