import { currentUser } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { JobsList, type JobSummary } from "./jobs-list";
import "./jobs-index.css";

export default async function Jobs({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const user = await currentUser();
  const [{ q = "" }, jobs, decisions] = await Promise.all([
    searchParams,
    prisma.job.findMany({
      where: { userId: user.id },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true, title: true, status: true, updatedAt: true, activeRubricId: true,
        rubrics: { select: { id: true, version: true } },
      },
    }),
    prisma.candidate.groupBy({
      by: ["jobId", "decision", "status"],
      where: { job: { userId: user.id } },
      _count: { _all: true },
    }),
  ]);

  const summaries = new Map<string, JobSummary>(jobs.map((job) => [job.id, {
    id: job.id,
    title: job.title,
    open: job.status !== "CLOSED",
    updated: job.updatedAt.toLocaleDateString("en-GB", {
      day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
    }),
    activeRubric: Boolean(job.activeRubricId),
    rubricVersion: job.rubrics.find((rubric) => rubric.id === job.activeRubricId)?.version,
    total: 0,
    awaiting: 0,
    decisions: { SHORTLISTED: 0, ON_HOLD: 0, REJECTED: 0, PENDING: 0 },
  }]));

  for (const group of decisions) {
    const job = summaries.get(group.jobId);
    if (!job) continue;
    const count = group._count._all;
    job.total += count;
    job.decisions[group.decision] += count;
    if (group.decision === "PENDING" && group.status === "COMPLETE") job.awaiting += count;
  }

  return <JobsList jobs={Array.from(summaries.values())} initialQuery={q} />;
}
