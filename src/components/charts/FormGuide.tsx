"use client";

import { useState } from "react";
import { dateFor, formatDate } from "@/lib/krillion-format";
import { FORM_DAYS, formWeight, type Form } from "@/lib/stats";
import { seriesColor } from "./colors";
import { SortTh, useSort } from "../sortable";

type Row = { id: number; name: string; slot: number | null; form: Form; rel: { day: number; diff: number }[] };

const signed = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(Math.round(v))}`;
/** Points against Krillion's average at which a square reaches full colour. */
const FULL = 150;

/**
 * Like a football form guide: one square per day for the past two weeks, green above Krillion's
 * average and red below (the same colours as ▲ and ▼ elsewhere), stronger the further off. The header bars show how much each day counts.
 */
export default function FormGuide({ rows, today }: { rows: Row[]; today: number }) {
  const [hover, setHover] = useState<{ r: number; day: number; x: number; y: number } | null>(null);
  const { sorted, sort, toggle } = useSort(rows, (r, c) => (c === 0 ? r.name : c === 1 ? r.form.value : r.form.vsUsual));
  const days = Array.from({ length: FORM_DAYS }, (_, i) => today - FORM_DAYS + 1 + i);
  const hRow = hover && sorted[hover.r];
  const hDive = hRow && hRow.rel.find((r) => r.day === hover.day);

  return (
    <div className="chart">
      <div className="legend form-legend">
        <span>
          <span className="muted">−{FULL}</span>
          <span className="form-scale" aria-hidden />
          <span className="muted">+{FULL}</span>
          <span>points vs Krillion&apos;s average that day</span>
        </span>
        <span>
          <span className="sq none legend-sq" /> no dive
        </span>
        <span>
          <span className="weight-swatch" /> how much the day counts
        </span>
      </div>
      <div className="scroll-x">
        <table className="form-guide">
          <thead>
            <tr>
              <SortTh col={0} sort={sort} toggle={toggle} first="asc">
                Player
              </SortTh>
              <SortTh col={1} sort={sort} toggle={toggle} className="num">
                Form
              </SortTh>
              <th className="weights" aria-label="How much each day counts">
                <div className="squares">
                  {days.map((d) => (
                    <span key={d} className="weight" title={`${Math.round(formWeight(today - d) * 100)}%`}>
                      <span style={{ height: `${formWeight(today - d) * 100}%` }} />
                    </span>
                  ))}
                </div>
                <div className="weights-label">
                  <span>2 weeks ago</span>
                  <span>today</span>
                </div>
              </th>
              <SortTh col={2} sort={sort} toggle={toggle} className="num usual">
                vs usual
              </SortTh>
            </tr>
          </thead>
          <tbody>
            {sorted.map((r, ri) => {
              const byDay = new Map(r.rel.map((x) => [x.day, x.diff]));
              return (
                <tr key={r.id}>
                  <td>
                    <span className="who">
                      <span className="dot" style={{ background: seriesColor(r.slot) }} />
                      {r.name}
                    </span>
                  </td>
                  <td className={`num ${r.form.value >= 0 ? "delta-up" : "delta-down"}`}>
                    <b>{signed(r.form.value)}</b>
                  </td>
                  <td>
                    <div className="squares">
                      {days.map((d) => {
                        const v = byDay.get(d);
                        const k = v == null ? 0 : Math.min(1, Math.abs(v) / FULL);
                        return (
                          <span
                            key={d}
                            className={`sq${v == null ? " none" : ""}`}
                            style={v == null ? undefined : { background: `color-mix(in oklab, var(${v >= 0 ? "--good" : "--bad"}) ${Math.round(15 + k * 85)}%, var(--div-mid))` }}
                            onMouseEnter={(e) => {
                              const box = e.currentTarget.getBoundingClientRect();
                              const host = e.currentTarget.closest(".chart")!.getBoundingClientRect();
                              setHover({ r: ri, day: d, x: box.left - host.left + box.width / 2, y: box.top - host.top });
                            }}
                            onMouseLeave={() => setHover(null)}
                          />
                        );
                      })}
                    </div>
                  </td>
                  <td className="num usual">
                    {r.form.vsUsual >= 20 ? "🔥 " : r.form.vsUsual <= -20 ? "🧊 " : ""}
                    {signed(r.form.vsUsual)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {hover && hRow && (
        <div className="tooltip" style={{ left: hover.x, top: hover.y }}>
          <div className="t-title">
            {hRow.name} · {formatDate(dateFor(hover.day))}
          </div>
          {hDive ? (
            <div className="t-row">
              vs Krillion avg <b>{signed(hDive.diff)}</b>
            </div>
          ) : (
            <div className="t-row muted">No dive counted</div>
          )}
          <div className="t-row muted">
            Counts <b>{Math.round(formWeight(today - hover.day) * 100)}%</b>
          </div>
        </div>
      )}
    </div>
  );
}
