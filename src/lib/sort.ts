/** Sorting rules shared by every click-to-sort table (components/sortable.tsx). */

export type SortValue = number | string | null | undefined;
export type Dir = "asc" | "desc";
export type Sort = { col: number; dir: Dir } | null;

/**
 * Rows ordered by one column. Empty values always go last, whichever way you sort, and so do
 * pinned rows (like "Everyone"). Ties keep their original order. Without a sort, rows are untouched.
 */
export function sortRows<T>(rows: T[], value: (row: T, col: number) => SortValue, sort: Sort, pinned?: (row: T) => boolean): T[] {
  if (!sort) return rows;
  const keyed = rows.map((row, i) => ({ row, i, v: value(row, sort.col), pin: pinned?.(row) ?? false }));
  keyed.sort((a, b) => {
    if (a.pin !== b.pin) return a.pin ? 1 : -1;
    const an = a.v == null || a.v === "";
    const bn = b.v == null || b.v === "";
    if (an || bn) return an === bn ? a.i - b.i : an ? 1 : -1;
    const c =
      typeof a.v === "number" && typeof b.v === "number" ? a.v - b.v : String(a.v).localeCompare(String(b.v), "nb", { sensitivity: "base" });
    return (sort.dir === "asc" ? c : -c) || a.i - b.i;
  });
  return keyed.map((k) => k.row);
}
