import { agent, ownedJob } from "@/lib/access";
import { allowRequest } from "@/lib/limit";
import { prisma } from "@/lib/prisma";
import { biasSchema, rubricSchema } from "@/lib/screening";
import { z } from "zod";

const generation = z.object({ rubric: rubricSchema, biasFindings: biasSchema });
const input = z.object({ draftRevision: z.string().datetime() });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const job = await ownedJob((await params).id);
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid draft revision." }, { status: 400 });
  const draft = job.rubrics[0];
  const conflict = () => Response.json({ error: "The draft changed. Reload it before generating." }, { status: 409 });
  if (job.status === "CLOSED" || job.activeRubricId || draft?.version !== 0 || draft.approvedAt ||
      parsed.data.draftRevision !== job.updatedAt.toISOString()) return conflict();
  if (!(await allowRequest(job.userId, "jobs", 10))) {
    return Response.json({ error: "Too many requests. Retry in a minute." }, { status: 429 });
  }

  let generated: z.infer<typeof generation>;
  try {
    generated = generation.parse(await agent("/v1/rubric/generate", { jdText: job.jdText }));
  } catch {
    return Response.json({ error: "AI generation failed. Your current draft is still available." }, { status: 422 });
  }

  const saved = await prisma.$transaction(async (tx) => {
    const { count } = await tx.job.updateMany({
      where: { id: job.id, userId: job.userId, updatedAt: job.updatedAt, status: { not: "CLOSED" }, activeRubricId: null },
      data: { updatedAt: new Date() },
    });
    if (!count) return false;
    await tx.rubric.update({
      where: { id: draft.id, jobId: job.id, approvedAt: null },
      data: { content: generated.rubric, biasFindings: generated.biasFindings },
    });
    return true;
  });
  return saved ? Response.json({ ok: true }) : conflict();
}
