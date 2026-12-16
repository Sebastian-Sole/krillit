import Link from "next/link";
import { connection } from "next/server";
import { currentPlayer } from "@/lib/auth";
import { getDay, listPlayers, scoresForDay } from "@/lib/db";
import { syncToday } from "@/lib/krillion-sync";
import { SLOTS, type Slot, currentDayNumber, dateFor, distAverage, formatDate, percentileFor, slotEmoji, slotName } from "@/lib/krillion-format";
import { playerSlot } from "@/lib/stats";
import { seriesColor } from "./charts/colors";
import ScoreHistogram from "./charts/ScoreHistogram";
import SubmitForm from "./SubmitForm";
import { SortTable } from "./sortable";

export default async function DayView({ dayNumber: requested }: { dayNumber?: number }) {
  await connection();
  const today = currentDayNumber();
  const dayNumber = requested ?? today;
  const isToday = dayNumber === today;
  if (isToday) await syncToday();

  const [day, allScores, players, me] = await Promise.all([getDay(dayNumber), scoresForDay(dayNumber), listPlayers(), currentPlayer()]);
  // No peeking: today's scores and prompts stay hidden until you've added your own score.
  // They are left out of the render entirely, so nothing reaches the browser.
  const locked = isToday && !allScores.some((s) => s.playerId === me?.id);
  const divers = allScores.map((s) => s.name);
  const scores = locked ? [] : allScores;
  const worldAvg = day?.dist ? distAverage(day.dist) : null;
  const groupAvg = scores.length ? scores.reduce((a, s) => a + s.score, 0) / scores.length : null;
  const date = day?.date ?? dateFor(dayNumber);

  return (
    <>
      <div className="day-head">
        <div>
          <h1>Dive #{dayNumber}</h1>
          <p className="sub" style={{ margin: 0 }}>
            {formatDate(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
            {isToday && " · today"}
          </p>
        </div>
        <div className="pager">
          {dayNumber > 1 ? <Link href={`/day/${dayNumber - 1}`}>← Prev</Link> : <span>← Prev</span>}
          {dayNumber < today ? <Link href={dayNumber + 1 === today ? "/" : `/day/${dayNumber + 1}`}>Next →</Link> : <span>Next →</span>}
        </div>
      </div>

      {isToday && <SubmitForm dayNumber={dayNumber} />}

      <div className="tiles">
        <div className="tile">
          <div className="label">Our average</div>
          <div className="value">{locked ? "🔒" : groupAvg != null ? Math.round(groupAvg) : "–"}</div>
          <div className="note">
            {divers.length} {divers.length === 1 ? "player" : "players"}
          </div>
        </div>
        <div className="tile">
          <div className="label">Krillion average</div>
          <div className="value">{worldAvg != null ? Math.round(worldAvg) : "–"}</div>
          <div className="note">{day?.sample ? `${day.sample.toLocaleString()} divers worldwide` : "not captured for this day"}</div>
        </div>
        <div className="tile">
          <div className="label">Top score</div>
          <div className="value">{locked ? "🔒" : (scores[0]?.score ?? "–")}</div>
          <div className="note">{locked ? (divers.length ? "add yours to see" : "no scores yet") : scores[0] ? scores.filter((s) => s.score === scores[0].score).map((s) => s.name).join(", ") : "no scores yet"}</div>
        </div>
      </div>

      <section className="card">
        <h2>Leaderboard</h2>
        {locked && divers.length > 0 ? (
          <p className="empty">
            🔒 {listNames(divers)} {divers.length === 1 ? "has" : "have"} dived today. Add your score to see how everyone did.
          </p>
        ) : scores.length === 0 ? (
          <p className="empty">No scores yet{isToday ? ". Be the first." : "."}</p>
        ) : (
          <div className="scroll-x">
            <SortTable
              cols={[
                { label: "#", className: "rank", first: "asc" },
                { label: "Player", first: "asc" },
                { label: "Answers", sortable: false },
                { label: "Score", className: "num" },
                { label: "vs Krillion avg", className: "num" },
                { label: "Beat", className: "num" },
              ]}
              rows={scores.map((s) => {
                const rank = scores.findIndex((o) => o.score === s.score) + 1;
                const delta = worldAvg != null ? s.score - worldAvg : null;
                const pct = day?.dist ? percentileFor(s.score, day.dist) : null;
                return {
                  key: s.playerId,
                  cells: [
                    { v: rank, sort: rank, className: "rank" },
                    {
                      v: (
                        <span className="who">
                          <span className="dot" style={{ background: seriesColor(playerSlot(players, s.playerId)) }} />
                          {s.name}
                        </span>
                      ),
                      sort: s.name,
                    },
                    { v: s.slots.map(slotEmoji).join(""), className: "emojis", title: s.slots.map(slotName).join(" · ") },
                    { v: <b>{s.score}</b>, sort: s.score, className: "num" },
                    {
                      v: delta == null ? "–" : `${delta >= 0 ? "▲ +" : "▼ −"}${Math.abs(Math.round(delta))}`,
                      sort: delta,
                      className: `num ${delta == null ? "" : delta >= 0 ? "delta-up" : "delta-down"}`,
                    },
                    { v: pct == null ? "–" : `${Math.round(pct)}% of divers`, sort: pct, className: "num" },
                  ],
                };
              })}
            />
          </div>
        )}
      </section>

      {day?.dist && (
        <section className="card">
          <h2>Where we landed</h2>
          <p className="sub">Everyone who played Krillion today, by score</p>
          <ScoreHistogram
            dist={day.dist}
            worldAvg={worldAvg}
            markers={scores.map((s) => ({ name: s.name, score: s.score, slot: playerSlot(players, s.playerId) }))}
          />
        </section>
      )}

      <section className="card">
        <h2>The prompts</h2>
        {locked ? (
          <p className="empty">🔒 Today&apos;s prompts, answers and gems unlock once you&apos;ve added your score.</p>
        ) : !day?.prompts ? (
          <p className="empty">Prompts weren&apos;t captured for this day. Krillion only shares the current day&apos;s prompts.</p>
        ) : (
          <details open>
            <summary>Hide</summary>
            <ol className="prompts" style={{ marginTop: 8 }}>
              {day.prompts.map((p, i) => {
                const best = Math.max(...scores.map((s) => slotRank(s.slots[i])), -1);
                return (
                  <li key={i}>
                    <span className="n">{i + 1}</span>
                    <span className="prompt-text">{p.text}</span>
                    {scores.length > 0 && (
                      <span className="prompt-meta">
                        {scores.map((s) => (
                          <span key={s.playerId} className="chip" title={slotName(s.slots[i])} style={{ fontWeight: slotRank(s.slots[i]) === best && best > 0 ? 700 : 400 }}>
                            {slotEmoji(s.slots[i])} {s.name}
                          </span>
                        ))}
                      </span>
                    )}
                    {p.gems.length > 0 && (
                      <span className="gems">
                        🌟 One in a Krillion: {p.gems.join(", ")}
                        {p.answerCount > 0 && ` · ${p.answerCount.toLocaleString()} accepted answers`}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </details>
        )}
      </section>
    </>
  );
}

const slotRank = (s: Slot) => SLOTS.indexOf(s);

/** "Ola", "Ola and Kari", "Ola, Kari and Per" */
function listNames(names: string[]) {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
