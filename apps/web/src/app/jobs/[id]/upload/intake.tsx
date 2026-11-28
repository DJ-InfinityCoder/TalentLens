"use client";
import { SelectField } from "@/components/ui/select";
import { AccordionSection } from "@/components/ui/accordion";
import { Trace, TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace";
import { useRef, useState } from "react";
import useSWR from "swr";
import { useDropzone } from "react-dropzone";
import { CircleCheck, Circle, CircleAlert, Columns3, LoaderCircle, RotateCw, UploadCloud } from "lucide-react";
import { driveId } from "@/lib/screening";
import { detectSheetMapping, type SheetRow } from "@/lib/sheet-mapping";
import { candidateLabel } from "@/lib/student-details";
type Candidate = {
  id: string;
  displayId: string;
  name?: string | null;
  runId: string | null;
  status: string;
  stage: string | null;
  errorMessage: string | null;
};
const steps = [
  ["UPLOADED", "Receive resume"],
  ["VALIDATING", "Validate source"],
  ["PARSING", "Read document"],
  ["REDACTING", "Redact and check integrity"],
  ["FILTERING", "Check rubric criteria"],
  ["EVALUATING", "Review evidence"],
] as const;

function CandidateTrace({ candidate, retry }: { candidate: Candidate; retry: () => Promise<void> }) {
  const [retrying, setRetrying] = useState(false);
  const { displayId, status, stage, errorMessage } = candidate;
  const identity = candidateLabel(displayId, candidate.name);
  const terminal = ["FAILED", "QUARANTINED", "COMPLETE"].includes(status);
  const queued = stage === "Queued" && !terminal;
  const summary = errorMessage ?? stage ?? "Resume received";
  const current = queued ? 0 : steps.findIndex(([key]) => key === status);
  const Icon = status === "COMPLETE" ? CircleCheck : terminal ? CircleAlert : queued ? Circle : LoaderCircle;
  return (
    <TraceCollapsible key={terminal ? "finished" : "running"} defaultOpen={!terminal}>
      <div className="pipeline-row-header">
      <TraceCollapsibleTrigger className="secondary">
        <TraceLine>
          <span className="pipeline-icon" data-status={status}><Icon size={16} aria-hidden="true" className={!terminal && !queued ? "motion-safe:animate-spin" : ""} /></span>
          <strong className="pipeline-candidate-label">{identity}</strong>
          <small className="grow">{summary}</small>
          <span className="pipeline-status" data-status={status}>{status}</span>
        </TraceLine>
      </TraceCollapsibleTrigger>
      {status === "FAILED" && <button type="button" className="secondary pipeline-retry"
        aria-label={`Retry evaluation for ${identity}`} disabled={retrying}
        onClick={async () => {
          setRetrying(true);
          try { await retry(); } finally { setRetrying(false); }
        }}>
        <RotateCw size={12} aria-hidden="true" />{retrying ? "Retrying…" : "Retry"}
      </button>}
      </div>
      <TraceCollapsibleContent className="pipeline-details">
        <Trace aria-label={identity + " evaluation steps"}>
        {status === "FAILED" ? (
          <TraceLine status="error"><TraceIcon><CircleAlert /></TraceIcon><TraceTitle>Evaluation stopped</TraceTitle></TraceLine>
        ) : (
            steps.map(([key, label], index) => {
              const done = status === "COMPLETE" || index < current || (status === "QUARANTINED" && index < 3);
              const active = index === current && !terminal;
              const stopped = status === "QUARANTINED" && key === "REDACTING";
              const state = done ? "Done" : stopped ? "Review required" : active ? (queued ? "Queued" : "In progress") : terminal ? "Skipped" : "Waiting";
              const running = active && !queued;
              const Marker = done ? CircleCheck : stopped ? CircleAlert : running ? LoaderCircle : Circle;
              return <TraceLine key={key} status={done ? "done" : stopped ? "error" : running ? "running" : "pending"} aria-current={active ? "step" : undefined}>
                <TraceIcon><Marker className={running ? "motion-safe:animate-spin" : undefined} /></TraceIcon>
                <TraceTitle>{label}</TraceTitle><small>{state}</small>
              </TraceLine>;
            })
        )}
        </Trace>
      </TraceCollapsibleContent>
    </TraceCollapsible>
  );
}
async function loadSheet(file: File) {
  if (file.size > 10 * 1024 * 1024) throw Error("Maximum sheet size is 10 MB.");
  let rows: SheetRow[] = [];
  if (file.name.toLowerCase().endsWith(".csv")) {
    const { default: papa } = await import("papaparse");
    rows = papa.parse<string[]>(await file.text()).data
      .map((cells, index) => ({ cells, number: index + 1 }))
      .filter(({ cells }) => cells.some((cell) => cell.trim()));
  } else {
    const { Workbook } = await import("exceljs");
    const book = new Workbook();
    await book.xlsx.load(await file.arrayBuffer());
    const sheet = book.worksheets[0];
    if (!sheet || sheet.rowCount > 501 || sheet.columnCount > 100)
      throw Error("Use up to 500 rows and 100 columns.");
    sheet.eachRow((row, number) => {
      const cells: string[] = [];
      row.eachCell({ includeEmpty: true }, (c, i) => {
        cells[i - 1] = c.hyperlink || c.text;
      });
      rows.push({ cells, number });
    });
  }
  if (rows.length < 2 || rows.length > 501)
    throw Error("Include a header and 1–500 data rows.");
  if (rows.some(({ cells }) => cells.length > 100))
    throw Error("Use up to 100 columns.");
  return rows;
}
export default function Intake({ id }: { id: string }) {
  const api = "/api/jobs/" + id;
  const [tab, setTab] = useState("files"),
    [busy, wait] = useState(false),
    [logs, log] = useState<string[]>([]),
    [transfer, setTransfer] = useState(""),
    [rows, setRows] = useState<SheetRow[]>([]),
    [header, setHeader] = useState(0),
    [link, setLink] = useState(-1),
    [cgpa, setCgpa] = useState(-1),
    [cgpaScale, setCgpaScale] = useState("10"),
    [extra, setExtra] = useState<number[]>([]),
    [failed, setFailed] = useState<number[]>([]),
    [received, setReceived] = useState<number[]>([]);
  const headers = Array.from({ length: Math.max(0, ...rows.map(({ cells }) => cells.length)) },
    (_, index) => rows[header].cells[index]?.trim() || `Column ${index + 1}`);
  const previewRows = rows.slice(header + 1).map(({ number, cells }) => {
    const url = cells[link]?.trim() ?? "";
    return { number, cells, url, valid: Boolean(driveId(url)) };
  });
  const readyRows = previewRows.filter((row) => row.valid && !received.includes(row.number));
  const invalidCount = previewRows.filter((row) => !row.valid).length;
  const pendingRows = failed.length ? readyRows.filter((row) => failed.includes(row.number)) : readyRows;
  const { data: candidates = [], error, mutate } = useSWR<Candidate[]>(
    api + "/candidates",
    async (url: string) => {
      const r = await fetch(url, { cache: "no-store" });
      if (!r.ok) throw Error();
      return r.json();
    },
    { refreshInterval: 2000 },
  );
  async function files(list: File[]) {
    wait(true);
    log([]);
    try {
      for (const file of list) {
        try {
          await new Promise<void>((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open("POST", api + "/intake");
            xhr.responseType = "json";
            xhr.upload.onprogress = (e) =>
              setTransfer(
                file.name +
                  " · " +
                  (e.lengthComputable
                    ? Math.round((100 * e.loaded) / e.total) + "%"
                    : "uploading"),
              );
            xhr.onload = () =>
              xhr.status >= 200 && xhr.status < 300
                ? resolve()
                : reject(Error(xhr.response?.error ?? "Upload failed"));
            xhr.onerror = () => reject(Error("Connection interrupted"));
            const form = new FormData();
            form.set("file", file);
            xhr.send(form);
          });
          log((l) => [...l, file.name + " · received"]);
        } catch (e) {
          log((l) => [...l, file.name + " · " + String(e)]);
        }
      }
    } finally {
      wait(false);
      setTransfer("");
    }
  }
  const picker = useRef<HTMLInputElement>(null);
  const drop = useDropzone({
    disabled: busy,
    noClick: true,
    noKeyboard: true,
    onDrop: (accepted) => void files(accepted),
    maxSize: 10485760,
    accept: {
      "application/pdf": [".pdf"],
      "application/zip": [".zip"],
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
        [".docx"],
    },
    onDropRejected: () => log(["Select a PDF, DOCX or ZIP under 10 MB."]),
  });
  async function preview(file: File) {
    try {
      const data = await loadSheet(file);
      const mapping = detectSheetMapping(data);
      setRows(data);
      setHeader(mapping.header);
      setLink(mapping.link);
      setCgpa(data[mapping.header].cells.findIndex((v) => /cgpa/i.test(v)));
      setExtra([]);
      setFailed([]);
      setReceived([]);
      log([]);
    } catch (e) {
      log([String(e)]);
      setRows([]);
    }
  }
  async function importSheet() {
    wait(true);
    log([]);
    const failures: number[] = [];
    for (const { number, cells, url } of pendingRows) {
      try {
        const sheetData = Object.fromEntries(
          extra.filter((n) => n !== link && n !== cgpa).map((n) => [headers[n], cells[n] ?? ""]),
        );
        if (cgpa >= 0) {
          sheetData.cgpa = cells[cgpa] ?? "";
          sheetData.cgpaScale = cgpaScale;
        }
        const res = await fetch(api + "/intake", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            url,
            name: "Sheet row " + number,
            sheetData,
          }),
        });
        if (!res.ok) throw Error((await res.json()).error);
        setReceived((current) => [...current, number]);
      } catch (e) {
        failures.push(number);
        log((l) => [...l, "Row " + number + " · " + String(e)]);
      }
    }
    setFailed(failures);
    wait(false);
  }
  return (
    <div className="form-stack">
      <h2>Candidate intake</h2>
      <section className="panel pad form-stack intake-panel">
        <div className="actions intake-source-picker" role="group" aria-label="Resume source">
          {["files", "sheet"].map((t) => (
            <button
              key={t}
              disabled={busy}
              aria-pressed={t === tab}
              className={t === tab ? "" : "secondary"}
              onClick={() => setTab(t)}
            >
              {t === "files" ? "Resume files" : "Spreadsheet import"}
            </button>
          ))}
        </div>
        {tab === "files" ? (
          <div className="drop" {...drop.getRootProps()}>
            <input
              hidden
              ref={picker}
              type="file"
              multiple
              accept=".pdf,.docx,.zip"
              onChange={(event) => {
                const selected = Array.from(event.currentTarget.files ?? []);
                event.currentTarget.value = "";
                if (selected.length) void files(selected);
              }}
            />
            <UploadCloud />
            <h3>
              {drop.isDragActive ? "Release to upload" : "Drop resumes here"}
            </h3>
            <small>PDF, DOCX or ZIP · 10 MB per file</small>
            <button disabled={busy} onClick={() => picker.current?.click()}>
              Browse files
            </button>
          </div>
        ) : (
          <>
            <label className="intake-file-field">
              Drive link sheet
              <input
                type="file"
                disabled={busy}
                accept=".csv,.xlsx"
                onChange={(e) => {
                  if (e.target.files?.[0]) void preview(e.target.files[0]);
                }}
              />
            </label>
            {rows.length > 0 && (
              <>
                <div className="intake-mapping">
                  <label>
                    Header row
                    <SelectField label="Header row" value={String(header)} disabled={busy} onValueChange={(value) => {
                      const index = Number(value);
                      setHeader(index);
                      setCgpa(rows[index].cells.findIndex((cell) => /cgpa/i.test(cell)));
                      setExtra([]);
                      setFailed([]);
                    }} options={rows.slice(0, -1).map(({ number, cells }, i) => ({
                      value: String(i), label: `Row ${number} · ${cells.filter(Boolean).slice(0, 3).join(", ").slice(0, 90)}`,
                    }))} />
                  </label>
                  <label>
                    Drive link column
                    <SelectField label="Drive link column" value={String(link)} disabled={busy}
                      onValueChange={(value) => { setLink(Number(value)); setFailed([]); }}
                      options={[{ value: "-1", label: "Choose a column" }, ...headers.map((label, i) => ({ value: String(i), label }))]} />
                  </label>
                  <label>
                    Reported CGPA column
                    <SelectField label="Reported CGPA column" value={String(cgpa)} disabled={busy}
                      onValueChange={(value) => setCgpa(Number(value))}
                      options={[{ value: "-1", label: "Skip" }, ...headers.map((label, i) => ({ value: String(i), label }))]} />
                  </label>
                  {cgpa >= 0 && (
                    <label>
                      Reported CGPA scale
                      <SelectField label="Reported CGPA scale" value={cgpaScale} disabled={busy}
                        onValueChange={setCgpaScale} options={["4", "5", "7", "10", "100"]} />
                    </label>
                  )}
                </div>
                <AccordionSection title="Additional source columns" icon={<Columns3 size={16} aria-hidden="true" />}>
                  <small>Selected fields are saved for review. Redacted, job-related values can also inform screening.</small>
                  <div className="intake-extra-columns">
                  {headers.map(
                    (v, i) =>
                      i !== link &&
                      i !== cgpa && (
                        <label key={i}>
                            <input
                              type="checkbox"
                              disabled={busy}
                              checked={extra.includes(i)}
                              onChange={(e) =>
                                setExtra(
                                  e.target.checked
                                    ? [...extra, i]
                                    : extra.filter((n) => n !== i),
                                )
                              }
                            />
                            <span>{v}</span>
                        </label>
                      ),
                  )}
                  </div>
                </AccordionSection>
                <div className="intake-sheet-preview">
                  <div className="intake-preview-heading">
                    <h3>Import preview</h3>
                    <small>{readyRows.length} ready · {invalidCount} invalid · {received.length} received</small>
                  </div>
                  <div className="intake-preview-scroll" tabIndex={0} role="region" aria-label="Spreadsheet rows">
                    <table>
                      <thead><tr><th>Row</th><th>Status</th><th>Resume source</th></tr></thead>
                      <tbody>
                        {previewRows.map(({ number, valid, url }) => (
                          <tr key={number}>
                            <td>{number}</td>
                            <td><span className="badge" data-intake-valid={valid}>
                              {received.includes(number) ? "Received" : valid ? "Ready" : url ? "Invalid link" : "No link"}
                            </span></td>
                            <td><span className="intake-source-value" title={url}>{url || "—"}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                <div className="intake-import-actions">
                  {invalidCount > 0 && <small>Rows without a valid Google Drive link will be skipped.</small>}
                  <button disabled={busy || !pendingRows.length} onClick={importSheet}>
                    {failed.length ? "Retry failed rows" : `Import ${pendingRows.length} ${pendingRows.length === 1 ? "row" : "rows"}`}
                  </button>
                </div>
              </>
            )}
          </>
        )}
        {busy && <p role="status">{transfer || "Importing…"}</p>}
        {!!logs.length && (
          <div className="preview" aria-live="polite">
            {logs.map((v, i) => (
              <p key={i}>{v}</p>
            ))}
          </div>
        )}
      </section>
      <section className="panel agent-trace pipeline-trace">
        <header className="section-head">
          <h3>Pipeline activity</h3>
          <span className="badge">{candidates.length} candidates</span>
        </header>
        {error && <p role="status">Reconnecting…</p>}
        {!candidates.length && (
          <p className="empty">Uploaded resumes will appear here.</p>
        )}
        <Trace aria-label="Candidate evaluations">
          {candidates.map((c) => (
            <CandidateTrace key={c.runId ?? c.id} candidate={c} retry={async () => {
              try {
              const res = await fetch(api + "/candidates", {
                method: "POST",
                body: JSON.stringify({ action: "retry", id: c.id }),
              });
              if (!res.ok) throw Error((await res.json()).error ?? "Retry failed");
              await mutate();
              } catch (err) {
                log([candidateLabel(c.displayId, c.name) + " · " + String(err)]);
              }
            }} />
          ))}
        </Trace>
      </section>
    </div>
  );
}
