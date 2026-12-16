"use client";

import { useState } from "react";
import type { Pair } from "@/lib/pack";
import { seriesColor } from "./colors";

type Player = { id: number; name: string; slot: number | null };
type Metric = "overall" | "gap" | "together" | "sameTier";

const METRICS: { key: Metric; label: string; hint: string }[] = [
  { key: "overall", label: "Overall", hint: "All three combined. 100 = the closest pair on every measure." },
  { key: "gap", label: "Score gap", hint: "Average points between your scores on days you both dived. Smaller is closer." },
  { key: "together", label: "Good & bad days", hint: "Do you beat Krillion's average on the same days? 100% = always up and down together, 0 = no link, below 0 = opposites." },
  { key: "sameTier", label: "Same tiers", hint: "Share of prompts where you both landed in the same tier (🐟, 🦑 …)." },
];

const value = (p: Pair, m: Metric) => (m === "together" ? p.together : p[m]);
const show = (v: number | null, m: Metric) =>
  v == null ? "–" : m === "gap" ? String(Math.round(v)) : m === "overall" ? String(v) : `${Math.round(v * 100)}%`.replace("-", "−");

/** Everyone against everyone. The stronger the square, the more alike the pair. Your own row is outlined. */
export default function PackMatrix({ players, pairs, me }: { players: Player[]; pairs: Pair[]; me: number | null }) {
  const [metric, setMetric] = useState<Metric>("overall");
  const [hover, setHover] = useState<{ a: number; b: number; x: number; y: number } | null>(null);
  const byKey = new Map(pairs.flatMap((p) => [[`${p.a}-${p.b}`, p] as const, [`${p.b}-${p.a}`, p] as const]));

  const vals = pairs.flatMap((p) => {
    const v = value(p, metric);
    return v == null ? [] : [v];
  });
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  // 0 = least alike, 1 = most alike. A small score gap means alike, so that one is flipped.
  const closeness = (v: number) => {
    const t = hi > lo ? (v - lo) / (hi - lo) : 0.5;
    return metric === "gap" ? 1 - t : t;
  };
  const hp = hover && byKey.get(`${hover.a}-${hover.b}`);
  const name = (id: number) => players.find((p) => p.id === id)?.name;

  return (
    <div className="chart">
      <div className="controls">
        <div className="seg" role="group" aria-label="Measure">
          {METRICS.map((m) => (
            <button key={m.key} aria-pressed={metric === m.key} onClick={() => setMetric(m.key)}>
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <p className="hint">{METRICS.find((m) => m.key === metric)!.hint}</p>
      <div className="scroll-x">
        <table className="heat pack">
          <thead>
            <tr>
              <th />
              {players.map((p) => (
                <th key={p.id} className="col-name">
                  <span>{p.name}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {players.map((row) => (
              <tr key={row.id} className={row.id === me ? "mine" : undefined}>
                <td className="row-name">
                  <span className="who">
                    <span className="dot" style={{ background: seriesColor(row.slot) }} />
                    {row.name}
                  </span>
                </td>
                {players.map((col) => {
                  if (col.id === row.id) return <td key={col.id} className="cell self" />;
                  const p = byKey.get(`${row.id}-${col.id}`);
                  const v = p ? value(p, metric) : null;
                  if (!p || v == null)
                    return (
                      <td key={col.id} className="cell muted" title="Fewer than 5 dives together">
                        ·
                      </td>
                    );
                  const k = closeness(v);
                  return (
                    <td
                      key={col.id}
                      className="cell"
                      style={{
                        background: `color-mix(in oklab, var(--seq-hi) ${Math.round(k * 100)}%, var(--seq-lo))`,
                        color: k > 0.5 ? "var(--on-hi)" : "var(--on-lo)",
                      }}
                      onMouseEnter={(e) => {
                        const box = e.currentTarget.getBoundingClientRect();
                        const host = e.currentTarget.closest(".chart")!.getBoundingClientRect();
                        setHover({ a: row.id, b: col.id, x: box.left - host.left + box.width / 2, y: box.top - host.top });
                      }}
                      onMouseLeave={() => setHover(null)}
                    >
                      {show(v, metric)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {hover && hp && (
        <div className="tooltip" style={{ left: hover.x, top: hover.y }}>
          <div className="t-title">
            {name(hover.a)} &amp; {name(hover.b)}
          </div>
          <div className="t-row">
            Overall <b>{hp.overall}</b>
          </div>
          <div className="t-row">
            Score gap <b>{Math.round(hp.gap)} pts</b>
          </div>
          <div className="t-row">
            Good &amp; bad days <b>{show(hp.together, "together")}</b>
          </div>
          <div className="t-row">
            Same tiers <b>{show(hp.sameTier, "sameTier")}</b>
          </div>
          <div className="t-row muted">
            Dives together <b>{hp.shared}</b>
          </div>
        </div>
      )}
    </div>
  );
}
