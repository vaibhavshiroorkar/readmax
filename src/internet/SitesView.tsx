// Internet, Websites: saved sites, and the one open now. The open site stays
// loaded while the user visits other screens (SiteBrowser).
import { type ReactNode, useEffect, useState } from "react";
import { useSaveFolder } from "../catalog/useSaveFolder";
import type { BookEntry } from "../library/books";
import type { Folder } from "../library/library";
import { SiteBrowser } from "./SiteBrowser";
import { onSettingsSynced, touches } from "../sync/signals";
import { LinkList } from "./LinkList";
import { addSite, loadSites, removeSite, renameSite, type Site } from "./sites";

let lastOpen: Site | null = null;

export function SitesView({
  nav,
  folders,
  covered,
  onOpenBook,
}: {
  /** The switch between the parts, shown above the list. */
  nav: ReactNode;
  folders: Folder[];
  covered: boolean;
  onOpenBook: (book: BookEntry) => void;
}) {
  const [sites, setSites] = useState(() => loadSites());
  useEffect(
    () =>
      onSettingsSynced((keys) => {
        if (touches(keys, "site.")) setSites(loadSites());
      }),
    [],
  );
  const reload = () => setSites(loadSites());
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
        onOpen={onOpenBook}
        onClose={() => setOpen(null)}
      />
    );
  return (
    <LinkList
      nav={nav}
      links={sites}
      what="website"
      placeholder="example.org"
      empty="Add a site you get books from. It opens inside Readmax."
      target={target}
      onOpen={setOpen}
      onAdd={(url, name) => {
        addSite(localStorage, url, name);
        reload();
      }}
      onRename={(id, name) => {
        renameSite(localStorage, id, name);
        reload();
      }}
      onRemove={(id) => {
        removeSite(localStorage, id);
        reload();
      }}
    />
  );
}
