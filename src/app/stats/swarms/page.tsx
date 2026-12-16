import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { currentPlayer } from "@/lib/auth";
import { allDays, allScores, listPlayers } from "@/lib/db";
import { currentDayNumber } from "@/lib/krillion-format";
import { computeStats } from "@/lib/stats";
import { MIN_SHARED_DIVES, computePack } from "@/lib/pack";
import { SWARM_MAX_DISTANCE, cluster, distancesFrom, swarms } from "@/lib/cluster";
import SwarmMatrix from "@/components/charts/SwarmMatrix";
import "./swarms.css";

export default function SwarmsPage() {
  return (
    <Suspense fallback={<p className="empty">Counting krill…</p>}>
      <Swarms />
    </Suspense>
  );
}

/** Experimental: every pair of divers at once, clustered into swarms of divers who dive alike. */
async function Swarms() {
  await connection();
  const [players, everyScore, days, me] = await Promise.all([listPlayers(), allScores(), allDays(), currentPlayer()]);
  const today = currentDayNumber();
  // Same no-peeking rule as the Stats page: today's scores count only once you've added yours.
  const dived = everyScore.some((s) => s.dayNumber === today && s.playerId === me?.id);
  const scores = dived ? everyScore : everyScore.filter((s) => s.dayNumber !== today);
  const { stats, worldAvg } = computeStats(players, scores, days, today);
  const pairs = computePack(scores, worldAvg);
  // Only divers with at least one pair: someone with too few dives has nothing to cluster on.
  const ids = stats.filter((s) => pairs.some((p) => p.a === s.id || p.b === s.id)).map((s) => s.id);
  const dist = distancesFrom(pairs);
  const tree = cluster(ids, dist);
  const groups = swarms(tree);
  const name = (id: number) => stats.find((s) => s.id === id)?.name ?? "?";
  const likeness = (g: number[]) => {
    const ds = g.flatMap((a, i) => g.slice(i + 1).flatMap((b) => dist(a, b) ?? []));
    return ds.length ? Math.round(100 - ds.reduce((x, y) => x + y, 0) / ds.length) : null;
  };
  const solo = groups.filter((g) => g.length === 1).flat();

  return (
    <>
      <h1>
        Krill swarms <span className="badge">experiment</span>
      </h1>
      <p className="sub">
        Everyone against everyone, grouped into swarms of divers who dive alike. <Link href="/stats">← Back to Stats</Link>
      </p>

      {!tree ? (
        <p className="empty">Not enough dives in common yet: a pair needs {MIN_SHARED_DIVES} days they both dived.</p>
      ) : (
        <>
          <section className="card">
            <h2>Who swims with whom</h2>
            <p className="sub">Each square is a pair&apos;s score out of 100, coloured on the scale below. Outlined blocks are swarms. Hover a square for the pair&apos;s numbers.</p>
            <div className="legend swarm-legend">
              <span className="item">
                less alike <span className="seq-scale" /> more alike
              </span>
              <span className="item">
                <span className="legend-sq swarm-missing" /> not enough days together
              </span>
              <span className="item">
                <span className="swarm-key" /> a swarm
              </span>
            </div>
            <SwarmMatrix players={stats.map((s) => ({ id: s.id, name: s.name }))} pairs={pairs} tree={tree} swarms={groups} cut={SWARM_MAX_DISTANCE} />
          </section>

          <section className="card">
            <h2>The swarms</h2>
            <div className="buddies">
              {groups
                .filter((g) => g.length > 1)
                .map((g, i) => (
                  <div className="buddy" key={g.join("-")}>
                    <div className="names">
                      {"🦐".repeat(g.length)} Swarm {i + 1}
                    </div>
                    <div>{g.map(name).join(", ")}</div>
                    <div className="why">{likeness(g)}/100 alike on average</div>
                  </div>
                ))}
            </div>
            {solo.length > 0 && (
              <p className="sub swarm-solo">
                🌟 One in a Krillion, swimming solo: {solo.map(name).join(", ")}
              </p>
            )}
          </section>

          <section className="card">
            <details className="pack-how">
              <summary>How is this worked out?</summary>
              <p>
                Every pair gets the same score out of 100 as on the Stats page (how close your scores are, good and bad days
                together, and the same tier on the same prompt, from at least {MIN_SHARED_DIVES} days you both dived). The
                distance between two divers is 100 minus that score.
              </p>
              <p>
                Then the two closest divers are joined into a group, and that repeats: the next closest divers or groups are
                joined, where the distance between groups is the average distance between their members. The tree on the left
                shows the order of those joins. A join further left means the groups were less alike.
              </p>
              <p>
                Cutting the tree at a distance of {SWARM_MAX_DISTANCE} (on average, {100 - SWARM_MAX_DISTANCE} or more alike)
                gives the swarms. Anyone not joined by then swims solo.
              </p>
            </details>
          </section>
        </>
      )}
    </>
  );
}
