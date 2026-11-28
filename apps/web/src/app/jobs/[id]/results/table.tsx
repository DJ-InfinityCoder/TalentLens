"use client";
import { SelectField } from "@/components/ui/select";
import { useState } from "react";
import { saveDecision } from "@/app/jobs/decisions";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Result } from "@/lib/results";
import { candidateLabel } from "@/lib/student-details";
import { ArrowUpRight, Download, Flag } from "lucide-react";

const labels: Record<string, string> = {
  SHORTLIST: "Shortlist", HOLD: "Hold", REJECT: "Reject",
  SHORTLISTED: "Shortlisted", ON_HOLD: "On hold", REJECTED: "Rejected", PENDING: "Pending",
};
export default function Table({ id, rows }: { id: string; rows: Result[] }) {
  const [tier, setTier] = useState(""),
    [min, setMin] = useState(0),
    [max, setMax] = useState(100),
    [flags, flag] = useState(false),
    [criterion, filter] = useState(""),
    [status, outcome] = useState(""),
    [selected, select] = useState<string[]>([]),
    [message, report] = useState("");
  const router = useRouter();
  const shown = rows.filter(
    (r) =>
      (!tier || r.tier === tier) &&
      (r.score === null
        ? min === 0 && max === 100
        : r.score >= min && r.score <= max) &&
      (!flags || r.flags > 0) &&
      (!(criterion || status) ||
        r.checks.some(
          (c) =>
            (!criterion || c.rule === criterion) &&
            (!status || status === c.status),
        )),
  );
  const active = selected.filter((s) => shown.some((r) => r.id === s));
  const base = "/jobs/" + id;
  async function decision(value: string) {
    if (
      !confirm(
        "Set " + active.length + " candidate decisions to " + value + "?",
      )
    )
      return;
    try {
      await saveDecision(id, {
        ids: active,
        decision: value,
        note: "Bulk review",
      });
      select([]);
      router.refresh();
    } catch {
      report("Decision could not be saved.");
    }
  }
  async function download(format: string) {
    const r = await fetch("/api" + base + "/export", {
      method: "POST",
      body: JSON.stringify({ format, ids: shown.map((r) => r.id) }),
    });
    if (!r.ok) {
      report("Export failed.");
      return;
    }
    const url = URL.createObjectURL(await r.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = "talentlens-results." + format;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <div className="form-stack candidate-review">
      <div className="section-head">
        <div className="candidate-review-heading">
          <h2>Candidate review</h2>
          <small>{shown.length === rows.length ? `${rows.length} candidates` : `${shown.length} of ${rows.length} candidates`}</small>
        </div>
        <div className="actions">
          <button className="secondary" onClick={() => download("csv")}>
            <Download size={14} aria-hidden="true" /> Export CSV
          </button>
          <button className="secondary" onClick={() => download("pdf")}>
            Export PDF
          </button>
        </div>
      </div>
      <div className="panel filters candidate-review-filters">
        <label>
          Recommendation
          <SelectField label="Recommendation" value={tier} onValueChange={setTier}
            options={[{ value: "", label: "All tiers" }, "SHORTLIST", "HOLD", "REJECT"]} />
        </label>
        <label>
          Min score
          <input
            type="number"
            min="0"
            max="100"
            value={min}
            onChange={(e) => setMin(+e.target.value)}
          />
        </label>
        <label>
          Max score
          <input
            type="number"
            min="0"
            max="100"
            value={max}
            onChange={(e) => setMax(+e.target.value)}
          />
        </label>
        <label>
          Criterion
          <SelectField label="Criterion" value={criterion} onValueChange={filter}
            options={[{ value: "", label: "Any criterion" }, ...new Set(rows.flatMap((row) => row.checks.map((check) => check.rule).filter(Boolean)))]} />
        </label>
        <label>
          Outcome
          <SelectField label="Outcome" value={status} onValueChange={outcome}
            options={[{ value: "", label: "Any outcome" }, "pass", "fail", "not found"]} />
        </label>
        <label className="candidate-review-flag-filter">
            <input
              type="checkbox"
              checked={flags}
              onChange={(e) => flag(e.target.checked)}
            />
            Flagged only
        </label>
      </div>
      {!!active.length && (
        <div className="actions">
          <b>{active.length} selected</b>
          {["SHORTLISTED", "ON_HOLD", "REJECTED"].map((x) => (
            <button className="secondary" key={x} onClick={() => decision(x)}>
              {x.replace("_", " ")}
            </button>
          ))}
          {active.length >= 2 && active.length <= 3 && (
            <Link
              className="btn"
              href={base + "/compare?ids=" + active.join(",")}
            >
              Compare
            </Link>
          )}
        </div>
      )}
      <div className="panel scroll candidate-review-table" tabIndex={0} role="region" aria-label="Candidate results">
        <table>
          <thead>
            <tr>
              {[
                "Select",
                "#",
                "Candidate",
                "Roll no.",
                "College",
                "Score",
                "Recommendation",
                "Criteria",
                "Status",
                "Decision",
              ].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const identity = candidateLabel(r.displayId, r.student?.name);
              const counts = r.checks.reduce((summary, check) => {
                if (check.status === "pass") summary.pass++;
                else if (check.status === "fail") summary.fail++;
                else summary.missing++;
                return summary;
              }, { pass: 0, fail: 0, missing: 0 });
              return (
              <tr key={r.id} data-selected={active.includes(r.id)}>
                <td>
                  <input
                    aria-label={"Select " + identity}
                    type="checkbox"
                    checked={active.includes(r.id)}
                    onChange={(e) =>
                      select(
                        e.target.checked
                          ? [...selected, r.id]
                          : selected.filter((i) => i !== r.id),
                      )
                    }
                  />
                </td>
                <td>{rows.indexOf(r) + 1}</td>
                <td>
                  <Link className="candidate-result-link" href={base + "/candidates/" + r.id}>
                    <span>{identity}</span> <ArrowUpRight size={13} aria-hidden="true" />
                  </Link>
                  {r.flags > 0 && <small className="candidate-result-flags"><Flag size={11} aria-hidden="true" /> {r.flags} {r.flags === 1 ? "flag" : "flags"}</small>}
                </td>
                <td><span className="candidate-student-detail">{r.student?.roll ?? "—"}</span></td>
                <td><span className="candidate-student-detail">{r.student?.college ?? "—"}</span></td>
                <td>
                  <strong>{r.score ?? "—"}</strong>
                  {r.score !== null && (
                    <small className="candidate-score-detail" aria-label={`Technical ${r.technical}, Impact ${r.impact}, Potential ${r.potential}`}>
                      T {r.technical ?? "—"} · I {r.impact ?? "—"} · P {r.potential ?? "—"}
                    </small>
                  )}
                </td>
                <td>
                  {r.tier === "—" ? <span className="candidate-result-muted">—</span> : <span className={"badge " + r.tier}>{labels[r.tier] ?? r.tier}</span>}
                </td>
                <td>
                  {r.checks.length ? (
                    <div className="candidate-criteria-summary">
                      {counts.pass > 0 && <span data-outcome="pass">{counts.pass} passed</span>}
                      {counts.fail > 0 && <span data-outcome="fail">{counts.fail} failed</span>}
                      {counts.missing > 0 && <span data-outcome="missing">{counts.missing} not found</span>}
                    </div>
                  ) : <span className="candidate-result-muted">—</span>}
                </td>
                <td><span className="candidate-result-status">{r.status.toLowerCase().replaceAll("_", " ")}</span></td>
                <td>{labels[r.decision] ?? r.decision}</td>
              </tr>
              );
            })}
          </tbody>
        </table>
        {!shown.length && (
          <p className="empty">No candidates match this view.</p>
        )}
      </div>
      {message && <p role="alert">{message}</p>}
    </div>
  );
}
