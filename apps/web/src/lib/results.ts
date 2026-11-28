import { prisma } from "./prisma";
import { z } from "zod";
import { resumeLinks } from "./resume-links";
import { studentDetails } from "./student-details";
export const checks = z
  .array(
    z.object({
      kind: z.string(),
      rule: z.string(),
      mode: z.string(),
      status: z.string(),
      value: z.string(),
      evidence: z.string(),
      source: z.enum(["resume", "spreadsheet", "combined"]).nullish(),
    }),
  )
  .catch([]);
export const points = z
  .array(
    z.object({
      point: z.string(),
      evidenceQuote: z.string(),
      verified: z.boolean(),
    }),
  )
  .catch([]);
export async function results(jobId: string, { includeResumeLinks = false, includeStudentDetails = false } = {}) {
  const rows = await prisma.candidate.findMany({
    where: { jobId },
    include: { evaluation: true, _count: { select: { flags: true } } },
    orderBy: { createdAt: "asc" },
  });
  return rows
    .map((c) => ({
      id: c.id,
      displayId: c.displayId,
      student: includeStudentDetails ? studentDetails(c.sheetData) : null,
      status: c.status,
      decision: c.decision,
      flags: c._count.flags,
      score: c.evaluation?.finalScore ?? null,
      technical: c.evaluation?.technicalScore ?? null,
      impact: c.evaluation?.impactScore ?? null,
      potential: c.evaluation?.potentialScore ?? null,
      tier: c.evaluation?.tier ?? "—",
      checks: checks.parse(c.evaluation?.criteriaResults),
      resumeLinks: includeResumeLinks ? resumeLinks(c.profile) : [],
    }))
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
}
export type Result = Awaited<ReturnType<typeof results>>[number];
