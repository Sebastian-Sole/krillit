"use client";

import { useState } from "react";
import { dateFor, formatDate } from "@/lib/krillion-format";
import { seriesColor } from "./colors";

export type Series = { id: number; name: string; slot: number | null; points: { day: number; score: number }[] };
type Pt = { day: number; v: number };

const W = 900;
const H = 320;
const M = { top: 12, right: 70, bottom: 28, left: 40 };
const IW = W - M.left - M.right;
const IH = H - M.top - M.bottom;
const SMOOTH_DAYS = 7;

type View = "score" | "diff";

/**
 * Daily scores over time with our daily average and Krillion's worldwide average.
 * "vs Krillion" plots each score minus that day's worldwide average, so easy and hard days stop
 * moving the lines and the real trend shows. "7-day average" smooths each line over the past week.
 * Click players in the legend to pick them out; the rest fade back.
 */
export default function ScoreLineChart({
  series,
  world,
  group,
  initial,
}: {
  series: Series[];
  world: { day: number; avg: number }[];
  group: { day: number; avg: number; players: number }[];
  initial: number[];
}) {
  const [view, setView] = useState<View>("score");
  const [smooth, setSmooth] = useState(false);
  const [picked, setPicked] = useState<Set<number>>(() => new Set(initial));
  const [hoverDay, setHoverDay] = useState<number | null>(null);

  const worldBy = new Map(world.map((w) => [w.day, w.avg]));
  const days = [...new Set([...series.flatMap((s) => s.points.map((p) => p.day)), ...world.map((w) => w.day)])].sort((a, b) => a - b);
  if (days.length < 2) return <p className="empty">The trend appears once there are two days of scores.</p>;

  // In "vs Krillion" view a day only counts if we have Krillion's average for it.
  const toPts = (pts: { day: number; score: number }[]): Pt[] =>
    view === "score"
      ? pts.map((p) => ({ day: p.day, v: p.score }))
      : pts.flatMap((p) => (worldBy.has(p.day) ? [{ day: p.day, v: p.score - worldBy.get(p.day)! }] : []));
  const shape = (pts: Pt[]) => (smooth ? rolling(pts) : pts);

  const lines = series.map((s) => ({ s, pts: shape(toPts(s.points)) }));
  const groupPts = shape(toPts(group.map((g) => ({ day: g.day, score: g.avg }))));
  const worldPts = view === "score" ? shape(world.map((w) => ({ day: w.day, v: w.avg }))) : [];

  const all = [...lines.flatMap((l) => l.pts), ...groupPts, ...worldPts].map((p) => p.v);
  const [lo, hi] =
    view === "score"
      ? [Math.max(0, Math.floor(Math.min(...all) / 100) * 100), Math.min(700, Math.ceil(Math.max(...all) / 100) * 100)]
      : symmetric(all);
  const step = hi - lo > 400 ? 100 : 50;
  const yTicks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step);

  const d0 = days[0];
  const d1 = days[days.length - 1];
  const x = (d: number) => M.left + ((d - d0) / (d1 - d0)) * IW;
  const y = (v: number) => M.top + IH - ((v - lo) / (hi - lo)) * IH;
  const path = (pts: Pt[]) => pts.map((p, i) => `${i ? "L" : "M"}${x(p.day).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
  const xTicks = days.filter((_, i) => i % Math.ceil(days.length / 6) === 0);
  const anyPicked = picked.size > 0;

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const d = Math.round(d0 + ((px - M.left) / IW) * (d1 - d0));
    setHoverDay(Math.max(d0, Math.min(d1, d)));
  };
  const toggle = (id: number) =>
    setPicked((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const at = (pts: Pt[]) => pts.find((p) => p.day === hoverDay);
  const hoverRows =
    hoverDay == null
      ? []
      : lines
          .filter((l) => !anyPicked || picked.has(l.s.id))
          .map((l) => ({ s: l.s, p: at(l.pts) }))
          .filter((r) => r.p)
          .sort((a, b) => b.p!.v - a.p!.v);
  const hoverGroup = hoverDay == null ? undefined : at(groupPts);
  const hoverWorld = hoverDay == null ? undefined : view === "score" ? at(worldPts) : worldBy.has(hoverDay) ? { day: hoverDay, v: 0 } : undefined;
  const fmt = (v: number) => (view === "score" ? String(Math.round(v)) : `${v >= 0 ? "+" : "−"}${Math.abs(Math.round(v))}`);
  const labelled = lines.filter((l) => picked.has(l.s.id) && l.pts.length);
  // Names at the end of the highlighted lines (up to 4) and "Us", nudged apart so they don't overlap.
  const endLabels = [
    ...(labelled.length <= 4 ? labelled.map((l) => ({ key: String(l.s.id), text: l.s.name, last: l.pts[l.pts.length - 1], us: false })) : []),
    ...(groupPts.length ? [{ key: "us", text: "Us", last: groupPts[groupPts.length - 1], us: true }] : []),
  ]
    .map((l) => ({ key: l.key, text: l.text, us: l.us, x: x(l.last.day), y: y(l.last.v) }))
    .sort((a, b) => a.y - b.y);
  for (let i = 1; i < endLabels.length; i++) endLabels[i].y = Math.max(endLabels[i].y, endLabels[i - 1].y + 14);

  return (
    <div className="chart">
      <div className="controls">
        <div className="seg" role="group" aria-label="What to plot">
          <button aria-pressed={view === "score"} onClick={() => setView("score")}>
            Score
          </button>
          <button aria-pressed={view === "diff"} onClick={() => setView("diff")}>
            vs Krillion avg
          </button>
        </div>
        <div className="seg" role="group" aria-label="Smoothing">
          <button aria-pressed={!smooth} onClick={() => setSmooth(false)}>
            Daily
          </button>
          <button aria-pressed={smooth} onClick={() => setSmooth(true)}>
            {SMOOTH_DAYS}-day average
          </button>
        </div>
      </div>
      <div className="legend">
        <span>
          <span className="swatch-line thick" style={{ borderColor: "var(--ink)" }} /> Our average
        </span>
        <span>
          <span className="swatch-dash" /> Krillion average
        </span>
      </div>
      <div className="legend pickers" role="group" aria-label="Players to highlight">
        {series.map((s) => (
          <button key={s.id} className="pick" aria-pressed={picked.has(s.id)} onClick={() => toggle(s.id)}>
            <span className="dot" style={{ background: seriesColor(s.slot) }} /> {s.name}
          </button>
        ))}
        {anyPicked && (
          <button className="pick clear" onClick={() => setPicked(new Set())}>
            Clear
          </button>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} onMouseMove={onMove} onMouseLeave={() => setHoverDay(null)} role="img" aria-label="Scores over time">
        {yTicks.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={M.left + IW} y1={y(t)} y2={y(t)} stroke={t === lo || (view === "diff" && t === 0) ? "var(--axis)" : "var(--grid)"} />
            <text x={M.left - 8} y={y(t) + 4} textAnchor="end" className="tick">
              {view === "diff" && t > 0 ? `+${t}` : t}
            </text>
          </g>
        ))}
        {xTicks.map((d) => (
          <text key={d} x={x(d)} y={H - 8} textAnchor="middle" className="tick">
            {formatDate(dateFor(d), { day: "numeric", month: "short" })}
          </text>
        ))}
        {view === "score" && worldPts.length > 1 && <path d={path(worldPts)} fill="none" stroke="var(--muted)" strokeWidth={2} strokeDasharray="5 5" />}
        {view === "diff" && (
          <line x1={M.left} x2={M.left + IW} y1={y(0)} y2={y(0)} stroke="var(--muted)" strokeWidth={2} strokeDasharray="5 5" />
        )}
        {lines.map(({ s, pts }) => {
          const on = picked.has(s.id);
          return (
            <g key={s.id} opacity={on ? 1 : anyPicked ? 0.12 : 0.3}>
              <path d={path(pts)} fill="none" stroke={seriesColor(s.slot)} strokeWidth={on ? 2.5 : 1.5} strokeLinejoin="round" />
              {on &&
                !smooth &&
                pts.length <= 60 &&
                pts.map((p) => <circle key={p.day} cx={x(p.day)} cy={y(p.v)} r={3.5} fill={seriesColor(s.slot)} stroke="var(--surface)" strokeWidth={1.5} />)}
            </g>
          );
        })}
        {groupPts.length > 1 && (
          <path d={path(groupPts)} fill="none" stroke="var(--ink)" strokeWidth={3.5} strokeLinejoin="round" opacity={anyPicked ? 0.8 : 1} />
        )}
        {endLabels.map((l) => (
          <text key={l.key} x={l.x + 8} y={l.y + 4} fontSize={12} fill={l.us ? "var(--ink)" : "var(--ink-2)"} fontWeight={l.us ? 700 : 600}>
            {l.text}
          </text>
        ))}
        {hoverDay != null && (
          <g pointerEvents="none">
            <line x1={x(hoverDay)} x2={x(hoverDay)} y1={M.top} y2={M.top + IH} stroke="var(--axis)" />
            {hoverRows.map(({ s, p }) => (
              <circle key={s.id} cx={x(hoverDay)} cy={y(p!.v)} r={4} fill={seriesColor(s.slot)} stroke="var(--surface)" strokeWidth={2} />
            ))}
            {hoverGroup && <circle cx={x(hoverDay)} cy={y(hoverGroup.v)} r={5} fill="var(--ink)" stroke="var(--surface)" strokeWidth={2} />}
          </g>
        )}
      </svg>
      {hoverDay != null && (hoverRows.length > 0 || hoverGroup || hoverWorld) && (
        <div
          className="tooltip"
          style={{
            left: `${(x(hoverDay) / W) * 100}%`,
            top: `${(M.top / H) * 100}%`,
            transform: x(hoverDay) > W * 0.6 ? "translate(calc(-100% - 12px), 0)" : "translate(12px, 0)",
          }}
        >
          <div className="t-title">
            #{hoverDay} · {formatDate(dateFor(hoverDay))}
            {smooth && <span className="muted"> · past {SMOOTH_DAYS} days</span>}
          </div>
          {hoverGroup && (
            <div className="t-row">
              <span className="dot" style={{ background: "var(--ink)" }} /> Our average <b>{fmt(hoverGroup.v)}</b>
            </div>
          )}
          {hoverRows.slice(0, 10).map(({ s, p }) => (
            <div className="t-row" key={s.id}>
              <span className="dot" style={{ background: seriesColor(s.slot) }} /> {s.name} <b>{fmt(p!.v)}</b>
            </div>
          ))}
          {hoverRows.length > 10 && <div className="t-row muted">+{hoverRows.length - 10} more</div>}
          {hoverWorld && (
            <div className="t-row muted">
              Krillion avg <b>{view === "score" ? fmt(hoverWorld.v) : "0"}</b>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Each point becomes the average of that line's points over the past SMOOTH_DAYS days. */
function rolling(pts: Pt[]): Pt[] {
  return pts.map((p) => {
    const win = pts.filter((q) => q.day > p.day - SMOOTH_DAYS && q.day <= p.day);
    return { day: p.day, v: win.reduce((a, q) => a + q.v, 0) / win.length };
  });
}

/** A range centred on 0 that covers every value, rounded out to 50s. */
function symmetric(vs: number[]): [number, number] {
  const m = Math.max(50, Math.ceil(Math.max(...vs.map(Math.abs)) / 50) * 50);
  return [-m, m];
}
