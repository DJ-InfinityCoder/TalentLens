"use client";
import { SelectField } from "@/components/ui/select";
import { AccordionSection } from "@/components/ui/accordion";
import {
  Check,
  FileText,
  LoaderCircle,
  Plus,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import { AlertDialog } from "radix-ui";
import { criterionKinds, RubricData, rubricSchema } from "@/lib/screening";
import { assessmentWeights, balanceWeights, type WeightInputs } from "@/lib/assessment-weights";
export default function Editor({
  id,
  version,
  draftRevision,
  canGenerate,
  initial,
  findings,
  description,
  closed,
}: {
  id: string;
  version: number;
  draftRevision: string;
  canGenerate: boolean;
  initial: RubricData;
  findings: { phrase: string; issue: string; suggestion: string }[];
  description: string;
  closed: boolean;
}) {
  const [r, set] = useState(initial),
    [accepted, accept] = useState<number[]>([]),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generationError, setGenerationError] = useState("");
  const [weights, setWeights] = useState<{
    values: WeightInputs;
    edited: keyof WeightInputs | null;
    previous: keyof WeightInputs | null;
  }>({
    values: { technical: String(initial.technical), impact: String(initial.impact), potential: String(initial.potential) },
    edited: null,
    previous: null,
  });
  const draft = {
    ...r,
    technical: Number(weights.values.technical),
    impact: Number(weights.values.impact),
    potential: Number(weights.values.potential),
  };

  const hasUnsavedEdits = JSON.stringify(draft) !== JSON.stringify(initial) || accepted.length > 0;

  async function generateDraft() {
    setGenerationError("");
    setGenerating(true);
    try {
      const response = await fetch(`/api/jobs/${id}/rubric/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draftRevision }),
      });
      if (!response.ok) throw new Error((await response.json()).error);
      window.location.reload();
    } catch (failure) {
      setGenerationError(failure instanceof Error ? failure.message : "Could not generate the draft.");
      setGenerating(false);
    }
  }
  function change<K extends keyof RubricData>(k: K, v: RubricData[K]) {
    set({ ...r, [k]: v });
  }
  function rule(i: number, values: Partial<RubricData["criteria"][number]>) {
    change(
      "criteria",
      r.criteria.map((c, n) => (n === i ? { ...c, ...values } : c)),
    );
  }
  const total = draft.technical + draft.impact + draft.potential;
  const invalidWeight = assessmentWeights.some((key) =>
    !Number.isInteger(draft[key]) || draft[key] < 0 || draft[key] > 100,
  );
  return (
    <form
      className="form-stack rubric-editor"
      onSubmit={async (e) => {
        e.preventDefault();
        if (closed || generating || busy) return;
        const valid = rubricSchema.safeParse(draft);
        if (!valid.success) {
          fail(valid.error.issues[0].message);
          return;
        }
        fail("");
        wait(true);
        try {
          const res = await fetch("/api/jobs/" + id + "/rubric", {
            method: "POST",
            body: JSON.stringify({ rubric: valid.data, baseVersion: version, draftRevision, accepted }),
          });
          if (!res.ok) throw Error((await res.json()).error);
          window.location.assign("/jobs/" + id + "/upload");
        } catch (e) {
          fail(String(e));
        } finally {
          wait(false);
        }
      }}
    >
      <div className="section-head rubric-toolbar">
        <div className="rubric-title">
          <h2>Screening rubric</h2>
          <span className="badge">{version ? "Version " + version : "Draft"}</span>
        </div>
        {canGenerate && (
          <AlertDialog.Root>
            <AlertDialog.Trigger asChild>
              <button type="button" className="secondary rubric-generate" disabled={busy || generating} onClick={(event) => {
                if (!hasUnsavedEdits) {
                  event.preventDefault();
                  void generateDraft();
                }
              }}>
                {generating ? <LoaderCircle className="sign-in-spinner" size={15} aria-hidden="true" /> : <Sparkles size={15} aria-hidden="true" />}
                {generating ? "Generating draft…" : "Generate with AI"}
              </button>
            </AlertDialog.Trigger>
            <AlertDialog.Portal>
              <AlertDialog.Overlay className="workspace-confirm-overlay" />
              <AlertDialog.Content className="workspace-confirm-dialog">
                <AlertDialog.Title>Replace unsaved rubric edits?</AlertDialog.Title>
                <AlertDialog.Description>
                  TalentLens will generate a new draft from the saved job description. If generation succeeds, it will replace your unsaved edits.
                </AlertDialog.Description>
                <div className="actions">
                  <AlertDialog.Cancel className="secondary">Keep editing</AlertDialog.Cancel>
                  <AlertDialog.Action type="button" className="workspace-confirm-action" onClick={generateDraft}>
                    Generate draft
                  </AlertDialog.Action>
                </div>
              </AlertDialog.Content>
            </AlertDialog.Portal>
          </AlertDialog.Root>
        )}
      </div>
      {generationError && <p role="alert">{generationError}</p>}
      <div className="rubric-layout" inert={generating} aria-busy={generating}>
        <div className="form-stack rubric-fields">
          <section className="panel pad form-stack rubric-weight-panel">
            <div className="section-head rubric-weight-heading">
              <h3>
                <SlidersHorizontal size={18} /> Assessment weights
              </h3>
              <span
                className="weight-total"
                data-valid={total === 100 && !invalidWeight}
                role="status"
              >
                {total === 100 && !invalidWeight && <Check size={15} />} {total}% allocated
              </span>
            </div>
            <div className="grid3 rubric-weights">
              {assessmentWeights.map((k) => (
                <label key={k}>
                  <span className="weight-label">{k}</span>
                  <span className="weight-input">
                    <input
                      aria-label={`${k} weight in percent`}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={100}
                      step={1}
                      required
                      value={weights.values[k]}
                      onChange={(e) => {
                        const value = e.target.value;
                        setWeights((current) => {
                          const values = { ...current.values, [k]: value };
                          if (value === "") return { ...current, values };
                          const previous = current.edited === k ? current.previous : current.edited;
                          return {
                            values: balanceWeights(values, k, previous),
                            edited: k,
                            previous,
                          };
                        });
                      }}
                      onBlur={() => setWeights((current) => {
                        if (current.values[k] !== "") return current;
                        const [first, second] = assessmentWeights.filter((weight) => weight !== k);
                        return { ...current, values: balanceWeights(current.values, first, second) };
                      })}
                    />
                    <span aria-hidden="true">%</span>
                  </span>
                </label>
              ))}
            </div>
            {invalidWeight ? (
              <small>Enter whole percentages between 0 and 100.</small>
            ) : total !== 100 && (
              <small>Enter two weights to fill the remaining percentage.</small>
            )}
          </section>
          <section className="panel pad form-stack">
            <h3>Skills and score thresholds</h3>
            <div className="grid2">
              {(["mustHave", "niceToHave"] as const).map((k) => (
                <label key={k}>
                  {k === "mustHave" ? "Required skills" : "Preferred skills"}
                  <textarea
                    rows={3}
                    key={id + k}
                    defaultValue={r[k].join(", ")}
                    placeholder="Comma-separated skills"
                    onChange={(e) =>
                      change(
                        k,
                        e.target.value
                          .split(",")
                          .map((x) => x.trim())
                          .filter(Boolean),
                      )
                    }
                  />
                </label>
              ))}
            </div>
            <div className="grid2 rubric-thresholds" role="group" aria-label="Minimum scores by recommendation">
              {(["shortlist", "hold"] as const).map((k) => (
                <label key={k}>
                  {k === "shortlist" ? "Shortlist threshold" : "Hold threshold"}
                  <span className="weight-input rubric-threshold-input">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={r[k]}
                      onChange={(e) => change(k, +e.target.value)}
                    />
                    <span aria-hidden="true">/ 100</span>
                  </span>
                </label>
              ))}
            </div>
          </section>
          <section className="panel pad form-stack">
            <div className="section-head">
              <h3>Screening criteria</h3>
              <button
                className="secondary"
                type="button"
                onClick={() =>
                  change("criteria", [
                    ...r.criteria,
                    {
                      kind: "Keywords",
                      mode: "MUST",
                      value: "",
                      scale: 10,
                      match: "any",
                      weight: 1,
                    },
                  ])
                }
              >
                <Plus size={15} /> Add criterion
              </button>
            </div>
            {!r.criteria.length && (
              <p className="rubric-empty">
                Add a criterion to screen for a role-specific requirement.
              </p>
            )}
            {r.criteria.map((c, i) => (
              <fieldset className="rule" key={i}>
                <legend>Criterion {i + 1}</legend>
                <div className="grid3">
                  <label>
                    Type
                    <SelectField label="Type" value={c.kind} onValueChange={(value) => rule(i, { kind: value as typeof c.kind })}
            options={criterionKinds.map((value) => ({ value, label: value === "Institution" ? "College or institute" : value }))} />
                  </label>
                  <label>
                    Requirement
                    <SelectField label="Requirement" value={c.mode} onValueChange={(value) => rule(i, { mode: value as typeof c.mode })}
            options={["MUST", "SHOULD", "EXCLUDE"]} />
                  </label>
                  <label>
                    Weight
                    <input
                      type="number"
                      value={c.weight}
                      onChange={(e) => rule(i, { weight: +e.target.value })}
                    />
                  </label>
                </div>
                <label>
                  {c.kind === "Institution" ? "College names or tags" : "Target value"}
                  <input
                    required
                    value={c.value}
                    placeholder={c.kind === "Institution" ? "e.g. IIT, NIT, BITS Pilani" : undefined}
                    onChange={(e) => rule(i, { value: e.target.value })}
                  />
                  {c.kind === "Institution" && (
                    <small>Separate names or tags with commas. IIT, NIT, and IIIT also match their full names.</small>
                  )}
                </label>
                {c.kind === "CGPA" && (
                  <label>
                    Scale
                    <input
                      type="number"
                      value={c.scale}
                      onChange={(e) => rule(i, { scale: +e.target.value })}
                    />
                  </label>
                )}
                {(c.kind === "Keywords" || c.kind === "Institution") && (
                  <label>
                    {c.kind === "Institution" ? "Institution match" : "Keyword match"}
                    <SelectField label={c.kind === "Institution" ? "Institution match" : "Keyword match"} value={c.match} onValueChange={(value) => rule(i, { match: value as typeof c.match })}
            options={["any", "all"]} />
                    {c.kind === "Keywords" && <small>Separate terms with commas and aliases with |.</small>}
                  </label>
                )}
                <button
                  type="button"
                  className="secondary"
                  onClick={() =>
                    change(
                      "criteria",
                      r.criteria.filter((_, n) => n !== i),
                    )
                  }
                >
                  Remove
                </button>
              </fieldset>
            ))}
          </section>
          {findings.length > 0 && (
            <section className="panel pad">
              <h3>Suggested language changes</h3>
              {findings.map((f, i) => (
                <label key={i}>
                  <span>
                    <input
                      type="checkbox"
                      onChange={(e) =>
                        accept(
                          e.target.checked
                            ? [...accepted, i]
                            : accepted.filter((n) => n !== i),
                        )
                      }
                    />{" "}
                    {f.phrase} → {f.suggestion}
                  </span>
                  <small>{f.issue}</small>
                </label>
              ))}
            </section>
          )}
        </div>
        <aside
          className="rubric-context form-stack"
          aria-label="Rubric context"
        >
          <AccordionSection className="panel pad" title="Job description" icon={<FileText size={16} aria-hidden="true" />}>
            <p className="pre">{description}</p>
          </AccordionSection>
          <section className="panel pad form-stack">
            <h3>Publish rubric</h3>
            <p>Approval saves a new version for candidate screening.</p>
            {error && <p role="alert">{error}</p>}
            <button disabled={busy || closed} aria-busy={busy}>
              {busy && <LoaderCircle className="sign-in-spinner" size={16} />}
              {closed ? "Reopen job to approve" : busy ? "Approving…" : "Approve version " + (version + 1)}
            </button>
          </section>
        </aside>
      </div>
    </form>
  );
}
