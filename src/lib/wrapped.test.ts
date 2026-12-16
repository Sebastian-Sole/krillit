import { test } from "node:test";
import assert from "node:assert/strict";
import type { ScoreRow } from "./db.ts";
import { dayNumberFor } from "./krillion-format.ts";
import { WRAPPED_OPENS, computeWrapped, wrappedOpen } from "./wrapped.ts";

test("Wrapped opens on the day in production, and any day on previews", () => {
  const before = new Date("2026-12-17T12:00:00Z");
  const opening = new Date("2026-12-18T05:30:00Z"); // 00:30 in New York
  const old = process.env.VERCEL_ENV;
  try {
    process.env.VERCEL_ENV = "production";
    assert.equal(wrappedOpen(before), false);
    assert.equal(wrappedOpen(opening), true);
    process.env.VERCEL_ENV = "preview";
    assert.equal(wrappedOpen(before), true);
  } finally {
    if (old === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = old;
  }
  assert.equal(WRAPPED_OPENS, "2026-12-18");
});

const row = (playerId: number, dayNumber: number, score: number): ScoreRow => ({
  playerId,
  name: `p${playerId}`,
  dayNumber,
  score,
  slots: ["krillion", "rare", "rare", "schooler", "miss", "plankton", "deepcut"],
  submittedAt: "",
});

test("Wrapped finds the longest streak, best dives and wins", () => {
  const d = dayNumberFor("2026-11-01");
  const played = [0, 1, 2, 5, 6, 7, 8, 12];
  const scores = [...played.map((o, i) => row(1, d + o, 200 + i * 10)), row(2, d + 8, 500), row(2, d, 100)];
  const w = computeWrapped(1, [{ id: 1, name: "A" }, { id: 2, name: "B" }], scores, [], d + 20)!;
  assert.deepEqual(w.longestStreak, { length: 4, from: d + 5, to: d + 8 });
  assert.deepEqual(w.bestDives.map((b) => b.score), [270, 260, 250]);
  assert.equal(w.bestDives[0].won, true);
  assert.equal(w.bestDives[1].won, false); // B scored 500 that day
  assert.equal(w.krillions.length, played.length);
  assert.equal(w.favouriteTier!.slot, "rare");
  assert.equal(w.totalPoints, played.reduce((a, _, i) => a + 200 + i * 10, 0));
  assert.equal(computeWrapped(3, [], scores, [], d + 20), null);
});
