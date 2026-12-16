import { test } from "node:test";
import assert from "node:assert/strict";
import type { ScoreRow } from "./db.ts";
import { dayNumberFor } from "./krillion-format.ts";
import { WRAPPED_OPENS, computeWrapped, wrappedOpen } from "./wrapped.ts";

test("the Krill Roll opens on the day in production, and any day on previews", () => {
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

test("the Krill Roll finds the longest streak, best dives and wins", () => {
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

test("the Krill Roll names a buddy only when one is close enough", () => {
  const d = dayNumberFor("2026-10-01");
  const scores: ScoreRow[] = [];
  for (let i = 0; i < 12; i++) {
    scores.push(row(1, d + i, 300 + (i % 3) * 40), row(2, d + i, 302 + (i % 3) * 40), { ...row(3, d + i, 150 + ((i * 7) % 5) * 60), slots: ["miss", "miss", "plankton", "plankton", "tooclever", "miss", "plankton"] });
  }
  const players = [1, 2, 3].map((id) => ({ id, name: `p${id}` }));
  const w1 = computeWrapped(1, players, scores, [], d + 20)!;
  assert.equal(w1.buddy?.name, "p2");
  assert.equal(w1.closest?.name, "p2");
  const w3 = computeWrapped(3, players, scores, [], d + 20)!;
  assert.equal(w3.buddy, null);
  assert.ok(w3.closest);
});
