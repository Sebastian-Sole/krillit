"use client";

import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { sortRows, type Dir, type Sort, type SortValue } from "@/lib/sort";

/**
 * Click-to-sort tables. A column header is a button: the first click sorts the way that column is
 * usually read (biggest first for numbers, A to Z for names), the next click flips it. Empty values
 * ("–") always sit at the bottom, and rows marked `pinned` (like "Everyone") stay last.
 */

export type { Dir, Sort, SortValue };

export function useSort<T>(rows: T[], value: (row: T, col: number) => SortValue, opts: { initial?: Sort; pinned?: (row: T) => boolean } = {}) {
  const [sort, setSort] = useState<Sort>(opts.initial ?? null);
  // value and pinned are read fresh each render; rows and sort are what change the order.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sorted = useMemo(() => sortRows(rows, value, sort, opts.pinned), [rows, sort]);
  const toggle = (col: number, first: Dir) =>
    setSort((s) => (s && s.col === col ? { col, dir: s.dir === "asc" ? "desc" : "asc" } : { col, dir: first }));
  return { sorted, sort, toggle };
}

/** A header cell that sorts its column. `first` is the direction of the first click. */
export function SortTh({
  col,
  sort,
  toggle,
  first = "desc",
  className,
  rowSpan,
  title,
  children,
}: {
  col: number;
  sort: Sort;
  toggle: (col: number, first: Dir) => void;
  first?: Dir;
  className?: string;
  rowSpan?: number;
  title?: string;
  children: ReactNode;
}) {
  const active = sort?.col === col;
  return (
    <th className={className} rowSpan={rowSpan} aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}>
      <button type="button" className={`sort-btn${active ? " active" : ""}`} onClick={() => toggle(col, first)} title={title ?? "Sort by this column"}>
        {children}
        <span className="sort-arrow" aria-hidden>
          {active ? (sort.dir === "asc" ? "↑" : "↓") : "↕"}
        </span>
      </button>
    </th>
  );
}

export type Col = {
  label: ReactNode;
  className?: string;
  /** Direction of the first click; numbers default to biggest first. */
  first?: Dir;
  /** Columns sharing a group get one header above them (and the others span both header rows). */
  group?: { label: ReactNode; className?: string };
  title?: string;
  /** false for a column with nothing sensible to sort by. */
  sortable?: false;
};
export type Cell = { v: ReactNode; sort?: SortValue; className?: string; style?: CSSProperties; title?: string };
export type Row = { key: string | number; cells: Cell[]; pinned?: boolean };

/** A plain table whose rows can be sorted by any column, for server-rendered pages. */
export function SortTable({ cols, rows, className, initial }: { cols: Col[]; rows: Row[]; className?: string; initial?: Sort }) {
  const { sorted, sort, toggle } = useSort(rows, (r, c) => r.cells[c]?.sort, { initial, pinned: (r) => !!r.pinned });
  const grouped = cols.some((c) => c.group);
  const th = (c: Col, i: number, rowSpan?: number) =>
    c.sortable === false ? (
      <th key={i} className={c.className} rowSpan={rowSpan}>
        {c.label}
      </th>
    ) : (
      <SortTh key={i} col={i} sort={sort} toggle={toggle} first={c.first} className={c.className} rowSpan={rowSpan} title={c.title}>
        {c.label}
      </SortTh>
    );

  let head: ReactNode;
  if (!grouped) {
    head = <tr>{cols.map((c, i) => th(c, i))}</tr>;
  } else {
    const top: ReactNode[] = [];
    const bottom: ReactNode[] = [];
    for (let i = 0; i < cols.length; i++) {
      const g = cols[i].group;
      if (!g) {
        top.push(th(cols[i], i, 2));
        continue;
      }
      let span = 0;
      while (i + span < cols.length && cols[i + span].group?.label === g.label) {
        bottom.push(th(cols[i + span], i + span));
        span++;
      }
      top.push(
        <th key={`g${i}`} colSpan={span} className={g.className}>
          {g.label}
        </th>,
      );
      i += span - 1;
    }
    head = (
      <>
        <tr>{top}</tr>
        <tr>{bottom}</tr>
      </>
    );
  }

  return (
    <table className={className}>
      <thead>{head}</thead>
      <tbody>
        {sorted.map((r) => (
          <tr key={r.key}>
            {r.cells.map((c, i) => (
              <td key={i} className={c.className} style={c.style} title={c.title}>
                {c.v}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
