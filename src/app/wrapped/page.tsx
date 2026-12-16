import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { currentPlayer } from "@/lib/auth";
import { allDays, allScores, listPlayers } from "@/lib/db";
import { SLOTS, currentDayNumber, dateFor, formatDate, slotEmoji, slotName } from "@/lib/krillion-format";
import { WRAPPED_NAME, WRAPPED_OPENS, WRAPPED_YEAR, computeWrapped, wrappedOpen } from "@/lib/wrapped";
import { BUDDY_MIN_OVERALL, MIN_SHARED_DIVES } from "@/lib/pack";
import { consistencyStyle } from "@/lib/stats";
import { tierColor } from "@/components/charts/colors";
import RollStory, { type Slide } from "./RollStory";
import Count from "./Count";
import "./wrapped.css";

export default function WrappedPage({ searchParams }: PageProps<"/wrapped">) {
  return (
    <Suspense fallback={<div className="wr-stage wr-loading">Rolling up your year…</div>}>
      <Wrapped searchParams={searchParams} />
    </Suspense>
  );
}

const MARIANA_M = 10_994;
const TITLE = `${WRAPPED_NAME} ${WRAPPED_YEAR}`;
const GLOW = {
  schooler: "var(--tier-schooler)",
  deepcut: "var(--tier-deepcut)",
  rare: "var(--tier-rare)",
  krillion: "var(--tier-krillion)",
  plankton: "var(--tier-plankton)",
  tooclever: "var(--tier-tooclever)",
};
const WEEKDAY_NAMES = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"];
const sentence = (t: string) => t[0].toUpperCase() + t.slice(1);
const signed = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(Math.round(v))}`;
const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 >= 11 && n % 100 <= 13 ? 0 : n % 10 < 4 ? n % 10 : 0]}`;
const day = (d: number, long = false) => formatDate(dateFor(d), long ? { weekday: "long", day: "numeric", month: "long" } : { day: "numeric", month: "short" });

async function Wrapped({ searchParams }: { searchParams: PageProps<"/wrapped">["searchParams"] }) {
  await connection();
  if (!wrappedOpen()) {
    return (
      <RollStory
        title={TITLE}
        slides={[
          {
            id: "soon",
            glow: GLOW.schooler,
            content: (
              <>
                <div className="wr-kicker">{TITLE}</div>
                <div className="wr-huge">🍤</div>
                <p className="wr-lead">Your year in Krillion rolls out on {formatDate(WRAPPED_OPENS, { weekday: "long", day: "numeric", month: "long" })}.</p>
              </>
            ),
          },
        ]}
      />
    );
  }

  const [players, everyScore, days, me, params] = await Promise.all([listPlayers(), allScores(), allDays(), currentPlayer(), searchParams]);
  const today = currentDayNumber();
  // Same no-peeking rule as the rest of the site: today's scores only count once you've added yours.
  const dived = everyScore.some((s) => s.dayNumber === today && s.playerId === me?.id);
  const scores = dived ? everyScore : everyScore.filter((s) => s.dayNumber !== today);
  const asked = Number(Array.isArray(params.p) ? params.p[0] : params.p);
  const whoId = Number.isInteger(asked) && asked > 0 ? asked : me?.id;
  const divers = players.filter((p) => scores.some((s) => s.playerId === p.id));

  const picker = (
    <nav className="wr-picker" aria-label={`Whose ${WRAPPED_NAME}`}>
      <span className="muted">{whoId ? "See someone else's:" : "Whose year?"}</span>
      {divers.map((p) => (
        <Link key={p.id} href={`/wrapped?p=${p.id}`} aria-current={p.id === whoId ? "page" : undefined}>
          {p.name}
        </Link>
      ))}
    </nav>
  );

  const w = whoId ? computeWrapped(whoId, players, scores, days, today) : null;
  if (!w) {
    return (
      <RollStory
        title={TITLE}
        slides={[
          {
            id: "pick",
            glow: GLOW.schooler,
            content: (
              <>
                <div className="wr-kicker">{TITLE}</div>
                <div className="wr-big">Pick a diver</div>
                <p className="wr-lead">{whoId ? "No dives this year yet." : "Sign in on the Today page to land straight on yours."}</p>
                {picker}
              </>
            ),
          },
        ]}
      />
    );
  }

  const { me: s } = w;
  const mine = whoId === me?.id;
  const you = mine ? "You" : s.name;
  const your = mine ? "Your" : `${s.name}'s`;
  const depthM = w.totalPoints * 10;
  const tiers = SLOTS.filter((t) => s.slotCounts[t] > 0);
  const answers = s.games * 7;
  const style = s.consistency ? consistencyStyle(s.consistency.sd) : null;
  const slides: Slide[] = [];

  slides.push({
    id: "hero",
    glow: GLOW.schooler,
    content: (
      <>
        <div className="wr-kicker">{TITLE}</div>
        <div className="wr-big">{mine ? "Your year in the deep" : `${s.name}'s year in the deep`}</div>
        <div className="wr-huge">
          <Count value={s.games} />
        </div>
        <p className="wr-lead">
          Daily Dives since {day(w.first, true)}. {mine ? "Let's see what you found down there." : ""}
        </p>
      </>
    ),
  });

  slides.push({
    id: "depth",
    glow: GLOW.deepcut,
    content: (
      <>
        <div className="wr-kicker">All together</div>
        <div className="wr-huge">
          <Count value={Math.round(depthM / 100) / 10} decimals={1} /> km
        </div>
        <p className="wr-lead">
          {you} dove {w.totalPoints.toLocaleString("en-GB")} points deep ({depthM.toLocaleString("en-GB")} m, at Krillion&apos;s 10 m a point).
          That&apos;s the Mariana Trench {(depthM / MARIANA_M).toLocaleString("en-GB", { maximumFractionDigits: 1 })} times over.
        </p>
        <div className="wr-stats">
          <div>
            <b>{answers}</b> answers
          </div>
          <div>
            <b>{Math.round(s.avg)}</b> a dive on average
          </div>
          <div>
            <b>{ordinal(w.rank)}</b> of {w.players} by average
          </div>
        </div>
      </>
    ),
  });

  slides.push({
    id: "best",
    glow: GLOW.rare,
    content: (
      <>
        <div className="wr-kicker">{your} best dives</div>
        <ol className="wr-list">
          {w.bestDives.map((b, i) => (
            <li key={b.day}>
              <span className="wr-rank">{i + 1}</span>
              <span className="wr-score">
                <Count value={b.score} delay={300 + i * 180} />
              </span>
              <span className="wr-meta">
                <Link href={`/day/${b.day}`}>
                  #{b.day} · {day(b.day)}
                </Link>
                {b.diff != null && <span> · {signed(b.diff)} vs Krillion</span>}
                {b.won && <span> · 👑 top of the group</span>}
              </span>
            </li>
          ))}
        </ol>
      </>
    ),
  });

  if (s.wins > 0) {
    slides.push({
      id: "wins",
      glow: GLOW.krillion,
      content: (
        <>
          <div className="wr-kicker">Daily wins</div>
          <div className="wr-huge">
            <span className="wr-emoji">👑</span> <Count value={s.wins} />
          </div>
          <p className="wr-lead">
            {you} topped the Krillit leaderboard on {s.wins === 1 ? "one day" : `${s.wins} days`}, {Math.round((s.wins / s.games) * 100)}% of{" "}
            {mine ? "your" : "their"} dives.
          </p>
        </>
      ),
    });
  }

  if (w.krillions.length > 0) {
    slides.push({
      id: "krillion",
      glow: GLOW.krillion,
      content: (
        <>
          <div className="wr-kicker">One in a Krillion</div>
          <div className="wr-huge">
            <span className="wr-emoji">🌟</span> × <Count value={w.krillions.length} />
          </div>
          <p className="wr-lead">
            {w.krillions.length === 1 ? "Once" : `${w.krillions.length} times`} {mine ? "you" : s.name} gave an answer almost nobody else did.
          </p>
          {w.krillions.some((k) => k.prompt) && (
            <ul className="wr-prompts">
              {w.krillions
                .filter((k) => k.prompt)
                .slice(-5)
                .map((k, i) => (
                  <li key={i}>
                    &ldquo;{k.prompt}&rdquo; <span className="muted">#{k.day}</span>
                  </li>
                ))}
            </ul>
          )}
        </>
      ),
    });
  }

  slides.push({
    id: "tiers",
    glow: GLOW.plankton,
    content: (
      <>
        <div className="wr-kicker">{your} answers</div>
        {w.favouriteTier && (
          <div className="wr-big">
            Signature: {slotEmoji(w.favouriteTier.slot)} {slotName(w.favouriteTier.slot)}
          </div>
        )}
        <div className="wr-bar" role="img" aria-label="Answers by tier">
          {tiers.map((t) => (
            <span key={t} style={{ flexGrow: s.slotCounts[t], background: tierColor(t) }} title={`${slotName(t)}: ${s.slotCounts[t]}`} />
          ))}
        </div>
        <ul className="wr-tier-list">
          {tiers.map((t) => (
            <li key={t}>
              <span className="swatch-box" style={{ background: tierColor(t) }} /> {slotEmoji(t)} {slotName(t)} <b>{s.slotCounts[t]}</b>
              <span className="muted"> {Math.round((s.slotCounts[t] / answers) * 100)}%</span>
            </li>
          ))}
        </ul>
      </>
    ),
  });

  slides.push({
    id: "streak",
    glow: GLOW.tooclever,
    content: (
      <>
        <div className="wr-kicker">Longest streak</div>
        <div className="wr-huge">
          <span className="wr-emoji">🔥</span> <Count value={w.longestStreak.length} />
        </div>
        <p className="wr-lead">
          {w.longestStreak.length === 1
            ? "Days in a row is next year's challenge."
            : `${w.longestStreak.length} days in a row, from ${day(w.longestStreak.from)} to ${day(w.longestStreak.to)}.`}
          {s.bestWeekday != null && ` Best day of the week: ${WEEKDAY_NAMES[s.bestWeekday]}, averaging ${Math.round(s.weekday[s.bestWeekday].avg!)}.`}
        </p>
      </>
    ),
  });

  if (s.consistency && style && w.steadyRank) {
    slides.push({
      id: "style",
      glow: GLOW.schooler,
      content: (
        <>
          <div className="wr-kicker">{your} diving style</div>
          <div className="wr-huge">
            <span className="wr-emoji">{style.emoji}</span> {style.name}
          </div>
          <p className="wr-lead">
            {sentence(style.blurb.replace(/^you /, mine ? "you " : "they "))}. {mine ? "Your" : "Their"} typical swing against Krillion&apos;s daily
            average is ±{Math.round(s.consistency.sd)},{" "}
            {w.steadyRank === 1
              ? "the steadiest in Krillit."
              : w.steadyRank === w.steadyOf
                ? "the wildest in Krillit."
                : `${ordinal(w.steadyRank)} steadiest of ${w.steadyOf}.`}
          </p>
        </>
      ),
    });
  }

  if (s.trend) {
    slides.push({
      id: "trend",
      glow: GLOW.deepcut,
      content: (
        <>
          <div className="wr-kicker">{s.trend.change >= 0 ? "Getting better" : "Then and now"}</div>
          <div className="wr-huge">
            <span className="wr-emoji">{s.trend.change >= 0 ? "📈" : "📉"}</span> {signed(s.trend.change)}
          </div>
          <p className="wr-lead">
            Against Krillion&apos;s worldwide average, {mine ? "your" : "their"} first {s.trend.dives} dives came out at {signed(s.trend.early)} and the
            latest {s.trend.dives} at {signed(s.trend.recent)}.
          </p>
        </>
      ),
    });
  }

  slides.push({
    id: "buddy",
    glow: GLOW.rare,
    content: w.buddy ? (
      <>
        <div className="wr-kicker">{your} krill buddy</div>
        <div className="wr-big">{mine ? "You're" : `${s.name} is`} two in a Krillion with</div>
        <div className="wr-huge">
          <span className="wr-emoji">🦐</span> {w.buddy.name}
        </div>
        <p className="wr-lead">Out of everyone in Krillit, {mine ? "you dive" : `${s.name} dives`} most like {w.buddy.name}.</p>
        <details className="wr-how">
          <summary>How we matched {mine ? "you" : "them"}</summary>
          <div className="wr-stats">
            <div>
              <b>{w.buddy.pair.overall}</b> out of 100 alike
            </div>
            <div>
              <b>{Math.round(w.buddy.pair.gap)}</b> points apart on a typical day
            </div>
            {w.buddy.pair.together != null && (
              <div>
                <b>{Math.round(w.buddy.pair.together * 100)}%</b> in sync on good and bad days
              </div>
            )}
            <div>
              <b>{Math.round(w.buddy.pair.sameTier * 100)}%</b> of prompts in the same tier
            </div>
          </div>
          <p>
            From the {w.buddy.pair.shared} days {mine ? "you" : "they"} both dived. A krill buddy needs {BUDDY_MIN_OVERALL} out of 100 or more.
          </p>
        </details>
      </>
    ) : (
      <>
        <div className="wr-kicker">{your} krill buddy</div>
        <div className="wr-huge">
          <span className="wr-emoji">🌟</span> {mine ? "You're" : `${s.name} is`} one in a Krillion
        </div>
        <p className="wr-lead">Nobody in Krillit dives quite like {mine ? "you" : "them"}.</p>
        <details className="wr-how">
          <summary>How we know</summary>
          <p>
            {w.closest
              ? `The closest is ${w.closest.name}, at ${w.closest.pair.overall} out of 100 alike over ${w.closest.pair.shared} days ${mine ? "you" : "they"} both dived. A krill buddy needs ${BUDDY_MIN_OVERALL}.`
              : `Not enough dives in common with anyone yet: a krill buddy needs ${MIN_SHARED_DIVES} days ${mine ? "you" : "they"} both dived.`}
          </p>
        </details>
      </>
    ),
  });

  slides.push({
    id: "outro",
    glow: GLOW.krillion,
    content: (
      <>
        <div className="wr-kicker">
          {s.name} · Krillit {WRAPPED_YEAR}
        </div>
        <div className="wr-grid">
          <div>
            <b>{s.games}</b>dives
          </div>
          <div>
            <b>{s.best}</b>best score
          </div>
          <div>
            <b>{s.avgPercentile == null ? "–" : `${Math.round(s.avgPercentile)}%`}</b>of the world beaten
          </div>
          <div>
            <b>{s.wins}</b>daily wins
          </div>
          <div>
            <b>{s.slotCounts.krillion}</b>🌟 answers
          </div>
          <div>
            <b>{w.longestStreak.length}</b>day streak
          </div>
        </div>
        <p className="wr-lead">
          <Link href="/stats">All the stats →</Link>
        </p>
        {picker}
      </>
    ),
  });

  return <RollStory key={whoId} title={TITLE} slides={slides} />;
}
