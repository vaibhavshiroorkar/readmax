import type { TocItem } from "./foliate";

interface TocPanelProps {
  toc: TocItem[];
  currentHref: string | undefined;
  onSelect: (href: string) => void;
}

export function TocPanel({ toc, currentHref, onSelect }: TocPanelProps) {
  return (
    <nav className="reader-panel reader-panel-left" aria-label="Contents">
      <h2>Contents</h2>
      <TocList items={toc} currentHref={currentHref} onSelect={onSelect} />
    </nav>
  );
}

function TocList({
  items,
  currentHref,
  onSelect,
}: {
  items: TocItem[];
  currentHref: string | undefined;
  onSelect: (href: string) => void;
}) {
  return (
    <ol className="toc-list">
      {items.map((item, i) => (
        <li key={`${item.href}-${i}`}>
          <button
            aria-current={item.href === currentHref ? "location" : undefined}
            onClick={() => onSelect(item.href)}
          >
            {item.label.trim() || "Untitled"}
          </button>
          {item.subitems?.length ? (
            <TocList
              items={item.subitems}
              currentHref={currentHref}
              onSelect={onSelect}
            />
          ) : null}
        </li>
      ))}
    </ol>
  );
}
