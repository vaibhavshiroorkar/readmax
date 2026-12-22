// The list of OPDS catalogs, with the ways to add one: a feed link, or on
// Android a PC that shares its library.
import { type ReactNode, useState } from "react";
import { AddRow, LinkList } from "../internet/LinkList";
import type { Folder } from "../library/library";
import { PairForm } from "../share/PairForm";
import { Icon } from "../ui/Icon";
import { isAndroid } from "../ui/platform";
import { usePresence } from "../ui/presence";
import { Sheet } from "../ui/Sheet";
import {
  addSource,
  hiddenBuiltIns,
  removeSource,
  renameSource,
  restoreBuiltIns,
  type Source,
} from "./sources";

export function SourceList({
  nav,
  sources,
  target,
  onOpen,
  onChange,
}: {
  nav: ReactNode;
  sources: Source[];
  target: Folder | null | undefined;
  onOpen: (s: Source) => void;
  onChange: () => void;
}) {
  const [pairing, setPairing] = useState(false);
  const pair = usePresence(pairing || null);
  const hidden = hiddenBuiltIns();

  return (
    <>
      <LinkList
        nav={nav}
        links={sources}
        what="catalog"
        linkLabel="Feed link"
        placeholder="https://example.org/opds"
        addHint="An OPDS feed, such as your own Calibre, Kavita or Komga."
        empty="No catalogs yet."
        target={target}
        onOpen={onOpen}
        onAdd={(url, name) => {
          addSource(localStorage, url, name);
          onChange();
        }}
        onRename={(id, name) => {
          renameSource(localStorage, id, name);
          onChange();
        }}
        onRemove={(id) => {
          removeSource(localStorage, id);
          onChange();
        }}
        more={
          <>
            {isAndroid && (
              <AddRow label="Pair with a PC" onClick={() => setPairing(true)} />
            )}
            {hidden.length > 0 && (
              <li>
                <button
                  className="catalog-row catalog-add-row"
                  onClick={() => {
                    restoreBuiltIns(localStorage);
                    onChange();
                  }}
                >
                  <Icon name="refresh" />
                  <span>
                    Show {hidden.map((s) => s.title).join(" and ")} again
                  </span>
                </button>
              </li>
            )}
          </>
        }
      />
      {pair.shown && (
        <Sheet
          title="Pair with a PC"
          onClose={() => setPairing(false)}
          leaving={pair.leaving}
        >
          <PairForm onPaired={onChange} />
        </Sheet>
      )}
    </>
  );
}
