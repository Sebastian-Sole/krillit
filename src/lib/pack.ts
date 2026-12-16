import type { ScoreRow } from "./db.ts";
import { mean } from "./stats.ts";

/**
 * "Swimming with the pack": how alike two players dive, from the days they both played.
 * - gap: average difference between their scores (lower = closer)
 * - together: whether they have good and bad days together. The correlation (−1…1) of their scores
 *   against Krillion's worldwide average, so an easy day that lifts everyone doesn't count.
 * - sameTier: share of prompts where both landed in the same tier. Krillion's share text only has
 *   the tier per prompt, not the answer itself, so this is as close as we can get to "same answers".
 * - overall (0–100): every pair is ranked on each of the three, and the ranks are averaged.
 *   100 means the closest pair on every measure.
 */
export type Pair = {
  a: number;
  b: number;
  shared: number;
  gap: number;
  together: number | null;
  sameTier: number;
  overall: number;
};

// Calibrated on the real group in December 2026 (13 players, ~5 weeks): pairs share 9–31 dives, and
// with these cut-offs about two in three players have a buddy.
export const MIN_SHARED_DIVES = 10;
/** A krill buddy has to be closer than most pairs: an overall score of at least this. */
export const BUDDY_MIN_OVERALL = 80;

export function computePack(scores: ScoreRow[], worldAvg: Map<number, number>): Pair[] {
  const byPlayer = new Map<number, Map<number, ScoreRow>>();
  for (const s of scores) {
    if (!byPlayer.has(s.playerId)) byPlayer.set(s.playerId, new Map());
    byPlayer.get(s.playerId)!.set(s.dayNumber, s);
  }
  const ids = [...byPlayer.keys()].sort((x, y) => x - y);

  const pairs: Omit<Pair, "overall">[] = [];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const A = byPlayer.get(ids[i])!;
      const B = byPlayer.get(ids[j])!;
      const both = [...A.keys()].filter((d) => B.has(d));
      if (both.length < MIN_SHARED_DIVES) continue;

      const gap = mean(both.map((d) => Math.abs(A.get(d)!.score - B.get(d)!.score)))!;
      let same = 0;
      for (const d of both) A.get(d)!.slots.forEach((slot, k) => (same += slot === B.get(d)!.slots[k] ? 1 : 0));
      const rated = both.filter((d) => worldAvg.has(d));
      const together =
        rated.length >= MIN_SHARED_DIVES
          ? correlation(
              rated.map((d) => A.get(d)!.score - worldAvg.get(d)!),
              rated.map((d) => B.get(d)!.score - worldAvg.get(d)!),
            )
          : null;
      pairs.push({ a: ids[i], b: ids[j], shared: both.length, gap, together, sameTier: same / (both.length * 7) });
    }
  }

  const gapRank = percentRanks(pairs.map((p) => -p.gap));
  const tierRank = percentRanks(pairs.map((p) => p.sameTier));
  const rated = pairs.flatMap((p, i) => (p.together == null ? [] : [i]));
  const togetherRank = new Map(percentRanks(rated.map((i) => pairs[i].together!)).map((r, k) => [rated[k], r]));

  return pairs.map((p, i) => {
    const ranks = [gapRank[i], tierRank[i], ...(togetherRank.has(i) ? [togetherRank.get(i)!] : [])];
    return { ...p, overall: Math.round(mean(ranks)! * 100) };
  });
}

/** The pair for two players, whichever order they're given in. */
export function findPair(pairs: Pair[], x: number, y: number): Pair | undefined {
  return pairs.find((p) => (p.a === x && p.b === y) || (p.a === y && p.b === x));
}

/** Everyone a player has enough dives in common with, closest first. */
export function packOf(pairs: Pair[], id: number): { pair: Pair; other: number }[] {
  return pairs
    .filter((p) => p.a === id || p.b === id)
    .sort((x, y) => y.overall - x.overall)
    .map((pair) => ({ pair, other: pair.a === id ? pair.b : pair.a }));
}

/** A player's krill buddy: their closest match, if that match is close enough to count. */
export function buddyOf(pairs: Pair[], id: number): { pair: Pair; other: number } | null {
  const best = packOf(pairs, id)[0];
  return best && best.pair.overall >= BUDDY_MIN_OVERALL ? best : null;
}

/** Pearson correlation; null when either side never varies. */
export function correlation(xs: number[], ys: number[]): number | null {
  const mx = mean(xs)!;
  const my = mean(ys)!;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < xs.length; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}

/** 0 for the lowest value, 1 for the highest; ties share the average of their ranks. */
function percentRanks(xs: number[]): number[] {
  if (xs.length < 2) return xs.map(() => 1);
  const order = xs.map((x, i) => ({ x, i })).sort((p, q) => p.x - q.x);
  const out = new Array<number>(xs.length);
  for (let k = 0; k < order.length; ) {
    let end = k;
    while (end + 1 < order.length && order[end + 1].x === order[k].x) end++;
    const r = (k + end) / 2 / (xs.length - 1);
    for (let m = k; m <= end; m++) out[order[m].i] = r;
    k = end + 1;
  }
  return out;
}
