// The Contents sheet: the book's table of contents, scrolled to where you are.
import { useEffect, useRef } from "react";
import { Sheet } from "../../ui/Sheet";
import type { TocItem } from "../engine/foliate";

export function TocSheet({
  toc,
  currentHref,
  onSelect,
  onClose,
  leaving,
}: {
  toc: TocItem[];
  currentHref: string | undefined;
  onSelect: (href: string) => void;
  onClose: () => void;
  leaving?: boolean;
}) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    list.current
      ?.querySelector('[aria-current="location"]')
      ?.scrollIntoView({ block: "center" });
  }, []);
  return (
    <Sheet title="Contents" tall onClose={onClose} leaving={leaving}>
      {toc.length === 0 ? (
        <p className="sheet-empty">This book has no table of contents.</p>
      ) : (
        <ol className="toc-list" ref={list}>
          <TocItems items={toc} currentHref={currentHref} onSelect={onSelect} />
        </ol>
      )}
    </Sheet>
  );
}

function TocItems({
  items,
  currentHref,
  onSelect,
  depth = 0,
}: {
  items: TocItem[];
  currentHref: string | undefined;
  onSelect: (href: string) => void;
  depth?: number;
}) {
  return items.map((item, i) => (
    <li key={`${item.href}-${i}`}>
      <button
        className="toc-item"
        style={{ paddingLeft: `${0.75 + depth}rem` }}
        aria-current={item.href === currentHref ? "location" : undefined}
        onClick={() => onSelect(item.href)}
      >
        {item.label.trim() || "Untitled"}
      </button>
      {item.subitems?.length ? (
        <ol>
          <TocItems
            items={item.subitems}
            currentHref={currentHref}
            onSelect={onSelect}
            depth={depth + 1}
          />
        </ol>
      ) : null}
    </li>
  ));
}
