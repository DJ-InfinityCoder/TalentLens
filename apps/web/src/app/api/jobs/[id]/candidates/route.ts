import { saveDecision } from "@/app/jobs/decisions";
import { Decision } from "@prisma/client";
import { z } from "zod";
import { ownedJob } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { enqueue } from "@/lib/intake";
import { deleteOriginal } from "@/lib/storage";
import { studentDetails } from "@/lib/student-details";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const job = await ownedJob((await params).id);
  const candidates = await prisma.candidate.findMany({
    where: { jobId: job.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      displayId: true,
      sheetData: true,
      runId: true,
      status: true,
      stage: true,
      errorMessage: true,
    },
  });
  return Response.json(
    candidates.map(({ sheetData, ...candidate }) => ({
      ...candidate,
      name: studentDetails(sheetData).name,
    })),
  );
}
const command = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("decision"),
    ids: z.array(z.string()).min(1).max(500),
    decision: z.nativeEnum(Decision),
    note: z.string().max(3000),
  }),
  z.object({ action: z.enum(["retry", "fairness", "delete"]), id: z.string() }),
]);
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const job = await ownedJob((await params).id);
  const parsed = command.safeParse(await req.json());
  if (!parsed.success)
    return Response.json(
      { error: "Invalid candidate action" },
      { status: 400 },
    );
  const c = parsed.data;
  if (c.action === "decision") {
    await saveDecision(job.id, c);
  } else {
    const row = await prisma.candidate.findFirst({
      where: { jobId: job.id, id: c.id },
    });
    if (!row)
      return Response.json({ error: "Candidate unavailable" }, { status: 404 });
    if (c.action === "delete") {
      await deleteOriginal(row.filePath);
      await prisma.$transaction([
        prisma.candidate.delete({ where: { id: row.id, jobId: job.id } }),
        prisma.auditLog.create({
          data: {
            jobId: job.id,
            userId: job.userId,
            candidateId: row.id,
            action: "CANDIDATE_DELETED",
          },
        }),
      ]);
    } else {
      try {
        await enqueue(job, row.id, c.action === "fairness");
      } catch (e) {
        return Response.json({ error: String(e) }, { status: 409 });
      }
      await prisma.auditLog.create({
        data: {
          jobId: job.id,
          userId: job.userId,
          candidateId: row.id,
          action: c.action === "fairness" ? "FAIRNESS_REQUESTED" : "REEVALUATE",
        },
      });
    }
  }
  return Response.json({ ok: true });
}
