"use client";

import { useEffect, useRef, useState } from "react";
import type { Tree } from "@/lib/cluster";
import type { Pair } from "@/lib/pack";

type Player = { id: number; name: string };

const MAX_W = 900;
const LABEL_W = 92;
const TOP = 78;

/**
 * Everyone against everyone. Each cell is a pair's pack score on a one-hue scale, with rows and
 * columns in the order the clustering found, so swarms show up as dark blocks on the diagonal (outlined).
 * On wider screens the tree on the left shows how divers were joined: the further left a join, the
 * less alike the groups it joins. The dashed line is the swarm cut.
 */
export default function SwarmMatrix({ players, pairs, tree, swarms, cut }: { players: Player[]; pairs: Pair[]; tree: Tree; swarms: number[][]; cut: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(MAX_W);
  const [hover, setHover] = useState<{ r: number; c: number } | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(300, Math.min(MAX_W, Math.round(e.contentRect.width)))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const order = tree.ids;
  const n = order.length;
  const narrow = W < 600;
  const treeW = narrow ? 0 : 150;
  const cell = Math.min(44, Math.floor((W - treeW - LABEL_W) / n));
  const x0 = treeW + LABEL_W;
  const H = TOP + n * cell + 4;
  const showNums = cell >= 26;
  const name = new Map(players.map((p) => [p.id, p.name]));
  const pairOf = new Map(pairs.map((p) => [`${Math.min(p.a, p.b)}-${Math.max(p.a, p.b)}`, p]));
  const get = (a: number, b: number) => pairOf.get(`${Math.min(a, b)}-${Math.max(a, b)}`);
  const cy = (i: number) => TOP + i * cell + cell / 2;
  const cx = (i: number) => x0 + i * cell + cell / 2;

  // Dendrogram: leaves at the right edge of the tree area, joins further left the higher they are.
  const maxH = Math.max(tree.height, cut, 1);
  const hx = (h: number) => treeW - 8 - (h / maxH) * (treeW - 16);
  const lines: string[] = [];
  const place = (t: Tree): { x: number; y: number } => {
    if (!t.left || !t.right) return { x: hx(0), y: cy(order.indexOf(t.ids[0])) };
    const l = place(t.left);
    const r = place(t.right);
    const x = hx(t.height);
    lines.push(`M${l.x},${l.y}H${x}V${r.y}H${r.x}`);
    return { x, y: (l.y + r.y) / 2 };
  };
  if (treeW) place(tree);

  const h = hover && order[hover.r] !== order[hover.c] ? { a: order[hover.r], b: order[hover.c], p: get(order[hover.r], order[hover.c]) } : null;

  return (
    <div className="chart" ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="How alike every pair of divers is, grouped into swarms" onMouseLeave={() => setHover(null)}>
        {treeW > 0 && (
          <g>
            <path d={lines.join("")} fill="none" stroke="var(--ink-2)" strokeWidth={1.5} />
            <line x1={hx(cut)} x2={hx(cut)} y1={TOP - 6} y2={H - 4} stroke="var(--muted)" strokeDasharray="3 3" />
            <text x={hx(cut)} y={TOP - 12} textAnchor="middle" className="tick">
              swarm cut
            </text>
          </g>
        )}
        {order.map((id, i) => (
          <g key={id}>
            <text x={x0 - 8} y={cy(i) + 4} textAnchor="end" fontSize={12} fontWeight={hover?.r === i ? 700 : 550} fill="var(--ink)">
              {name.get(id)}
            </text>
            <text
              transform={`translate(${cx(i) + 4},${TOP - 8}) rotate(-50)`}
              fontSize={12}
              fontWeight={hover?.c === i ? 700 : 400}
              fill="var(--ink-2)"
            >
              {name.get(id)}
            </text>
          </g>
        ))}
        {order.map((a, r) =>
          order.map((b, c) => {
            const p = a === b ? null : get(a, b);
            const x = x0 + c * cell;
            const y = TOP + r * cell;
            return (
              <g key={`${a}-${b}`} onMouseEnter={() => setHover({ r, c })}>
                <rect
                  x={x + 1}
                  y={y + 1}
                  width={cell - 2}
                  height={cell - 2}
                  rx={3}
                  fill={a === b ? "var(--grid)" : p ? `color-mix(in oklab, var(--seq-hi) ${p.overall}%, var(--seq-lo))` : "transparent"}
                  stroke={!p && a !== b ? "var(--grid)" : "none"}
                  opacity={hover && hover.r !== r && hover.c !== c ? 0.55 : 1}
                />
                {p && showNums && (
                  <text x={x + cell / 2} y={y + cell / 2 + 4} textAnchor="middle" fontSize={11} fill={p.overall >= 55 ? "var(--on-hi)" : "var(--on-lo)"}>
                    {p.overall}
                  </text>
                )}
              </g>
            );
          }),
        )}
        {swarms
          .filter((s) => s.length > 1)
          .map((s) => {
            const idx = s.map((id) => order.indexOf(id));
            const lo = Math.min(...idx);
            const hi = Math.max(...idx);
            return (
              <rect
                key={s.join("-")}
                x={x0 + lo * cell - 1}
                y={TOP + lo * cell - 1}
                width={(hi - lo + 1) * cell + 2}
                height={(hi - lo + 1) * cell + 2}
                rx={5}
                fill="none"
                stroke="var(--ink)"
                strokeWidth={2}
                pointerEvents="none"
              />
            );
          })}
      </svg>
      {h && hover && (
        <div className="tooltip" style={{ left: `${(cx(hover.c) / W) * 100}%`, top: `${((TOP + hover.r * cell) / H) * 100}%` }}>
          <div className="t-title">
            {name.get(h.a)} &amp; {name.get(h.b)}
          </div>
          {h.p ? (
            <>
              <div className="t-row">
                Pack score <b>{h.p.overall}/100</b>
              </div>
              <div className="t-row">
                Points apart <b>{Math.round(h.p.gap)}</b>
              </div>
              {h.p.together != null && (
                <div className="t-row">
                  In sync <b>{Math.round(h.p.together * 100)}%</b>
                </div>
              )}
              <div className="t-row">
                Same tier <b>{Math.round(h.p.sameTier * 100)}%</b>
              </div>
              <div className="t-row muted">
                Days together <b>{h.p.shared}</b>
              </div>
            </>
          ) : (
            <div className="t-row muted">Not enough days together</div>
          )}
        </div>
      )}
    </div>
  );
}
