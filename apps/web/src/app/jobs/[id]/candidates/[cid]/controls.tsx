"use client";
import { SelectField } from "@/components/ui/select";
import { saveDecision } from "@/app/jobs/decisions";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { Mail, RotateCw, ScanSearch, Trash2 } from "lucide-react";

const decisionOptions = [
  { value: "PENDING", label: "Pending" },
  { value: "SHORTLISTED", label: "Shortlisted" },
  { value: "ON_HOLD", label: "On hold" },
  { value: "REJECTED", label: "Rejected" },
];
export default function Controls({
  id,
  cid,
  title,
  display,
  decision,
  note,
  closed,
}: {
  id: string;
  cid: string;
  title: string;
  display: string;
  decision: string;
  note: string;
  closed: boolean;
}) {
  const [value, set] = useState(decision),
    [memo, edit] = useState(note),
    [status, report] = useState(""),
    [busy, wait] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  async function save(action: string) {
    if (
      (action === "delete" ||
        (action === "decision" && value === "REJECTED")) &&
      !confirm(
        action === "delete"
          ? "Delete this candidate and original file?"
          : "Confirm recruiter rejection?",
      )
    )
      return;
    wait(true);
    try {
      if (action === "decision") {
        await saveDecision(id, { ids: [cid], decision: value, note: memo });
      } else {
        const r = await fetch("/api/jobs/" + id + "/candidates", {
          method: "POST",
          body: JSON.stringify({ action, id: cid }),
        });
        if (!r.ok) throw Error((await r.json()).error);
      }
      report("Saved");
      if (action === "delete") router.push("/jobs/" + id + "/results");
      router.refresh();
    } catch (e) {
      report(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <section className="panel pad form-stack report-card report-decision">
      <h3>Recruiter decision</h3>
      <div className="report-decision-fields">
        <label>
          Decision
          <SelectField label="Decision" value={value} onValueChange={set} options={decisionOptions} />
        </label>
        <label>
          Decision note
          <textarea
            value={memo}
            onChange={(event) => edit(event.target.value)}
            maxLength={3000}
          />
        </label>
      </div>
      <div className="actions report-decision-actions">
        <button disabled={busy} onClick={() => save("decision")}>
          Save decision
        </button>
        <button
          className="secondary"
          onClick={() => dialog.current?.showModal()}
        >
          <Mail size={15} aria-hidden="true" />
          Draft invite email
        </button>
        <small role="status">{status}</small>
      </div>
      <div className="report-decision-tools">
        <button
          disabled={busy || closed}
          className="secondary"
          onClick={() => save("fairness")}
        >
          <ScanSearch size={15} aria-hidden="true" />
          Run sensitivity review
        </button>
        <button
          disabled={busy || closed}
          className="secondary"
          onClick={() => save("retry")}
        >
          <RotateCw size={15} aria-hidden="true" />
          Re-evaluate
        </button>
        <button
          disabled={busy}
          className="secondary report-delete"
          onClick={() => save("delete")}
        >
          <Trash2 size={15} aria-hidden="true" />
          Delete candidate
        </button>
      </div>
      <dialog ref={dialog} className="report-invite" aria-labelledby="report-invite-title">
        <h3 id="report-invite-title">Interview invitation · {display}</h3>
        <label>
          Email draft
          <textarea
            rows={8}
            defaultValue={
              "Subject: Interview for " +
              title +
              "\n\nHello,\n\nThank you for your interest in the " +
              title +
              " position. We would like to discuss your experience. Please share a few times that work for you.\n\nBest,\nThe recruiting team"
            }
          />
        </label>
        <button className="secondary" onClick={() => dialog.current?.close()}>Close draft</button>
      </dialog>
    </section>
  );
}
