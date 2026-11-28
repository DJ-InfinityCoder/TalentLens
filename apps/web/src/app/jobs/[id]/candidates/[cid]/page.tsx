import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ownedJob } from "@/lib/access";
import { checks, points } from "@/lib/results";
import { candidateLabel, studentDetails } from "@/lib/student-details";
import {
  Activity, ArrowUpRight, CircleAlert, CircleCheck, ClipboardList, Download,
  FileText, Link2, Table2,
} from "lucide-react";
import { resumeLinks, resumeLinkPlatform } from "@/lib/resume-links";
import { AccordionSection } from "@/components/ui/accordion";
import {
  Trace, TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceLine,
} from "@/components/ui/trace";
import Controls from "./controls";
import "./candidate-report.css";

const evidencePreviewCount = 3;
const criterionSources = {
  combined: "Resume and spreadsheet",
  spreadsheet: "Spreadsheet (reported)",
  resume: "Resume",
};

function EvidenceItems({ items }: { items: z.infer<typeof points> }) {
  return (
    <ul className="report-list">
      {items.map((item, index) => (
        <li key={index}>
          <strong>{item.point}</strong>
          <blockquote className="report-quote">{item.evidenceQuote}</blockquote>
        </li>
      ))}
    </ul>
  );
}
export default async function Page({
  params,
}: {
  params: Promise<{ id: string; cid: string }>;
}) {
  const { id, cid } = await params;
  const job = await ownedJob(id);
  const c = await prisma.candidate.findFirst({
    where: { id: cid, jobId: job.id },
    include: {
      evaluation: { include: { rubric: true } },
      flags: true,
      agentRuns: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true, agent: true, model: true, inputTokens: true,
          outputTokens: true, costUsd: true, latencyMs: true,
        },
      },
    },
  });
  if (!c) notFound();
  const identity = candidateLabel(c.displayId, studentDetails(c.sheetData).name);
  const ev = c.evaluation;
  const originalAction = c.sourceUrl
    ? "Open in Google Drive"
    : c.mimeType === "application/pdf" ? "View original PDF" : "Download original DOCX";
  const OriginalIcon = c.sourceUrl || c.mimeType === "application/pdf" ? ArrowUpRight : Download;
  const links = resumeLinks(c.profile);
  const pros = points.parse(ev?.pros),
    cons = points.parse(ev?.cons);
  const criteria = checks.parse(ev?.criteriaResults);
  const questions = z.array(z.string()).catch([]).parse(ev?.interviewQuestions);
  const independentReview = z.object({
    adjustedScore: z.number(),
    challenges: z.array(z.string()),
  }).safeParse(ev?.skepticReport);
  const quotes = [...pros, ...cons].map((p) => p.evidenceQuote).filter(Boolean);
  const text = c.redactedText ?? "";
  const searchableText = text.toLowerCase();
  const spans: { text: string; hit: boolean }[] = [];
  let start = 0;
  while (start < text.length) {
    const found = quotes
      .map((q) => ({
        q,
        index: searchableText.indexOf(q.toLowerCase(), start),
      }))
      .filter((x) => x.index >= 0)
      .sort((a, b) => a.index - b.index)[0];
    if (!found) {
      spans.push({ text: text.slice(start), hit: false });
      break;
    }
    spans.push(
      { text: text.slice(start, found.index), hit: false },
      {
        text: text.slice(found.index, found.index + found.q.length),
        hit: true,
      },
    );
    start = found.index + found.q.length;
  }
  return (
    <div className="form-stack candidate-report">
      <header className="section-head candidate-header">
        <div className="candidate-identity">
          <h2>{identity}</h2>
          <span className="candidate-status" data-status={c.status}>
            {c.status.charAt(0) + c.status.slice(1).toLowerCase()}
          </span>
        </div>
        {(c.sourceUrl || (c.filePath && !/^(demo|s3):/.test(c.filePath))) && (
          <a className="candidate-original secondary" href={`/api/jobs/${id}/candidates/${cid}/original`}
            target="_blank" rel="noopener noreferrer">
            {originalAction}
            <OriginalIcon size={15} aria-hidden="true" />
          </a>
        )}
      </header>
      {ev ? (
        <>
          <div className="report-overview">
            <section className="panel pad report-card">
              <div className="report-summary-heading">
                <div className="report-score-ring" style={{
                  background: `conic-gradient(var(--accent) ${ev.finalScore}%, var(--line) 0)`,
                }}>
                  <span><strong>{ev.finalScore}</strong><small>out of 100</small></span>
                </div>
                <div>
                  <h3>Screening recommendation</h3>
                  <div className="report-summary-meta">
                    <span className="report-pill" data-tone={ev.tier.toLowerCase()}>
                      {ev.tier.charAt(0) + ev.tier.slice(1).toLowerCase()}
                    </span>
                    <small>Rubric v{ev.rubric.version} · {Math.round(ev.confidence * 100)}% confidence</small>
                  </div>
                </div>
              </div>
              <p className="report-summary-copy">{ev.summary}</p>
              {ev.needsHumanReview && (
                <span className="report-pill" data-tone="hold">Human review requested</span>
              )}
            </section>
            <section className="panel pad report-card">
              <h3>Score breakdown</h3>
              <div className="report-metrics">
                {([
                  ["Technical", ev.technicalScore],
                  ["Impact", ev.impactScore],
                  ["Potential", ev.potentialScore],
                ] as const).map(([label, score]) => (
                  <div className="report-metric" key={label}>
                    <div><span>{label}</span><strong>{score}<small> / 100</small></strong></div>
                    <progress aria-label={label} value={score} max={100} />
                  </div>
                ))}
              </div>
              <small>Prompt {ev.promptVersion}</small>
            </section>
          </div>
          <section className="panel pad report-card">
            <h3>Screening criteria</h3>
            {criteria.length ? (
              <ul className="report-list">
                {criteria.map((criterion, index) => (
                  <li key={index}>
                    <div className="report-criterion-heading">
                      <div>
                        <small>{criterion.kind === "Institution" ? "College or institute" : criterion.kind} · {criterion.mode}</small>
                        <strong>{criterion.rule}</strong>
                      </div>
                      <span className="report-pill" data-tone={criterion.status.toLowerCase()}>{criterion.status}</span>
                    </div>
                    <p className="report-criterion-source">
                      {criterion.value === "true" ? "Matched" : criterion.value === "false" ? "No match" : criterion.value || "Value unavailable"}
                      {criterion.source && ` · ${criterionSources[criterion.source]}`}
                    </p>
                    {criterion.evidence && <blockquote className="report-quote">{criterion.evidence}</blockquote>}
                  </li>
                ))}
              </ul>
            ) : (
              <small>No criteria in this rubric.</small>
            )}
          </section>
          <div className="report-columns">
            {([
              { title: "Supporting evidence", items: pros, Icon: CircleCheck, tone: "pass" },
              { title: "Concerns", items: cons, Icon: CircleAlert, tone: "hold" },
            ]).map(({ title, items, Icon, tone }) => (
              <section key={title} className="panel pad report-card">
                <h3 className="report-icon-heading" data-tone={tone}><Icon size={17} aria-hidden="true" />{title}</h3>
                {items.length ? (
                  <EvidenceItems items={items.slice(0, evidencePreviewCount)} />
                ) : (
                  <small>No verified points recorded.</small>
                )}
                {items.length > evidencePreviewCount && (
                  <AccordionSection className="report-more"
                    title={`More ${title.toLowerCase()} (${items.length - evidencePreviewCount})`}>
                    <EvidenceItems items={items.slice(evidencePreviewCount)} />
                  </AccordionSection>
                )}
              </section>
            ))}
          </div>
          <section className="panel pad report-card">
            <h3>Interview kit</h3>
            {questions.length ? (
              <ol className="report-questions">
                {questions.map((question, index) => <li key={index}>{question}</li>)}
              </ol>
            ) : <small>No interview questions recorded.</small>}
          </section>
          {independentReview.success && (
            <AccordionSection className="panel report-disclosure" title="Independent review" icon={<ClipboardList size={16} aria-hidden="true" />}>
              <p className="report-pill">Blind score · {independentReview.data.adjustedScore} / 100</p>
              <ul className="report-challenges">
                {independentReview.data.challenges.map((challenge, index) => <li key={index}>{challenge}</li>)}
              </ul>
            </AccordionSection>
          )}
        </>
      ) : (
        <p className="panel pad report-card">
          {c.errorMessage ?? c.stage ?? "Awaiting processing"}
        </p>
      )}
      <section className="panel pad report-card">
        <h3>Review flags</h3>
        {c.flags.length ? (
          <ul className="report-list">
            {c.flags.map((flag) => (
              <li key={flag.id} className="report-flag">
                <span className="report-pill" data-tone={flag.severity.toLowerCase()}>
                  {flag.severity.charAt(0) + flag.severity.slice(1).toLowerCase()}
                </span>
                <div>
                  <strong>{flag.type.replaceAll("_", " ").toLowerCase()}</strong>
                  <p>{flag.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <small>No flags recorded.</small>
        )}
      </section>
      <AccordionSection className="panel report-disclosure" title="Redacted resume" icon={<FileText size={16} aria-hidden="true" />}>
        {text ? <div className="report-resume" tabIndex={0} role="region" aria-label="Redacted resume text">
          {spans.map((s, i) =>
            s.hit ? <mark key={i}>{s.text}</mark> : s.text,
          )}
        </div> : <small>No redacted resume text available.</small>}
      </AccordionSection>
      <AccordionSection className="panel report-disclosure agent-trace" title={`Agent activity · ${c.agentRuns.length} ${c.agentRuns.length === 1 ? "call" : "calls"}`} icon={<Activity size={16} aria-hidden="true" />}>
        {c.agentRuns.length ? (
          <Trace aria-label="Recorded agent calls">
            {c.agentRuns.map((run) => (
              <TraceCollapsible key={run.id}>
                <TraceCollapsibleTrigger className="secondary">
                  <TraceLine>
                    <Activity size={14} aria-hidden="true" />
                    <strong>{run.agent}</strong>
                    <span className="report-latency">{run.latencyMs.toLocaleString("en")} ms</span>
                  </TraceLine>
                </TraceCollapsibleTrigger>
                <TraceCollapsibleContent>
                  <dl>
                    <div><dt>Model</dt><dd>{run.model}</dd></div>
                    <div><dt>Input tokens</dt><dd>{run.inputTokens}</dd></div>
                    <div><dt>Output tokens</dt><dd>{run.outputTokens}</dd></div>
                    <div><dt>Estimated cost</dt><dd>${run.costUsd.toFixed(6)} USD</dd></div>
                  </dl>
                </TraceCollapsibleContent>
              </TraceCollapsible>
            ))}
          </Trace>
        ) : (
          <p>No agent calls recorded yet.</p>
        )}
      </AccordionSection>
      {links.length > 0 && (
        <AccordionSection className="panel report-disclosure" title={`Resume links · ${links.length}`} icon={<Link2 size={16} aria-hidden="true" />}>
          <ul className="resume-link-list">
            {links.map((link) => {
              const platform = resumeLinkPlatform(link.url);
              return (
                <li key={link.url}>
                  <a href={link.url} target="_blank" rel="noopener noreferrer">
                    <span>
                      <strong>{platform}</strong>
                      <small>{link.label && link.label !== platform && `${link.label} · `}{link.url}</small>
                    </span>
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </a>
                </li>
              );
            })}
          </ul>
        </AccordionSection>
      )}
      {c.sheetData &&
        typeof c.sheetData === "object" &&
        Object.keys(c.sheetData).length > 0 && (
          <AccordionSection className="panel report-disclosure" title="Imported source metadata" icon={<Table2 size={16} aria-hidden="true" />}>
            <dl className="report-metadata">
              {Object.entries(c.sheetData).map(([label, value]) => (
                <div key={label}>
                  <dt>{label === "cgpa" ? "CGPA" : label === "cgpaScale" ? "CGPA scale" : label}</dt>
                  <dd>{String(value) || "—"}</dd>
                </div>
              ))}
            </dl>
          </AccordionSection>
        )}
      <Controls
        id={id}
        cid={cid}
        title={job.title}
        display={identity}
        decision={c.decision}
        note={c.decisionNote ?? ""}
        closed={job.status === "CLOSED"}
      />
    </div>
  );
}
