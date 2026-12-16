import type { DayRow, Player, ScoreRow } from "./db.ts";
import { type Slot, TIER_IDS, dateFor, todayDate } from "./krillion-format.ts";
import { buddyOf, computePack, packOf, type Pair } from "./pack.ts";
import { type PlayerStats, computeStats } from "./stats.ts";

/** What the year recap is called on the site. A shrimp roll, and the year rolled up. */
export const WRAPPED_NAME = "Krill Roll";

/**
 * The Krill Roll: each player's year in Krillion. It opens to everyone on WRAPPED_OPENS (New York
 * time, like the rest of the site). Local dev and Vercel preview deployments show it any day, so it
 * can be checked before it goes live.
 */
export const WRAPPED_YEAR = 2026;
export const WRAPPED_OPENS = "2026-12-18";

export function wrappedOpen(now = new Date()): boolean {
  return process.env.VERCEL_ENV !== "production" || todayDate(now) >= WRAPPED_OPENS;
}

export type Wrapped = {
  me: PlayerStats;
  players: number;
  /** 1 = best average in the group */
  rank: number;
  first: number;
  totalPoints: number;
  bestDives: { day: number; score: number; diff: number | null; won: boolean }[];
  krillions: { day: number; prompt: string | null }[];
  favouriteTier: { slot: Slot; share: number } | null;
  longestStreak: { length: number; from: number; to: number };
  /** 1 = steadiest; null when there aren't enough dives */
  steadyRank: number | null;
  steadyOf: number;
  /** Only when the closest diver is alike enough to count (BUDDY_MIN_OVERALL); otherwise they swim alone. */
  buddy: { name: string; pair: Pair } | null;
  /** The diver most alike, buddy or not; null when nobody shares enough dives. */
  closest: { name: string; pair: Pair } | null;
};

export function computeWrapped(playerId: number, players: Player[], allScores: ScoreRow[], days: DayRow[], today: number): Wrapped | null {
  const inYear = (d: number) => dateFor(d).startsWith(`${WRAPPED_YEAR}-`);
  const scores = allScores.filter((s) => inYear(s.dayNumber));
  const { stats, worldAvg } = computeStats(players, scores, days, today);
  const me = stats.find((s) => s.id === playerId);
  if (!me) return null;

  const mine = scores.filter((s) => s.playerId === playerId).sort((a, b) => a.dayNumber - b.dayNumber);
  const top = new Map<number, number>();
  for (const s of scores) top.set(s.dayNumber, Math.max(top.get(s.dayNumber) ?? 0, s.score));

  const bestDives = [...mine]
    .sort((a, b) => b.score - a.score || a.dayNumber - b.dayNumber)
    .slice(0, 3)
    .map((s) => ({
      day: s.dayNumber,
      score: s.score,
      diff: worldAvg.has(s.dayNumber) ? s.score - worldAvg.get(s.dayNumber)! : null,
      won: s.score === top.get(s.dayNumber),
    }));

  const prompts = new Map(days.map((d) => [d.dayNumber, d.prompts]));
  const krillions = mine.flatMap((s) =>
    s.slots.flatMap((slot, i) => (slot === "krillion" ? [{ day: s.dayNumber, prompt: prompts.get(s.dayNumber)?.[i]?.text ?? null }] : [])),
  );

  const answered = TIER_IDS.reduce((a, t) => a + me.slotCounts[t], 0);
  const fav = [...TIER_IDS].sort((a, b) => me.slotCounts[b] - me.slotCounts[a])[0];
  const favouriteTier = answered ? { slot: fav as Slot, share: me.slotCounts[fav] / (me.games * 7) } : null;

  let longestStreak = { length: 0, from: 0, to: 0 };
  for (let i = 0, start = 0; i < mine.length; i++) {
    if (i > 0 && mine[i].dayNumber !== mine[i - 1].dayNumber + 1) start = i;
    const length = i - start + 1;
    if (length > longestStreak.length) longestStreak = { length, from: mine[start].dayNumber, to: mine[i].dayNumber };
  }

  const steady = stats.filter((s) => s.consistency).sort((a, b) => a.consistency!.sd - b.consistency!.sd);
  const steadyIdx = steady.findIndex((s) => s.id === playerId);
  const pairs = computePack(scores, worldAvg);
  const b = buddyOf(pairs, playerId);
  const c = packOf(pairs, playerId)[0];
  const named = (x: { pair: Pair; other: number }) => ({ name: stats.find((s) => s.id === x.other)?.name ?? "?", pair: x.pair });

  return {
    me,
    players: stats.length,
    rank: stats.findIndex((s) => s.id === playerId) + 1,
    first: mine[0].dayNumber,
    totalPoints: mine.reduce((a, s) => a + s.score, 0),
    bestDives,
    krillions,
    favouriteTier,
    longestStreak,
    steadyRank: steadyIdx >= 0 ? steadyIdx + 1 : null,
    steadyOf: steady.length,
    buddy: b ? named(b) : null,
    closest: c ? named(c) : null,
  };
}
