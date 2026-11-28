"use client";
import { useState } from "react";
import type { Result } from "@/lib/results";
import { candidateLabel } from "@/lib/student-details";
import "./compare.css";

const limit = 3;
const colors = ["var(--accent)", "light-dark(#5478af, #92b6ef)", "light-dark(#16786b, #63c7b6)"];
const measures = [
  ["score", "Overall score"],
  ["technical", "Technical"],
  ["impact", "Impact"],
  ["potential", "Potential"],
  ["tier", "Recommendation"],
  ["flags", "Review flags"],
  ["decision", "Recruiter decision"],
] as const;

function readable(value: string | number | null) {
  if (typeof value === "number") return value;
  return value ? value.charAt(0) + value.slice(1).toLowerCase().replaceAll("_", " ") : "—";
}

export default function Compare({
  rows,
  initial,
}: {
  rows: Result[];
  initial: string[];
}) {
  const [ids, setIds] = useState(() =>
    rows.filter((row) => initial.includes(row.id)).slice(0, limit).map((row) => row.id),
  );
  const selected = rows.filter((r) => ids.includes(r.id));
  const pt = (i: number, v: number) =>
    [
      160 + Math.sin((i * Math.PI * 2) / 3) * v,
      142 - Math.cos((i * Math.PI * 2) / 3) * v,
    ].join(",");
  return (
    <div className="form-stack">
      <section className="panel pad form-stack">
        <header className="section-head compare-header">
          <div>
            <h2>Compare candidates</h2>
            <p id="compare-guidance">Select two or three candidates to compare their screening results.</p>
          </div>
          <div className="compare-selection">
            <span role="status" className="badge">{selected.length} of {limit} selected</span>
            {selected.length > 0 && (
              <button type="button" className="secondary compare-clear" onClick={() => setIds([])}>Clear</button>
            )}
          </div>
        </header>
        {rows.length ? (
          <fieldset className="compare-picker" aria-label="Candidates to compare" aria-describedby="compare-guidance">
            {rows.map((row) => {
              const checked = ids.includes(row.id);
              const identity = candidateLabel(row.displayId, row.student?.name);
              return (
                <label key={row.id} className="compare-option" data-selected={checked}>
                  <input
                    type="checkbox"
                    aria-label={identity}
                    checked={checked}
                    disabled={!checked && selected.length >= limit}
                    onChange={(event) => {
                      const nextChecked = event.currentTarget.checked;
                      setIds((current) => nextChecked
                        ? [...current, row.id].slice(0, limit)
                        : current.filter((id) => id !== row.id));
                    }}
                  />
                  <span className="compare-option-name">
                    <strong>{identity}</strong>
                    <small>{readable(row.status)}</small>
                  </span>
                  {row.score !== null && (
                    <span className="compare-option-score">{row.score}<small> / 100</small></span>
                  )}
                </label>
              );
            })}
          </fieldset>
        ) : <p className="compare-empty">Candidates will appear here after intake.</p>}
      </section>
      {selected.length >= 2 && (
        <section className="panel pad form-stack">
          <h3>Screening comparison</h3>
          <div className="compare-legend">
            {selected.map((row, index) => (
              <span key={row.id}>
                <i style={{ background: colors[index] }} aria-hidden="true" />
                {candidateLabel(row.displayId, row.student?.name)}
                {(row.technical === null || row.impact === null || row.potential === null) && <small>Awaiting scores</small>}
              </span>
            ))}
          </div>
          <svg
            viewBox="0 0 320 250"
            width="100%"
            height="250"
            role="img"
            aria-label="Technical, impact and potential scores"
          >
            {[25, 50, 75, 100].map((v) => (
              <polygon
                key={v}
                points={[0, 1, 2].map((i) => pt(i, v)).join(" ")}
                fill="none"
                stroke="var(--line)"
              />
            ))}
            {selected.map((r, n) => r.technical !== null && r.impact !== null && r.potential !== null && (
              <polygon
                key={r.id}
                points={[r.technical, r.impact, r.potential]
                  .map((v, i) => pt(i, v))
                  .join(" ")}
                fill={colors[n]}
                fillOpacity=".08"
                stroke={colors[n]}
                strokeWidth="2"
              />
            ))}
            <g fill="currentColor" fontSize="12" textAnchor="middle">
              <text x="160" y="27">
                Technical
              </text>
              <text x="266" y="210">
                Impact
              </text>
              <text x="50" y="210">
                Potential
              </text>
            </g>
          </svg>
          <div className="scroll compare-table" tabIndex={0} role="region" aria-label="Candidate comparison scores">
            <table>
              <thead>
                <tr>
                  <th scope="col">Measure</th>
                  {selected.map((r, n) => (
                    <th scope="col" style={{ color: colors[n] }} key={r.id}>
                      {candidateLabel(r.displayId, r.student?.name)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {measures.map(([k, label]) => (
                  <tr key={k}>
                    <th scope="row">{label}</th>
                    {selected.map((r) => (
                      <td key={r.id}>{readable(r[k])}</td>
                    ))}
                  </tr>
                ))}
                {[
                  ...new Set(
                    selected.flatMap((r) => r.checks.map((c) => c.rule)),
                  ),
                ].map((k) => (
                  <tr key={k}>
                    <th scope="row">{k}</th>
                    {selected.map((r) => (
                      <td key={r.id}>
                        {r.checks.find((c) => c.rule === k)?.status ?? "—"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
