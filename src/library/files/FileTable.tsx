// A folder's rows. Wide windows show columns with sortable headers; at
// phone width each row puts its details on a second line (files.css).
import { useHold } from "../ui/useHold";
import { Icon } from "../../ui/Icon";
import {
  formatDate,
  formatSize,
  progressText,
  rowLine,
  SORT_LABELS,
  typeOf,
  type FileItem,
  type Sort,
  type SortKey,
} from "./model";
import { nextSort } from "./FileSheets";

export interface Row {
  item: FileItem;
  progress: number | null;
  /** A search hit in a folder below: where it is. Such rows only open. */
  below?: string;
}

const COLUMNS: SortKey[] = ["type", "size", "modified", "read"];

export function FileTable({
  rows,
  sort,
  selected,
  onSort,
  onTap,
  onHold,
}: {
  rows: Row[];
  sort: Sort;
  selected: ReadonlySet<string>;
  onSort: (sort: Sort) => void;
  onTap: (row: Row) => void;
  onHold: (row: Row) => void;
}) {
  const hold = useHold();
  return (
    <div className="fm-table" role="table">
      <div className="fm-head" role="row">
        {(["name", ...COLUMNS] as SortKey[]).map((key) => (
          <button
            key={key}
            role="columnheader"
            className={`fm-col-${key}`}
            aria-sort={
              sort.key === key
                ? sort.desc
                  ? "descending"
                  : "ascending"
                : undefined
            }
            onClick={() => onSort(nextSort(sort, key))}
          >
            {SORT_LABELS[key]}
          </button>
        ))}
      </div>
      <ul className="fm-rows">
        {rows.map((row) => {
          const { item, progress } = row;
          const opens = item.isDir || item.hash !== null;
          return (
            <li
              key={item.id}
              className="fm-row"
              role="row"
              data-selected={selected.has(item.id) || undefined}
              data-dim={!opens || undefined}
              data-below={row.below ? true : undefined}
            >
              <button
                className="fm-open"
                onClick={() => onTap(row)}
                {...(row.below ? {} : hold(() => onHold(row)))}
              >
                <Icon name={item.isDir ? "folder" : "file"} />
                <span className="fm-name">
                  <span>{item.name}</span>
                  <small className="fm-line">
                    {row.below ?? rowLine(item, progress)}
                  </small>
                </span>
                <span className="fm-col fm-col-type">{typeOf(item)}</span>
                <span className="fm-col fm-col-size">
                  {item.isDir || row.below ? "" : formatSize(item.size)}
                </span>
                <span className="fm-col fm-col-modified">
                  {formatDate(item.mtime)}
                </span>
                <span className="fm-col fm-col-read">
                  {progressText(progress)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
