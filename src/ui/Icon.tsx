// Line icons. In menus and toolbars each sits next to a text label; a bare
// icon button carries an aria-label instead.
const PATHS = {
  books: "M4 4.5h4v15H4zM10 4.5h4v15h-4zM16.2 5.6l3.3-.9 3.1 14.3-3.3.8z",
  shelf:
    "M3 19.5h18M5 19.5V9h3v10.5M9.5 19.5V6h3v13.5M14 19.5l2.5-11 3 .7-2.4 10.3",
  missing: "M12 3.5 21 19.5H3zM12 10v4.5M12 17h.01",
  duplicates: "M8.5 8.5h11v11h-11zM5.5 15.5h-1v-11h11v1",
  folder: "M3 6.5h6l2 2h10v10.5H3z",
  gauge: "M4.5 17a8 8 0 1 1 15 0M12 13l4-4",
  plus: "M12 5v14M5 12h14",
  chevron: "M9.5 6l6 6-6 6",
  refresh: "M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4v4h-4",
  screen:
    "M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM10.5 18h3",
  window: "M4 5h16v14H4zM4 9h16",
  person: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5a7.5 7.5 0 0 1 15 0",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5.5M12 7.5h.01",
  globe:
    "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3.5 9h17M3.5 15h17M12 3c-2.4 2.6-3.5 5.6-3.5 9s1.1 6.4 3.5 9c2.4-2.6 3.5-5.6 3.5-9S14.4 5.6 12 3z",
  compass: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15.5 8.5l-2 5-5 2 2-5z",
  external: "M14 4h6v6M20 4l-9 9M18 13.5V20H4V6h6.5",
  search: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 20 20",
  file: "M6 3h8l4 4v14H6zM14 3v4h4",
  menu: "M4 7h16M4 12h16M4 17h16",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  sort: "M4 6h12M4 11h9M4 16h5M17 12v7m-3-3 3 3 3-3",
  back: "M15 5l-7 7 7 7",
  up: "M12 19V5M5.5 11.5 12 5l6.5 6.5",
  close: "M6 6l12 12M18 6 6 18",
  check: "M5 12.5l4.5 4.5L19 7.5",
  toc: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  text: "M4 19 9 5l5 14M6 14h6M15 19l3-8 3 8M16 17h4",
  theme:
    "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M2.5 12h2M19.5 12h2M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4",
  layout: "M4 5h7v14H4zM13 5h7v14h-7z",
  fit: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5",
  settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
