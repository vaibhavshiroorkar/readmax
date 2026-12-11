// Line icons for the sidebar and toolbar. Each one sits next to a text label,
// so they are decoration for scanning, never the only cue (aria-hidden).
const PATHS = {
  books: "M4 4.5h4v15H4zM10 4.5h4v15h-4zM16.2 5.6l3.3-.9 3.1 14.3-3.3.8z",
  reading:
    "M3 5.5c3-1 6-1 9 1 3-2 6-2 9-1v13c-3-1-6-1-9 1-3-2-6-2-9-1zM12 6.5v13",
  series: "M5 8h14v11H5zM7 5h10M9 2.5h6",
  shelf:
    "M3 19.5h18M5 19.5V9h3v10.5M9.5 19.5V6h3v13.5M14 19.5l2.5-11 3 .7-2.4 10.3",
  tag: "M3.5 12.2V4.5h7.7l9.3 9.3-7.7 7.7zM8 8.5h.01",
  missing: "M12 3.5 21 19.5H3zM12 10v4.5M12 17h.01",
  duplicates: "M8.5 8.5h11v11h-11zM5.5 15.5h-1v-11h11v1",
  folder: "M3 6.5h6l2 2h10v10.5H3z",
  gauge: "M4.5 17a8 8 0 1 1 15 0M12 13l4-4",
  plus: "M12 5v14M5 12h14",
  search: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 20 20",
  file: "M6 3h8l4 4v14H6zM14 3v4h4",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
