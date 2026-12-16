"use client";

import { useState } from "react";
import type { Consistency } from "@/lib/stats";
import { seriesColor } from "./colors";

type Row = { id: number; name: string; slot: number | null; c: Consistency; diffs: number[] };

const W = 900;
const ROW = 30;
const M = { top: 26, right: 64, bottom: 24, left: 110 };
const signed = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(Math.round(v))}`;

/**
 * One row per player, steadiest first. Each dot is a dive, placed by how far above or below Krillion's
 * worldwide average it scored. The bar covers the typical range (average ± one standard deviation),
 * so a short bar means you score about the same every day.
 */
export default function ConsistencyChart({ rows }: { rows: Row[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const H = M.top + rows.length * ROW + M.bottom;
  const IW = W - M.left - M.right;
  const ext = Math.max(100, Math.ceil(Math.max(...rows.flatMap((r) => r.diffs.map(Math.abs))) / 100) * 100);
  const x = (v: number) => M.left + ((v + ext) / (2 * ext)) * IW;
  const ticks = Array.from({ length: (2 * ext) / 100 + 1 }, (_, i) => -ext + i * 100);
  const cy = (i: number) => M.top + i * ROW + ROW / 2;
  const h = hover == null ? null : rows[hover];

  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="How much each player's score against Krillion's average swings" onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={M.top - 6} y2={H - M.bottom} stroke={t === 0 ? "var(--axis)" : "var(--grid)"} strokeWidth={t === 0 ? 1.5 : 1} />
            <text x={x(t)} y={H - 6} textAnchor="middle" className="tick">
              {t === 0 ? "Krillion avg" : t > 0 ? `+${t}` : `−${-t}`}
            </text>
          </g>
        ))}
        <text x={W - 4} y={M.top - 10} textAnchor="end" className="tick">
          typical swing
        </text>
        {rows.map((r, i) => {
          const color = seriesColor(r.slot);
          const dim = hover != null && hover !== i;
          return (
            <g key={r.id} opacity={dim ? 0.35 : 1} onMouseEnter={() => setHover(i)}>
              <rect x={0} y={cy(i) - ROW / 2} width={W} height={ROW} fill="transparent" />
              <text x={M.left - 12} y={cy(i) + 4} textAnchor="end" fontSize={13} fontWeight={550} fill="var(--ink)">
                {r.name}
              </text>
              <rect
                x={x(r.c.mean - r.c.sd)}
                y={cy(i) - 7}
                width={x(r.c.mean + r.c.sd) - x(r.c.mean - r.c.sd)}
                height={14}
                rx={7}
                fill={color}
                opacity={0.22}
              />
              {r.diffs.map((d, k) => (
                <circle key={k} cx={x(d)} cy={cy(i)} r={3} fill={color} opacity={0.55} />
              ))}
              <line x1={x(r.c.mean)} x2={x(r.c.mean)} y1={cy(i) - 9} y2={cy(i) + 9} stroke="var(--ink)" strokeWidth={2.5} strokeLinecap="round" />
              <text x={W - 4} y={cy(i) + 4} textAnchor="end" fontSize={13} fontWeight={600} fill="var(--ink)" className="num">
                ±{Math.round(r.c.sd)}
              </text>
            </g>
          );
        })}
      </svg>
      {h && hover != null && (
        <div className="tooltip" style={{ left: `${(x(h.c.mean) / W) * 100}%`, top: `${(cy(hover) / H) * 100}%`, transform: "translate(-50%, calc(-100% - 14px))" }}>
          <div className="t-title">{h.name}</div>
          <div className="t-row">
            Typical swing <b>±{Math.round(h.c.sd)}</b>
          </div>
          <div className="t-row">
            Average vs Krillion <b>{signed(h.c.mean)}</b>
          </div>
          <div className="t-row">
            Range{" "}
            <b>
              {signed(Math.min(...h.diffs))} to {signed(Math.max(...h.diffs))}
            </b>
          </div>
          <div className="t-row muted">
            Dives <b>{h.c.dives}</b>
          </div>
        </div>
      )}
    </div>
  );
}
