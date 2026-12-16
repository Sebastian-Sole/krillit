import { test } from "node:test";
import assert from "node:assert/strict";
import { sortRows } from "./sort.ts";

type R = { name: string; score: number | null; pinned?: boolean };
const rows: R[] = [
  { name: "Øystein", score: 300 },
  { name: "carl", score: null },
  { name: "Ajanan", score: 410 },
  { name: "Everyone", score: 500, pinned: true },
  { name: "Monica", score: 300 },
  { name: "Vegard", score: 410 },
];
const value = (r: R, col: number) => (col === 0 ? r.name : r.score);
const pinned = (r: R) => !!r.pinned;
const names = (rs: R[]) => rs.map((r) => r.name);

test("no sort keeps the original order", () => {
  assert.equal(sortRows(rows, value, null, pinned), rows);
});

test("numbers sort either way, with empty values and pinned rows last", () => {
  assert.deepEqual(names(sortRows(rows, value, { col: 1, dir: "desc" }, pinned)), ["Ajanan", "Vegard", "Øystein", "Monica", "carl", "Everyone"]);
  assert.deepEqual(names(sortRows(rows, value, { col: 1, dir: "asc" }, pinned)), ["Øystein", "Monica", "Ajanan", "Vegard", "carl", "Everyone"]);
});

test("names sort A to Å the Norwegian way (Ø after Z), ignoring case", () => {
  assert.deepEqual(names(sortRows(rows, value, { col: 0, dir: "asc" }, pinned)), ["Ajanan", "carl", "Monica", "Vegard", "Øystein", "Everyone"]);
});
