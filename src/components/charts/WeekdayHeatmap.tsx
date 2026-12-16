"use client";

import { useState } from "react";
import { WEEKDAYS } from "@/lib/krillion-format";
import { SortTh, useSort } from "../sortable";

type Cell = { avg: number | null; games: number };
type Row = { name: string; cells: Cell[]; best: number | null; pinned?: boolean };

/** Average score per weekday, one row per player. Darker = higher. The outlined cell is that player's best day. */
export default function WeekdayHeatmap({ rows }: { rows: Row[] }) {
  const [hover, setHover] = useState<{ r: number; c: number; x: number; y: number } | null>(null);
  // Column 0 is the name; 1–7 are Monday to Sunday. "Everyone" stays at the bottom.
  const { sorted, sort, toggle } = useSort(rows, (r, c) => (c === 0 ? r.name : r.cells[c - 1].avg), { pinned: (r) => !!r.pinned });
  const vals = rows.flatMap((r) => r.cells.flatMap((c) => (c.avg == null ? [] : [c.avg])));
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const t = (v: number) => (hi > lo ? (v - lo) / (hi - lo) : 0.5);

  return (
    <div className="chart">
      <div className="scroll-x">
      <table className="heat">
        <thead>
          <tr>
            <SortTh col={0} sort={sort} toggle={toggle} first="asc" title="Sort by name">
              Player
            </SortTh>
            {WEEKDAYS.map((d, i) => (
              <SortTh key={d} col={i + 1} sort={sort} toggle={toggle} className="center">
                {d}
              </SortTh>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r, ri) => (
            <tr key={r.name}>
              <td style={{ fontWeight: 550, whiteSpace: "nowrap", fontStyle: r.pinned ? "italic" : undefined }}>
                {r.name}
              </td>
              {r.cells.map((c, ci) => {
                if (c.avg == null)
                  return (
                    <td key={ci} className="cell muted">
                      –
                    </td>
                  );
                const k = t(c.avg);
                return (
                  <td
                    key={ci}
                    className={`cell${r.best === ci ? " best" : ""}`}
                    style={{
                      background: `color-mix(in oklab, var(--seq-hi) ${Math.round(k * 100)}%, var(--seq-lo))`,
                      color: k > 0.5 ? "var(--on-hi)" : "var(--on-lo)",
                    }}
                    onMouseEnter={(e) => {
                      const box = e.currentTarget.getBoundingClientRect();
                      const host = e.currentTarget.closest(".chart")!.getBoundingClientRect();
                      setHover({ r: ri, c: ci, x: box.left - host.left + box.width / 2, y: box.top - host.top });
                    }}
                    onMouseLeave={() => setHover(null)}
                  >
                    {Math.round(c.avg)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      {hover && (
        <div className="tooltip" style={{ left: hover.x, top: hover.y }}>
          <div className="t-title">
            {sorted[hover.r].name} · {WEEKDAYS[hover.c]}
          </div>
          <div className="t-row">
            Average <b>{Math.round(sorted[hover.r].cells[hover.c].avg!)}</b>
          </div>
          <div className="t-row">
            Dives <b>{sorted[hover.r].cells[hover.c].games}</b>
          </div>
        </div>
      )}
    </div>
  );
}
