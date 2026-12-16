import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { currentPlayer } from "@/lib/auth";
import { allDays, allScores, listPlayers } from "@/lib/db";
import { syncToday } from "@/lib/krillion-sync";
import { WEEKDAYS, currentDayNumber, slotEmoji } from "@/lib/krillion-format";
import { CONSISTENCY_STYLES, FORM_HALF_LIFE, MIN_CONSISTENCY_DIVES, TREND_DIVES, consistencyStyle, PERIODS, PERIOD_LABELS, computeStats, playerSlot } from "@/lib/stats";
import { seriesColor } from "@/components/charts/colors";
import ScoreLineChart from "@/components/charts/ScoreLineChart";
import WeekdayHeatmap from "@/components/charts/WeekdayHeatmap";
import DepthChart from "@/components/charts/DepthChart";
import FormGuide from "@/components/charts/FormGuide";
import ConsistencyChart from "@/components/charts/ConsistencyChart";
import TrendChart from "@/components/charts/TrendChart";
import PackList from "@/components/charts/PackList";
import { BUDDY_MIN_OVERALL, MIN_SHARED_DIVES, computePack } from "@/lib/pack";

export default function StatsPage() {
  return (
    <Suspense fallback={<p className="empty">Crunching…</p>}>
      <Stats />
    </Suspense>
  );
}

const signed = (v: number) =>
  `${v >= 0 ? "▲ +" : "▼ −"}${Math.abs(Math.round(v))}`;

async function Stats() {
  await connection();
  await syncToday();
  const [players, everyScore, days, me] = await Promise.all([listPlayers(), allScores(), allDays(), currentPlayer()]);
  const today = currentDayNumber();
  // Same rule as the Today page: today's scores count here only once you've added your own.
  const dived = everyScore.some((s) => s.dayNumber === today && s.playerId === me?.id);
  const scores = dived ? everyScore : everyScore.filter((s) => s.dayNumber !== today);
  const { stats, worldAvg, groupWeekday, groupDaily } = computeStats(
    players,
    scores,
    days,
    today,
  );

  if (!stats.length) {
    return (
      <>
        <h1>Stats</h1>
        <p className="empty">
          No scores yet. <Link href="/">Add the first one</Link>.
        </p>
      </>
    );
  }

  const leader = stats[0];
  const mostWins = [...stats].sort((a, b) => b.wins - a.wins)[0];
  const bestGroupDay = groupWeekday.reduce(
    (best, w, i) =>
      w.avg != null && (best < 0 || w.avg > groupWeekday[best].avg!) ? i : best,
    -1,
  );
  const totalKrillions = stats.reduce((a, s) => a + s.slotCounts.krillion, 0);
  const best = (pick: (s: (typeof stats)[number]) => number | null) =>
    stats.reduce<number | null>((m, s) => {
      const v = pick(s);
      return v != null && (m == null || v > m) ? v : m;
    }, null);
  const bestAvg = Object.fromEntries(
    PERIODS.map((k) => [k, best((s) => s.periods[k].avg)]),
  );
  const bestDiff = Object.fromEntries(
    PERIODS.map((k) => [k, best((s) => s.periods[k].diff)]),
  );
  const slotOf = (id: number) => playerSlot(players, id);
  const inForm = stats.filter((s) => s.form).sort((a, b) => b.form!.value - a.form!.value);
  const steady = stats.filter((s) => s.consistency).sort((a, b) => a.consistency!.sd - b.consistency!.sd);
  const trending = stats.filter((s) => s.trend).sort((a, b) => b.trend!.change - a.trend!.change);
  const pairs = computePack(scores, worldAvg);
  const nameOf = (id: number) => stats.find((s) => s.id === id)?.name ?? "?";
  const closest = [...pairs].sort((a, b) => b.overall - a.overall).slice(0, 3);

  return (
    <>
      <h1>Stats</h1>
      <p className="sub">
        {scores.length} scores from {stats.length} players over{" "}
        {new Set(scores.map((s) => s.dayNumber)).size} dives
      </p>

      <div className="tiles">
        <div className="tile">
          <div className="label">Best average</div>
          <div className="value">{leader.name}</div>
          <div className="note">
            {Math.round(leader.avg)} per dive over {leader.games}
          </div>
        </div>
        <div className="tile">
          <div className="label">Most daily wins</div>
          <div className="value">{mostWins.name}</div>
          <div className="note">{mostWins.wins} wins</div>
        </div>
        <div className="tile">
          <div className="label">Our best day</div>
          <div className="value">
            {bestGroupDay >= 0 ? WEEKDAYS[bestGroupDay] : "–"}
          </div>
          <div className="note">
            {bestGroupDay >= 0
              ? `averaging ${Math.round(groupWeekday[bestGroupDay].avg!)}`
              : ""}
          </div>
        </div>
        <div className="tile">
          <div className="label">One in a Krillion answers</div>
          <div className="value">{totalKrillions} 🌟</div>
          <div className="note">found by all of us</div>
        </div>
        {inForm[0] && (
          <div className="tile">
            <div className="label">Best form</div>
            <div className="value">{inForm[0].name}</div>
            <div className="note">{signed(inForm[0].form!.value)} vs Krillion lately</div>
          </div>
        )}
        {steady[0] && (
          <div className="tile">
            <div className="label">Steadiest</div>
            <div className="value">{steady[0].name}</div>
            <div className="note">
              {consistencyStyle(steady[0].consistency!.sd).emoji} {consistencyStyle(steady[0].consistency!.sd).name}, typical swing ±
              {Math.round(steady[0].consistency!.sd)}
            </div>
          </div>
        )}
      </div>

      <section className="card">
        <h2>Averages</h2>
        <p className="sub">
          Avg diff is how far above (▲) or below (▼) Krillion&apos;s worldwide
          average you scored each day, averaged. Weeks start on Monday. Bold
          marks the best in each column.
        </p>
        <div className="scroll-x">
          <table className="periods">
            <thead>
              <tr>
                <th rowSpan={2}>Player</th>
                <th colSpan={3} className="group">
                  Avg score
                </th>
                <th colSpan={3} className="group">
                  Avg diff vs Krillion
                </th>
              </tr>
              <tr>
                {[...PERIODS, ...PERIODS].map((k, i) => (
                  <th key={i} className={`num${i === 3 ? " split" : ""}`}>
                    {PERIOD_LABELS[k]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {stats.map((s) => (
                <tr key={s.id}>
                  <td>
                    <span className="who">
                      <span
                        className="dot"
                        style={{
                          background: seriesColor(playerSlot(players, s.id)),
                        }}
                      />
                      {s.name}
                    </span>
                  </td>
                  {PERIODS.map((k) => {
                    const v = s.periods[k].avg;
                    return (
                      <td
                        key={k}
                        className="num"
                        title={`${s.periods[k].games} dives`}
                        style={{
                          fontWeight: v != null && v === bestAvg[k] ? 700 : 400,
                        }}
                      >
                        {v == null ? "–" : Math.round(v)}
                      </td>
                    );
                  })}
                  {PERIODS.map((k, i) => {
                    const v = s.periods[k].diff;
                    return (
                      <td
                        key={k}
                        className={`num${i === 0 ? " split" : ""} ${v == null ? "" : v >= 0 ? "delta-up" : "delta-down"}`}
                        title={`${s.periods[k].games} dives`}
                        style={{
                          fontWeight:
                            v != null && v === bestDiff[k] ? 700 : 400,
                        }}
                      >
                        {v == null ? "–" : signed(v)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2>Records</h2>
        <p className="sub">
          Beats is the average share of Krillion players you outscored. Ranked
          by all-time average.
        </p>
        <div className="scroll-x">
          <table>
            <thead>
              <tr>
                <th className="rank">#</th>
                <th>Player</th>
                <th className="num">Dives</th>
                <th className="num">Best</th>
                <th className="num">Wins</th>
                <th className="num">Beats</th>
                <th className="num">{slotEmoji("krillion")}</th>
                <th className="num">Streak</th>
                <th>Best day</th>
              </tr>
            </thead>
            <tbody>
              {stats.map((s, i) => (
                <tr key={s.id}>
                  <td className="rank">{i + 1}</td>
                  <td>
                    <span className="who">
                      <span
                        className="dot"
                        style={{
                          background: seriesColor(playerSlot(players, s.id)),
                        }}
                      />
                      {s.name}
                    </span>
                  </td>
                  <td className="num">{s.games}</td>
                  <td className="num">{s.best}</td>
                  <td className="num">{s.wins}</td>
                  <td className="num">
                    {s.avgPercentile == null
                      ? "–"
                      : `${Math.round(s.avgPercentile)}%`}
                  </td>
                  <td className="num">{s.slotCounts.krillion}</td>
                  <td className="num">{s.streak ? `${s.streak}🔥` : "–"}</td>
                  <td>
                    {s.bestWeekday != null ? WEEKDAYS[s.bestWeekday] : "–"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {inForm.length > 0 && (
        <section className="card">
          <h2>Form</h2>
          <p className="sub">
            How you&apos;ve played lately, against Krillion&apos;s worldwide average. Today counts fully and a
            dive counts half as much every {FORM_HALF_LIFE} days, over the past two weeks. &ldquo;vs usual&rdquo;
            compares that with your all-time average: 🔥 hot streak, 🧊 cold spell.
          </p>
          <FormGuide
            today={today}
            rows={inForm.map((s) => ({ id: s.id, name: s.name, slot: slotOf(s.id), form: s.form!, rel: s.rel }))}
          />
        </section>
      )}

      <section className="card">
        <h2>Scores over time</h2>
        <p className="sub">
          The thick line is our average each day. Switch to &ldquo;vs Krillion avg&rdquo; to take out easy
          and hard days, and smooth it to see who&apos;s trending up. Click names to pick players out.
        </p>
        <ScoreLineChart
          series={stats.map((s) => ({
            id: s.id,
            name: s.name,
            slot: slotOf(s.id),
            points: scores
              .filter((x) => x.playerId === s.id)
              .map((x) => ({ day: x.dayNumber, score: x.score })),
          }))}
          world={[...worldAvg]
            .map(([day, avg]) => ({ day, avg }))
            .sort((a, b) => a.day - b.day)}
          group={groupDaily}
          initial={me && stats.some((s) => s.id === me.id) ? [me.id] : []}
        />
      </section>

      {trending.length > 0 && (
        <section className="card">
          <h2>Who&apos;s getting better?</h2>
          <p className="sub">
            Your average against Krillion&apos;s worldwide average over your first dives (hollow) and your latest
            ones (filled), up to {TREND_DIVES} of each.
          </p>
          <TrendChart rows={trending.map((s) => ({ id: s.id, name: s.name, slot: slotOf(s.id), t: s.trend! }))} />
        </section>
      )}

      {steady.length > 0 && (
        <section className="card">
          <h2>Consistency</h2>
          <p className="sub">
            Each dot is a dive, placed by how far above or below Krillion&apos;s worldwide average it was, so easy
            and hard days don&apos;t count against you. The bar is your typical range (one standard deviation either
            side of your average). Short bar = steady. Needs {MIN_CONSISTENCY_DIVES} dives.
          </p>
          <ConsistencyChart
            rows={steady.map((s) => ({ id: s.id, name: s.name, slot: slotOf(s.id), c: s.consistency!, diffs: s.rel.map((r) => r.diff) }))}
          />
          <ul className="styles">
            {CONSISTENCY_STYLES.map((r, i) => (
              <li key={r.name}>
                <b>
                  {r.emoji} {r.name}
                </b>{" "}
                <span className="muted">
                  {i === 0 ? `under ±${r.below}` : r.below === Infinity ? `±${CONSISTENCY_STYLES[i - 1].below} and up` : `±${CONSISTENCY_STYLES[i - 1].below}–${r.below}`}
                </span>{" "}
                {r.blurb}
              </li>
            ))}
          </ul>
        </section>
      )}

      {pairs.length > 0 && (
        <section className="card">
          <h2>Swimming with the pack</h2>
          <p className="sub">Who dives most like whom. Pick a diver to see everyone ranked by how alike you dive, and open a row for the breakdown.</p>
          <details className="pack-how">
            <summary>How is this worked out?</summary>
            <p>
              We only compare the days you both dived, and it takes {MIN_SHARED_DIVES} of them. Three things are measured: how
              many points apart you usually are, whether you have good and bad days together (your scores against
              Krillion&apos;s worldwide average, correlated), and how often you land in the same tier on the same prompt.
            </p>
            <p>
              Each pair is ranked against every other pair on all three, and the score out of 100 is the average of those
              ranks, so no single measure wins it alone. Score {BUDDY_MIN_OVERALL} or more with your closest diver and
              you&apos;re two in a Krillion: that&apos;s your krill buddy. Below that, you&apos;re one in a Krillion.
            </p>
          </details>
          <PackList
            players={stats.map((s) => ({ id: s.id, name: s.name, slot: slotOf(s.id) }))}
            pairs={pairs}
            initial={me && stats.some((s) => s.id === me.id) ? me.id : stats[0].id}
            me={me?.id ?? null}
          />
          <p className="sub">
            <Link href="/stats/swarms">See everyone at once: Krill swarms (experiment) →</Link>
          </p>
          <h3 className="pack-sub">Closest pairs</h3>
          <div className="buddies">
            {closest.map((p) => (
              <div className="buddy" key={`${p.a}-${p.b}`}>
                <div className="names">
                  {nameOf(p.a)} &amp; {nameOf(p.b)}
                </div>
                <div className="why">
                  {p.overall}/100 · {Math.round(p.gap)} pts apart · {Math.round(p.sameTier * 100)}% same tiers
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="card">
        <h2>Which day suits you?</h2>
        <p className="sub">
          Average score by weekday. Outlined: each player&apos;s best day.
        </p>
        <WeekdayHeatmap
          rows={[
            ...stats.map((s) => ({
              name: s.name,
              cells: s.weekday,
              best: s.bestWeekday,
            })),
            {
              name: "Everyone",
              cells: groupWeekday,
              best: bestGroupDay >= 0 ? bestGroupDay : null,
            },
          ]}
        />
      </section>

      <section className="card">
        <h2>How deep you dive</h2>
        <p className="sub">
          Average dive depth (1 point = 10 m, as in Krillion), split by how
          often you hit each tier
        </p>
        <DepthChart
          rows={stats.map((s) => ({
            id: s.id,
            name: s.name,
            avg: s.avg,
            counts: s.slotCounts,
          }))}
        />
      </section>
    </>
  );
}
