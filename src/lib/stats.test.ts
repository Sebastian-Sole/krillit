import { test } from "node:test";
import assert from "node:assert/strict";
import type { ScoreRow } from "./db.ts";
import type { Slot } from "./krillion-format.ts";
import { consistencyOf, formOf, formWeight, stdDev, trendOf } from "./stats.ts";
import { buddyOf, computePack, correlation } from "./pack.ts";

const rel = (diffs: number[], firstDay = 1) => diffs.map((diff, i) => ({ day: firstDay + i, diff }));

test("consistency is the spread of scores against Krillion's average", () => {
  assert.equal(consistencyOf(rel([10, 20, 30, 40])), null); // too few dives
  const c = consistencyOf(rel([50, 50, 50, 50, 50]))!;
  assert.equal(c.sd, 0);
  assert.equal(c.mean, 50);
  assert.equal(Math.round(stdDev([2, 4, 4, 4, 5, 5, 7, 9])! * 1000) / 1000, 2.138);
});

test("form weighs today fully and halves every four days", () => {
  assert.equal(formWeight(0), 1);
  assert.equal(formWeight(4), 0.5);
  assert.equal(formWeight(8), 0.25);
  assert.equal(formWeight(14), 0);
  // Old dives fall out of the window entirely.
  assert.equal(formOf(rel([100, 100, 100], 1), 40), null);
  // A great run today outweighs a poor one a week ago.
  const f = formOf([{ day: 93, diff: -100 }, { day: 99, diff: 0 }, { day: 100, diff: 100 }], 100)!;
  assert.ok(f.value > 30 && f.value < 100, `form ${f.value}`);
  assert.equal(f.dives, 3);
  assert.equal(Math.round(f.vsUsual), Math.round(f.value - 0));
});

test("trend compares first and latest dives", () => {
  assert.equal(trendOf(rel([1, 2, 3])), null);
  const t = trendOf(rel([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50]))!;
  assert.equal(t.dives, 10);
  assert.equal(t.change, 50);
});

const row = (playerId: number, dayNumber: number, score: number, slots: Slot[]): ScoreRow => ({
  playerId,
  name: `p${playerId}`,
  dayNumber,
  score,
  slots,
  submittedAt: "",
});

test("the krill buddy is whoever dives most like you", () => {
  assert.equal(Math.round(correlation([1, 2, 3], [2, 4, 6])! * 100), 100);
  assert.equal(correlation([1, 1, 1], [1, 2, 3]), null);

  const world = new Map<number, number>();
  const scores: ScoreRow[] = [];
  const same: Slot[] = ["rare", "rare", "schooler", "schooler", "plankton", "deepcut", "miss"];
  const other: Slot[] = ["plankton", "plankton", "plankton", "miss", "miss", "rare", "tooclever"];
  for (let d = 1; d <= 8; d++) {
    world.set(d, 300);
    const swing = d % 2 ? 60 : -60;
    scores.push(row(1, d, 300 + swing, same)); // 1 and 2 rise and fall together, with the same tiers
    scores.push(row(2, d, 310 + swing, same));
    scores.push(row(3, d, 200 - swing, other)); // 3 is their opposite
  }
  const pairs = computePack(scores, world);
  assert.equal(pairs.length, 3);
  assert.equal(buddyOf(pairs, 1)!.other, 2);
  assert.equal(buddyOf(pairs, 2)!.other, 1);
  const best = pairs.find((p) => p.a === 1 && p.b === 2)!;
  assert.equal(best.overall, 100);
  assert.equal(best.gap, 10);
  assert.equal(best.sameTier, 1);
  assert.equal(Math.round(best.together! * 100), 100);
});

test("pairs need five shared dives", () => {
  const scores = [1, 2, 3, 4].flatMap((d) => [row(1, d, 300, []), row(2, d, 300, [])]);
  assert.equal(computePack(scores, new Map()).length, 0);
});
