import type { ReactNode } from "react";
import type { Summary } from "./stats";

interface SummaryTableProps {
  caption: ReactNode;
  heading: string;
  rows: readonly (readonly [string, Summary | null])[];
}

const fmt = (n: number) => n.toFixed(1);

export function SummaryTable({ caption, heading, rows }: SummaryTableProps) {
  return (
    <table className="bench-results">
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th>{heading}</th>
          <th>Count</th>
          <th>Median</th>
          <th>p95</th>
          <th>Max</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([label, s]) => (
          <tr key={label}>
            <td>{label}</td>
            <td>{s?.count ?? 0}</td>
            <td>{s ? fmt(s.median) : "-"}</td>
            <td>{s ? fmt(s.p95) : "-"}</td>
            <td>{s ? fmt(s.max) : "-"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
