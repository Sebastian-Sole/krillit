import { getDay, saveDay, type Prompt } from "./db.ts";
import { DIST_BUCKETS, currentDayNumber, dateFor } from "./krillion-format.ts";

// Krillion has no official API. These are the public endpoints its own web client calls.
// They only ever describe *today*, so we snapshot them into our `days` table as we go.
// The accepted answers (and so the 🌟 gems) come from a Next.js server action on Krillion's site;
// see fetchAnswers below.
const BASE = "https://krillion.io";
const REFRESH_MS = 10 * 60_000;
const HEADERS = { "User-Agent": "krillit (private friends leaderboard)" };

async function getJson<T>(url: string, init?: RequestInit): Promise<T | null> {
  const text = await getText(url, init);
  try {
    return text == null ? null : (JSON.parse(text) as T);
  } catch {
    return null;
  }
}

async function getText(url: string, init?: RequestInit, timeoutMs = 8000): Promise<string | null> {
  try {
    const res = await fetch(url, { ...init, headers: { ...HEADERS, ...init?.headers }, signal: AbortSignal.timeout(timeoutMs) });
    return res.ok ? await res.text() : null;
  } catch {
    return null;
  }
}

type Today = { date: string; dayNumber: number; prompts: { id: string; text: string }[] };
type Answer = { answer: string; tier: string };
type Complete = { sample: number; dist: number[] };

// Krillion's results screen loads each prompt's answer list with the server action
// `renderDailyAnswerRound(date, promptId, playerAnswer, "web")`. (Until 2026-12-01 this was
// GET /api/reveal.) A server action's id changes whenever Krillion deploys, so we look it up by
// name in their client code and keep it until a call fails.
const ANSWERS_ACTION = "renderDailyAnswerRound";
let answersActionId: string | null = null;

async function findAnswersActionId(): Promise<string | null> {
  const html = await getText(`${BASE}/`);
  const chunks = [...new Set(html?.match(/\/_next\/static\/chunks\/[\w.-]+\.js/g) ?? [])];
  // e.g. createServerReference)("7853b1…",r.callServer,void 0,r.findSourceMapURL,"renderDailyAnswerRound")
  const ref = new RegExp(`"([0-9a-f]{40,})",[^()"]*"${ANSWERS_ACTION}"`);
  const found = await Promise.all(chunks.map(async (c) => (await getText(`${BASE}${c}`))?.match(ref)?.[1] ?? null));
  return found.find(Boolean) ?? null;
}

/** All accepted answers for one prompt, with their tiers. Null if Krillion didn't give them to us. */
async function fetchAnswers(actionId: string, date: string, promptId: string): Promise<Answer[] | null> {
  const body = await getText(
    `${BASE}/`,
    {
      method: "POST",
      headers: { "Next-Action": actionId, Accept: "text/x-component", "Content-Type": "text/plain;charset=UTF-8" },
      body: JSON.stringify([date, promptId, null, "web"]),
    },
    20_000,
  );
  // The reply is React's streaming format: one `id:json` row per line. The answer list is the
  // `answers` prop of the component it renders.
  for (const line of body?.split("\n") ?? []) {
    const row = parseRow(line);
    const answers = Array.isArray(row) && (row[3] as { answers?: unknown } | undefined)?.answers;
    if (Array.isArray(answers) && answers.length > 0 && answers.every((a) => typeof a?.answer === "string" && typeof a?.tier === "string")) return answers;
  }
  return null;
}

function parseRow(line: string): unknown {
  try {
    return JSON.parse(line.slice(line.indexOf(":") + 1));
  } catch {
    return null;
  }
}

/** Accepted answers for every prompt, keyed by prompt id, or null if any prompt failed. */
async function fetchAllAnswers(today: Today): Promise<Map<string, Answer[]> | null> {
  for (const fresh of [false, true]) {
    if (fresh || !answersActionId) answersActionId = await findAnswersActionId();
    const id = answersActionId;
    if (!id) return null;
    const lists = await Promise.all(today.prompts.map((p) => fetchAnswers(id, today.date, p.id)));
    if (lists.every(Boolean)) return new Map(today.prompts.map((p, i) => [p.id, lists[i]!]));
    // A stale id (Krillion redeployed) fails every call; look it up again once.
  }
  return null;
}

let inFlight: Promise<void> | null = null;
let lastAttempt = 0;

/** Refreshes today's prompts, gem answers and worldwide score distribution, at most every 10 minutes. */
export async function syncToday(force = false): Promise<void> {
  const existing = force ? null : await getDay(currentDayNumber());
  const fresh = existing?.prompts && existing.dist && Date.now() - existing.fetchedAt < REFRESH_MS;
  // If krillion.io is down, don't make every page view wait on a timeout.
  if (!force && (fresh || Date.now() - lastAttempt < 60_000)) return;
  lastAttempt = Date.now();
  inFlight ??= doSync().finally(() => (inFlight = null));
  return inFlight;
}

async function doSync() {
  const today = await getJson<Today>(`${BASE}/api/today`);
  if (!today) return;

  // The answer key doesn't change during the day, so fetch it (about 1 MB per prompt) only until we have it.
  const stored = await getDay(today.dayNumber);
  const haveAnswers = stored?.prompts?.some((p) => p.answerCount > 0);

  const [answers, complete] = await Promise.all([
    haveAnswers ? null : fetchAllAnswers(today),
    // The same call Krillion's results screen makes. record:false means it isn't counted as a play.
    getJson<Complete>(`${BASE}/api/today/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: today.date, playerId: "krillit-readonly", score: 0, record: false }),
    }),
  ]);

  const prompts: Prompt[] = today.prompts.map((p) => {
    const list = answers?.get(p.id) ?? [];
    return { text: p.text, gems: list.filter((a) => a.tier === "krillion").map((a) => a.answer).slice(0, 5), answerCount: list.length };
  });
  const dist = Array.isArray(complete?.dist) && complete.dist.length === DIST_BUCKETS ? complete.dist : undefined;

  // Without fresh answers we'd lose the gem answers we already stored, so keep the old prompts.
  const keepOld = !answers && stored?.prompts;
  await saveDay({
    dayNumber: today.dayNumber,
    date: today.date ?? dateFor(today.dayNumber),
    prompts: keepOld ? undefined : prompts,
    dist,
    sample: dist ? complete?.sample : undefined,
  });
}
