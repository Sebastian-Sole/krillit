import type { DayRow, Player, ScoreRow } from "./db.ts";
import { SLOTS, type Slot, dateFor, dayNumberFor, distAverage, percentileFor, weekdayIndex } from "./krillion-format.ts";

// Player colours follow join order and never change; only the first 8 players get a hue.
export const PLAYER_COLORS = 8;
export function playerSlot(players: Player[], playerId: number): number | null {
  const i = players.findIndex((p) => p.id === playerId);
  return i >= 0 && i < PLAYER_COLORS ? i + 1 : null;
}

export const PERIODS = ["week", "month", "all"] as const;
export type Period = (typeof PERIODS)[number];
export const PERIOD_LABELS: Record<Period, string> = { week: "This week", month: "This month", all: "All time" };

/** avg = mean score; diff = mean of (score − Krillion's average that day), over days we have that average for */
export type PeriodStats = { avg: number | null; diff: number | null; games: number };

/** First dive number of the current calendar week (Monday) and month. */
export function periodStarts(today: number): Record<Period, number> {
  const date = dateFor(today);
  return { week: today - weekdayIndex(date), month: dayNumberFor(`${date.slice(0, 7)}-01`), all: 1 };
}

export type PlayerStats = {
  id: number;
  name: string;
  games: number;
  avg: number;
  best: number;
  wins: number;
  avgPercentile: number | null;
  slotCounts: Record<Slot, number>;
  weekday: { avg: number | null; games: number }[];
  bestWeekday: number | null;
  streak: number;
  periods: Record<Period, PeriodStats>;
  /** Each dive's score minus Krillion's worldwide average that day, oldest first. Days without that average are left out. */
  rel: { day: number; diff: number }[];
  consistency: Consistency | null;
  form: Form | null;
  trend: Trend | null;
};

/** How much a player's score against Krillion's average swings from day to day. Needs MIN_CONSISTENCY_DIVES. */
export type Consistency = { sd: number; mean: number; dives: number };
/** Weighted average of recent scores against Krillion's average: today counts fully, and a day's weight halves every FORM_HALF_LIFE days. */
export type Form = { value: number; vsUsual: number; dives: number };
/** Average against Krillion over a player's first `dives` dives and over their latest `dives` dives. */
export type Trend = { early: number; recent: number; change: number; dives: number };

export const MIN_CONSISTENCY_DIVES = 5;
export const FORM_DAYS = 14;
export const FORM_HALF_LIFE = 4;
export const MIN_FORM_DIVES = 3;
export const TREND_DIVES = 14;
export const MIN_TREND_DIVES = 10;

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Sample standard deviation. */
export function stdDev(xs: number[]): number | null {
  const m = mean(xs);
  if (m == null || xs.length < 2) return null;
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
}

/**
 * A name for how steady a player is, from their typical swing (standard deviation against Krillion's
 * average). The cut-offs split the real group in December 2026 roughly into quarters (swings ran ±48 to ±87).
 */
export const CONSISTENCY_RATINGS = [
  { below: 55, name: "Iron Clad", emoji: "🛡️", blurb: "you score about the same whatever the day" },
  { below: 65, name: "Steady", emoji: "⚓", blurb: "the odd surprise, mostly dependable" },
  { below: 75, name: "Tidal", emoji: "🌊", blurb: "ebbs and flows from day to day" },
  { below: Infinity, name: "Wildcard", emoji: "🎲", blurb: "a big day or a flop, never a dull dive" },
] as const;
export const consistencyRating = (sd: number) => CONSISTENCY_RATINGS.find((r) => sd < r.below)!;

/** How much a dive `age` days ago counts towards form: 1 today, ½ after FORM_HALF_LIFE days, 0 from FORM_DAYS on. */
export const formWeight = (age: number) => (age < 0 || age >= FORM_DAYS ? 0 : 0.5 ** (age / FORM_HALF_LIFE));

export function consistencyOf(rel: { diff: number }[]): Consistency | null {
  if (rel.length < MIN_CONSISTENCY_DIVES) return null;
  const diffs = rel.map((r) => r.diff);
  return { sd: stdDev(diffs)!, mean: mean(diffs)!, dives: rel.length };
}

export function formOf(rel: { day: number; diff: number }[], today: number): Form | null {
  const recent = rel.filter((r) => formWeight(today - r.day) > 0);
  if (recent.length < MIN_FORM_DIVES) return null;
  let sum = 0;
  let weights = 0;
  for (const r of recent) {
    const w = formWeight(today - r.day);
    sum += w * r.diff;
    weights += w;
  }
  const value = sum / weights;
  return { value, vsUsual: value - mean(rel.map((r) => r.diff))!, dives: recent.length };
}

export function trendOf(rel: { diff: number }[]): Trend | null {
  if (rel.length < MIN_TREND_DIVES) return null;
  const n = Math.min(TREND_DIVES, Math.floor(rel.length / 2));
  const early = mean(rel.slice(0, n).map((r) => r.diff))!;
  const recent = mean(rel.slice(-n).map((r) => r.diff))!;
  return { early, recent, change: recent - early, dives: n };
}

export function computeStats(players: Player[], scores: ScoreRow[], days: DayRow[], today: number) {
  const dayInfo = new Map(days.map((d) => [d.dayNumber, d]));
  const worldAvg = new Map<number, number>();
  for (const d of days) {
    const a = d.dist && distAverage(d.dist);
    if (a != null) worldAvg.set(d.dayNumber, a);
  }

  const topByDay = new Map<number, number>();
  for (const s of scores) topByDay.set(s.dayNumber, Math.max(topByDay.get(s.dayNumber) ?? 0, s.score));

  const stats: PlayerStats[] = players
    .map((p): PlayerStats | null => {
      const mine = scores.filter((s) => s.playerId === p.id);
      if (!mine.length) return null;
      const pcts = mine.flatMap((s) => {
        const dist = dayInfo.get(s.dayNumber)?.dist;
        const pct = dist ? percentileFor(s.score, dist) : null;
        return pct == null ? [] : [pct];
      });
      const slotCounts = Object.fromEntries(SLOTS.map((k) => [k, 0])) as Record<Slot, number>;
      for (const s of mine) for (const slot of s.slots) slotCounts[slot]++;

      const byWd = Array.from({ length: 7 }, () => [] as number[]);
      for (const s of mine) byWd[weekdayIndex(dateFor(s.dayNumber))].push(s.score);
      const weekday = byWd.map((xs) => ({ avg: mean(xs), games: xs.length }));
      let bestWeekday: number | null = null;
      for (let i = 0; i < 7; i++) {
        const a = weekday[i].avg;
        if (a != null && (bestWeekday == null || a > weekday[bestWeekday].avg!)) bestWeekday = i;
      }

      const played = new Set(mine.map((s) => s.dayNumber));
      // A streak still counts if today's score isn't in yet.
      let d = played.has(today) ? today : today - 1;
      let streak = 0;
      while (played.has(d)) {
        streak++;
        d--;
      }

      const starts = periodStarts(today);
      const periods = Object.fromEntries(
        PERIODS.map((k) => {
          const inPeriod = mine.filter((s) => s.dayNumber >= starts[k]);
          const diffs = inPeriod.flatMap((s) => (worldAvg.has(s.dayNumber) ? [s.score - worldAvg.get(s.dayNumber)!] : []));
          return [k, { avg: mean(inPeriod.map((s) => s.score)), diff: mean(diffs), games: inPeriod.length }];
        }),
      ) as Record<Period, PeriodStats>;

      const rel = mine.flatMap((s) => (worldAvg.has(s.dayNumber) ? [{ day: s.dayNumber, diff: s.score - worldAvg.get(s.dayNumber)! }] : []));
      rel.sort((a, b) => a.day - b.day);

      return {
        periods,
        rel,
        consistency: consistencyOf(rel),
        form: formOf(rel, today),
        trend: trendOf(rel),
        id: p.id,
        name: p.name,
        games: mine.length,
        avg: mean(mine.map((s) => s.score))!,
        best: Math.max(...mine.map((s) => s.score)),
        wins: mine.filter((s) => s.score === topByDay.get(s.dayNumber)).length,
        avgPercentile: mean(pcts),
        slotCounts,
        weekday,
        bestWeekday,
        streak,
      };
    })
    .filter((s): s is PlayerStats => s !== null)
    .sort((a, b) => b.avg - a.avg);

  const groupWeekday = Array.from({ length: 7 }, (_, i) => {
    const xs = scores.filter((s) => weekdayIndex(dateFor(s.dayNumber)) === i).map((s) => s.score);
    return { avg: mean(xs), games: xs.length };
  });

  // Our average score each day, over everyone who played.
  const byDay = new Map<number, number[]>();
  for (const s of scores) byDay.set(s.dayNumber, [...(byDay.get(s.dayNumber) ?? []), s.score]);
  const groupDaily = [...byDay]
    .map(([day, xs]) => ({ day, avg: mean(xs)!, players: xs.length }))
    .sort((a, b) => a.day - b.day);

  return { stats, worldAvg, groupWeekday, groupDaily };
}
