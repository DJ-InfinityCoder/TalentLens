"use client";

import Link from "next/link";
import { Check, ChevronDown, ChevronRight, Plus, Search } from "lucide-react";
import { useState } from "react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItemIndicator,
  DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const decisionKey = [
  ["SHORTLISTED", "Shortlisted"],
  ["ON_HOLD", "On hold"],
  ["REJECTED", "Rejected"],
  ["PENDING", "Pending"],
] as const;

type Decision = typeof decisionKey[number][0];
export type JobSummary = {
  id: string;
  title: string;
  open: boolean;
  updated: string;
  activeRubric: boolean;
  rubricVersion?: number;
  total: number;
  awaiting: number;
  decisions: Record<Decision, number>;
};

export function JobsList({ jobs, initialQuery }: { jobs: JobSummary[]; initialQuery: string }) {
  const [query, setQuery] = useState(initialQuery);
  const [filter, setFilter] = useState<"All" | "Open" | "Closed">("All");
  const open = jobs.filter((job) => job.open).length;
  const counts = { All: jobs.length, Open: open, Closed: jobs.length - open };
  const term = query.trim().toLowerCase();
  const filtering = Boolean(term) || filter !== "All";
  const visible = jobs.filter((job) =>
    (filter === "All" || job.open === (filter === "Open")) && job.title.toLowerCase().includes(term),
  );

  return (
    <div className="jobs-index">
      <header className="jobs-heading">
        <h1>Jobs</h1>
        <Link className="jobs-new" href="/jobs/new"><Plus size={16} aria-hidden="true" /> New job</Link>
      </header>

      <div className="jobs-tools">
        <label className="jobs-search">
          <Search size={18} aria-hidden="true" />
          <input type="search" aria-label="Search jobs" placeholder="Search jobs by title"
            value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger className="secondary jobs-filter-trigger" aria-label={`Filter by status: ${filter}`}>
            <span>{filter === "All" ? "All statuses" : filter}</span>
            <span className="jobs-filter-count">{counts[filter]}</span>
            <ChevronDown size={14} aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="jobs-status-menu" align="start">
            <DropdownMenuRadioGroup value={filter} aria-label="Job status">
              {(["All", "Open", "Closed"] as const).map((status) => (
                <DropdownMenuRadioItem key={status} value={status} className="jobs-status-option" onSelect={() => setFilter(status)}>
                  <span className="jobs-status-check">
                    <DropdownMenuItemIndicator><Check size={14} aria-hidden="true" /></DropdownMenuItemIndicator>
                  </span>
                  <span>{status === "All" ? "All statuses" : status}</span>
                  <span className="jobs-filter-count">{counts[status]}</span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <span className="jobs-count" aria-live="polite">Showing {visible.length} of {jobs.length} jobs</span>
      </div>

      <ul className="jobs-key" aria-label="Decision key">
        {decisionKey.map(([decision, label]) => <li key={decision}><i data-decision={decision} />{label}</li>)}
      </ul>

      <div className="jobs-list">
        <div className="jobs-columns" aria-hidden="true">
          <span>Role</span><span>Rubric</span><span>Candidates</span><span>Decisions</span>
        </div>
        <ul>
          {visible.map((job) => (
            <li key={job.id}>
              <Link className="jobs-row" href={`/jobs/${job.id}/${job.activeRubric ? "results" : "rubric"}`}>
                <div className="jobs-role">
                  <strong>{job.title}</strong>
                  <small><i data-open={job.open} />{job.open ? "Open" : "Closed"} · Updated {job.updated}</small>
                </div>
                <span className="jobs-rubric" data-draft={!job.activeRubric}>
                  {job.rubricVersion ? `Rubric v${job.rubricVersion} approved` : job.activeRubric ? "Rubric approved" : "Draft rubric"}
                </span>
                <strong className="jobs-number">{job.total}<span className="jobs-mobile-label"> candidates</span></strong>
                <div className="jobs-decisions">
                  <div className="jobs-bar" role="img" aria-label={decisionKey.map(([key, label]) => `${label}: ${job.decisions[key]}`).join(", ")}>
                    {decisionKey.map(([key, label]) => job.decisions[key] > 0 && (
                      <i key={key} data-decision={key} style={{ flex: job.decisions[key] }} title={`${label}: ${job.decisions[key]}`} />
                    ))}
                  </div>
                  <small>{job.awaiting ? `${job.awaiting} awaiting decision` : !job.total ? "No resumes imported yet" : job.decisions.PENDING ? `${job.decisions.PENDING} pending` : "All decisions recorded"}</small>
                </div>
                <span className="jobs-open" aria-hidden="true">Open <ChevronRight size={16} /></span>
              </Link>
            </li>
          ))}
        </ul>
        {!visible.length && (
          <div className="jobs-empty">
            <strong>{filtering ? "No jobs match your search" : "No jobs yet"}</strong>
            {filtering ? (
              <button className="secondary" type="button" onClick={() => { setQuery(""); setFilter("All"); }}>
                Clear search
              </button>
            ) : <Link className="jobs-new" href="/jobs/new">Create your first job</Link>}
          </div>
        )}
      </div>
    </div>
  );
}
