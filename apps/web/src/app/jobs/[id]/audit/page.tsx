import Link from "next/link";
import type { Prisma } from "@prisma/client";
import {
  Activity, Archive, ArchiveRestore, ArrowDownToLine, ArrowUpRight, Check,
  ClipboardCheck, Filter, History, RotateCw, ScanSearch, Trash2,
} from "lucide-react";
import { z } from "zod";
import { SelectField } from "@/components/ui/select";
import { AccordionSection } from "@/components/ui/accordion";
import { ownedJob } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { candidateLabel, studentDetails } from "@/lib/student-details";
import "./audit.css";

const events = new Map([
  ["RUBRIC_APPROVED", { label: "Rubric approved", Icon: ClipboardCheck }],
  ["JOB_CLOSED", { label: "Job closed", Icon: Archive }],
  ["JOB_REOPENED", { label: "Job reopened", Icon: ArchiveRestore }],
  ["EVALUATED", { label: "Evaluation completed", Icon: Activity }],
  ["DECISION_SET", { label: "Decision recorded", Icon: Check }],
  ["EXPORT", { label: "Results exported", Icon: ArrowDownToLine }],
  ["REEVALUATE", { label: "Re-evaluation requested", Icon: RotateCw }],
  ["FAIRNESS_REQUESTED", { label: "Sensitivity review requested", Icon: ScanSearch }],
  ["CANDIDATE_DELETED", { label: "Candidate deleted", Icon: Trash2 }],
]);
const number = new Intl.NumberFormat("en");
const dollars = new Intl.NumberFormat("en", {
  style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 6,
});
const timestamp = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });
const sensitivity = z.array(z.object({ attribute: z.string(), delta: z.number() })).catch([]);

function readable(value: string) {
  const label = value.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ").toLowerCase();
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ action?: string | string[] }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const job = await ownedJob(id);
  const action = typeof query.action === "string" ? query.action : "";
  const base = `/jobs/${job.id}`;
  const [logs, rows] = await Promise.all([
    prisma.auditLog.findMany({
      where: { jobId: job.id, ...(action && { action }) },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 500,
    }),
    prisma.candidate.findMany({
      where: { jobId: job.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true, displayId: true, sheetData: true,
        agentRuns: { select: { costUsd: true, inputTokens: true, outputTokens: true } },
        evaluation: { select: { fairnessReport: true } },
      },
    }),
  ]);
  const identities = new Map(rows.map((row) => [
    row.id, candidateLabel(row.displayId, studentDetails(row.sheetData).name),
  ]));
  const costs = rows.map((row) => ({
    id: row.id,
    calls: row.agentRuns.length,
    tokens: row.agentRuns.reduce((total, run) => total + run.inputTokens + run.outputTokens, 0),
    cost: row.agentRuns.reduce((total, run) => total + Number(run.costUsd), 0),
    deltas: sensitivity.parse(row.evaluation?.fairnessReport),
  }));
  const totals = costs.reduce((total, row) => ({
    calls: total.calls + row.calls, tokens: total.tokens + row.tokens, cost: total.cost + row.cost,
  }), { calls: 0, tokens: 0, cost: 0 });
  const filters = [
    { value: "", label: "All actions" },
    ...Array.from(events, ([value, { label }]) => ({ value, label })),
    ...(action && !events.has(action) ? [{ value: action, label: readable(action) }] : []),
  ];

  return (
    <div className="form-stack audit-page">
      <h2>Audit trail</h2>

      <section className="panel audit-costs" aria-labelledby="audit-costs-heading">
        <header className="section-head">
          <h3 id="audit-costs-heading">Processing costs</h3>
          <small>{number.format(rows.length)} {rows.length === 1 ? "candidate" : "candidates"}</small>
        </header>
        <dl className="audit-totals">
          <div><dt>Agent calls</dt><dd>{number.format(totals.calls)}</dd></div>
          <div><dt>Total tokens</dt><dd>{number.format(totals.tokens)}</dd></div>
          <div><dt>Estimated cost (USD)</dt><dd>{dollars.format(totals.cost)}</dd></div>
        </dl>
        {costs.length ? (
          <div className="scroll audit-table" tabIndex={0} role="region" aria-label="Candidate processing costs">
            <table>
              <thead>
                <tr>
                  <th scope="col">Candidate</th>
                  <th scope="col">Calls</th>
                  <th scope="col">Tokens</th>
                  <th scope="col">Estimated USD</th>
                  <th scope="col">Sensitivity deltas</th>
                </tr>
              </thead>
              <tbody>
                {costs.map((row) => (
                  <tr key={row.id}>
                    <th scope="row">
                      <Link href={`${base}/candidates/${row.id}`}>
                        {identities.get(row.id)} <ArrowUpRight size={13} aria-hidden="true" />
                      </Link>
                    </th>
                    <td>{number.format(row.calls)}</td>
                    <td>{number.format(row.tokens)}</td>
                    <td>{dollars.format(row.cost)}</td>
                    <td>{row.deltas.length ? (
                      <ul className="audit-deltas">
                        {row.deltas.map(({ attribute, delta }, index) => (
                          <li key={index}>{readable(attribute)} <strong>{delta > 0 ? "+" : ""}{delta}</strong></li>
                        ))}
                      </ul>
                    ) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="audit-empty">Candidate processing costs will appear after intake.</p>}
      </section>

      <section className="panel audit-activity" aria-labelledby="audit-activity-heading">
        <header className="section-head">
          <div>
            <h3 id="audit-activity-heading">Activity timeline</h3>
            <small>{number.format(logs.length)} {logs.length === 1 ? "event" : "events"} shown</small>
          </div>
          <form className="actions audit-filter">
            <SelectField key={action} name="action" label="Filter audit actions" defaultValue={action} options={filters} />
            <button type="submit" className="secondary"><Filter size={14} aria-hidden="true" />Filter</button>
            {action && <Link href={`${base}/audit`}>Clear filter</Link>}
          </form>
        </header>
        {logs.length ? (
          <ol className="audit-timeline">
            {logs.map((log) => {
              const { label, Icon } = events.get(log.action) ?? { label: readable(log.action), Icon: History };
              const identity = log.candidateId ? identities.get(log.candidateId) : undefined;
              const metadata: [string, Prisma.JsonValue | undefined][] = log.metadata === null ? []
                : typeof log.metadata === "object" && !Array.isArray(log.metadata)
                  ? Object.entries(log.metadata) : [["Details", log.metadata]];
              return (
                <li key={log.id}>
                  <span className="audit-event-icon"><Icon size={16} aria-hidden="true" /></span>
                  <div className="audit-event">
                    <div className="audit-event-heading">
                      <strong>{label}</strong>
                      <time dateTime={log.createdAt.toISOString()}>{timestamp.format(log.createdAt)}</time>
                    </div>
                    {identity && <Link className="audit-event-candidate" href={`${base}/candidates/${log.candidateId}`}>{identity}</Link>}
                    {metadata.length > 0 && (
                      <AccordionSection className="audit-details" title="Event details">
                        <dl>
                          {metadata.map(([key, value]) => (
                            <div key={key}>
                              <dt>{readable(key)}</dt>
                              <dd>{typeof value === "string" ? value || "—" : JSON.stringify(value)}</dd>
                            </div>
                          ))}
                        </dl>
                      </AccordionSection>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        ) : <p className="audit-empty">{action ? "No activity matches this filter." : "No activity recorded yet."}</p>}
      </section>
    </div>
  );
}
