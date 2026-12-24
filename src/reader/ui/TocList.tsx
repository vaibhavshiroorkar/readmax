// The book's table of contents, scrolled to where you are.
import { useEffect, useRef } from "react";
import type { TocItem } from "../engine/foliate";

export function TocList({
  toc,
  currentHref,
  onSelect,
}: {
  toc: TocItem[];
  currentHref: string | undefined;
  onSelect: (href: string) => void;
}) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    list.current
      ?.querySelector('[aria-current="location"]')
      ?.scrollIntoView({ block: "center" });
  }, []);
  if (toc.length === 0)
    return <p className="sheet-empty">This book has no table of contents.</p>;
  return (
    <ol className="toc-list" ref={list}>
      <TocItems items={toc} currentHref={currentHref} onSelect={onSelect} />
    </ol>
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
