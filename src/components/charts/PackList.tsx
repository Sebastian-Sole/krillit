"use client";

import { useState } from "react";
import { BUDDY_MIN_OVERALL, MIN_SHARED_DIVES, type Pair, packOf } from "@/lib/pack";
import { seriesColor } from "./colors";

type Player = { id: number; name: string; slot: number | null };

const SHOWN = 5;

/**
 * Pick a diver and see everyone else ranked by how alike they dive, closest first. The bar is the
 * overall likeness (0–100); open a row to see what went into it. The top match is their krill buddy
 * only if they clear BUDDY_MIN_OVERALL; otherwise they're one in a Krillion.
 */
export default function PackList({ players, pairs, initial, me }: { players: Player[]; pairs: Pair[]; initial: number; me: number | null }) {
  const [who, setWho] = useState(initial);
  const [all, setAll] = useState(false);
  const byId = new Map(players.map((p) => [p.id, p]));
  const pack = packOf(pairs, who);
  const buddy = pack[0] && pack[0].pair.overall >= BUDDY_MIN_OVERALL ? pack[0] : null;
  const mine = who === me;
  const name = byId.get(who)?.name ?? "?";
  const rows = all ? pack : pack.slice(0, SHOWN);

  return (
    <div className="pack-list">
      <label className="pack-pick">
        <span className="muted">Diver</span>
        <select value={who} onChange={(e) => (setWho(Number(e.target.value)), setAll(false))}>
          {players.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>

      <div className="pack-headline">
        {buddy ? (
          <>
            🦐 {mine ? "You" : name} and <b>{byId.get(buddy.other)?.name}</b> are two in a Krillion
          </>
        ) : pack.length ? (
          <>
            🌟 {mine ? "You're" : `${name} is`} one in a Krillion: nobody dives quite like {mine ? "you" : "them"}
          </>
        ) : (
          <>Not enough dives in common with anyone yet (it takes {MIN_SHARED_DIVES} days you both dived).</>
        )}
      </div>

      {pack.length > 0 && (
        <ol className="pack-rows">
          {rows.map(({ pair, other }, i) => {
            const o = byId.get(other);
            return (
              <li key={`${who}-${other}`} className={buddy && i === 0 ? "is-buddy" : undefined}>
                <details>
                  <summary>
                    <span className="who">
                      <span className="dot" style={{ background: seriesColor(o?.slot ?? null) }} />
                      {o?.name}
                    </span>
                    <span className="pack-bar" aria-label={`${pair.overall} out of 100`}>
                      <span style={{ width: `${pair.overall}%` }} />
                    </span>
                    <b className="num">{pair.overall}</b>
                  </summary>
                  <ul className="pack-why">
                    <li>
                      <b>{Math.round(pair.gap)}</b> points apart on a typical day
                    </li>
                    {pair.together != null && (
                      <li>
                        <b>{Math.round(pair.together * 100)}%</b> in sync: good and bad days together, against Krillion&apos;s average
                      </li>
                    )}
                    <li>
                      <b>{Math.round(pair.sameTier * 100)}%</b> of prompts in the same tier
                    </li>
                    <li>
                      from <b>{pair.shared}</b> days you both dived
                    </li>
                  </ul>
                </details>
              </li>
            );
          })}
        </ol>
      )}
      {pack.length > SHOWN && (
        <button className="pick clear" onClick={() => setAll(!all)}>
          {all ? "Show the closest 5" : `Show all ${pack.length}`}
        </button>
      )}
    </div>
  );
}
