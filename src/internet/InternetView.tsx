// The Internet page: Websites and Catalogs, with a switch between them. An
// open site or feed takes the whole page, so only the lists show the switch.
import { useEffect, useState } from "react";
import { CatalogsView } from "../catalog/CatalogsView";
import type { Folder } from "../library/library";
import { type InternetPart, loadPart, savePart } from "./part";
import { SitesView } from "./SitesView";
import "../catalog/catalog.css";
import "./internet.css";

const PARTS: { part: InternetPart; label: string }[] = [
  { part: "sites", label: "Websites" },
  { part: "catalogs", label: "Catalogs" },
];

export function InternetView({
  folders,
  covered,
  part: asked,
}: {
  folders: Folder[];
  /** The side menu is open over the page. */
  covered: boolean;
  /** The part to open; without it, the one open last. */
  part?: InternetPart;
}) {
  const [part, setPart] = useState(() => asked ?? loadPart());
  useEffect(() => savePart(localStorage, part), [part]);

  const nav = (
    <div className="seg internet-parts" role="group" aria-label="Show">
      {PARTS.map((p) => (
        <button
          key={p.part}
          aria-pressed={part === p.part}
          onClick={() => setPart(p.part)}
        >
          {p.label}
        </button>
      ))}
    </div>
  );
  return part === "sites" ? (
    <SitesView nav={nav} folders={folders} covered={covered} />
  ) : (
    <CatalogsView nav={nav} folders={folders} />
  );
}
