"use client";

import { useState } from "react";
import type { Trend } from "@/lib/stats";
import { seriesColor } from "./colors";

type Row = { id: number; name: string; slot: number | null; t: Trend };

const W = 900;
const ROW = 30;
const M = { top: 26, right: 64, bottom: 24, left: 110 };
const signed = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(Math.round(v))}`;

/**
 * A dumbbell per player: the hollow dot is their average against Krillion over their first dives,
 * the filled dot over their latest ones. The arrow points the way they've gone. Biggest improvers first.
 */
export default function TrendChart({ rows }: { rows: Row[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const H = M.top + rows.length * ROW + M.bottom;
  const IW = W - M.left - M.right;
  const vals = rows.flatMap((r) => [r.t.early, r.t.recent]);
  const lo = Math.min(0, Math.floor(Math.min(...vals) / 50) * 50);
  const hi = Math.max(0, Math.ceil(Math.max(...vals) / 50) * 50);
  const x = (v: number) => M.left + ((v - lo) / (hi - lo || 1)) * IW;
  const ticks = Array.from({ length: Math.round((hi - lo) / 50) + 1 }, (_, i) => lo + i * 50);
  const cy = (i: number) => M.top + i * ROW + ROW / 2;
  const h = hover == null ? null : rows[hover];

  return (
    <div className="chart">
      <div className="legend">
        <span>
          <span className="swatch-ring" /> First dives
        </span>
        <span>
          <span className="swatch-dot" /> Latest dives
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Average against Krillion, first dives versus latest dives" onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={M.top - 6} y2={H - M.bottom} stroke={t === 0 ? "var(--axis)" : "var(--grid)"} strokeWidth={t === 0 ? 1.5 : 1} />
            <text x={x(t)} y={H - 6} textAnchor="middle" className="tick">
              {t === 0 ? "Krillion avg" : t > 0 ? `+${t}` : `−${-t}`}
            </text>
          </g>
        ))}
        <text x={W - 4} y={M.top - 10} textAnchor="end" className="tick">
          change
        </text>
        {rows.map((r, i) => {
          const color = seriesColor(r.slot);
          const x0 = x(r.t.early);
          const x1 = x(r.t.recent);
          const dir = Math.sign(x1 - x0);
          const long = Math.abs(x1 - x0) > 14;
          return (
            <g key={r.id} opacity={hover != null && hover !== i ? 0.35 : 1} onMouseEnter={() => setHover(i)}>
              <rect x={0} y={cy(i) - ROW / 2} width={W} height={ROW} fill="transparent" />
              <text x={M.left - 12} y={cy(i) + 4} textAnchor="end" fontSize={13} fontWeight={550} fill="var(--ink)">
                {r.name}
              </text>
              {long && (
                <>
                  <line x1={x0 + dir * 6} x2={x1 - dir * 9} y1={cy(i)} y2={cy(i)} stroke={color} strokeWidth={2.5} />
                  <path d={`M${x1 - dir * 7},${cy(i)} l${-dir * 6},-5 v10 Z`} fill={color} />
                </>
              )}
              <circle cx={x0} cy={cy(i)} r={5} fill="var(--surface)" stroke={color} strokeWidth={2} />
              <circle cx={x1} cy={cy(i)} r={6} fill={color} stroke="var(--surface)" strokeWidth={2} />
              <text x={W - 4} y={cy(i) + 4} textAnchor="end" fontSize={13} fontWeight={600} className={r.t.change >= 0 ? "delta-up-fill" : "delta-down-fill"}>
                {r.t.change >= 0 ? "▲ " : "▼ "}
                {signed(r.t.change)}
              </text>
            </g>
          );
        })}
      </svg>
      {h && hover != null && (
        <div className="tooltip" style={{ left: `${(x(h.t.recent) / W) * 100}%`, top: `${(cy(hover) / H) * 100}%`, transform: "translate(-50%, calc(-100% - 14px))" }}>
          <div className="t-title">{h.name}</div>
          <div className="t-row">
            First {h.t.dives} dives <b>{signed(h.t.early)}</b>
          </div>
          <div className="t-row">
            Latest {h.t.dives} dives <b>{signed(h.t.recent)}</b>
          </div>
          <div className="t-row muted">
            Change <b>{signed(h.t.change)}</b>
          </div>
        </div>
      )}
    </div>
  );
}
