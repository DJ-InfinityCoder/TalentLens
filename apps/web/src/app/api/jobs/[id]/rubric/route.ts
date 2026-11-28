import { ownedJob } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { rubricSchema } from "@/lib/screening";
import { z } from "zod";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const job = await ownedJob((await params).id);
  if (job.status === "CLOSED")
    return Response.json({ error: "This job is closed." }, { status: 409 });
  const parsed = z
    .object({
      rubric: rubricSchema,
      baseVersion: z.number().int(),
      draftRevision: z.string().datetime().optional(),
      accepted: z.array(z.number().int().nonnegative()),
    })
    .safeParse(await request.json());
  if (!parsed.success)
    return Response.json(
      { error: parsed.error.issues[0].message },
      { status: 400 },
    );
  const { rubric, baseVersion, draftRevision, accepted } = parsed.data;
  const previous = job.rubrics[0];
  if ((previous?.version ?? 0) !== baseVersion || (draftRevision && draftRevision !== job.updatedAt.toISOString()))
    return Response.json(
      { error: "Rubric changed. Reload before approving." },
      { status: 409 },
    );
  try {
    await prisma.$transaction(async (tx) => {
      const findings = z
        .array(
          z.object({
            phrase: z.string(),
            suggestion: z.string(),
            issue: z.string(),
          }),
        )
        .catch([])
        .parse(previous?.biasFindings);
      let jdText = job.jdText;
      for (const i of accepted)
        if (findings[i]?.phrase)
          jdText = jdText.replaceAll(
            findings[i].phrase,
            findings[i].suggestion,
          );
      const saved = await tx.rubric.create({
        data: {
          jobId: job.id,
          version: baseVersion + 1,
          content: rubric,
          biasFindings: [],
          approvedAt: new Date(),
        },
      });
      await tx.job.update({
        where: { id: job.id, userId: job.userId, updatedAt: job.updatedAt, status: { not: "CLOSED" } },
        data: { jdText, status: "ACTIVE", activeRubricId: saved.id },
      });
      await tx.auditLog.create({
        data: {
          userId: job.userId,
          jobId: job.id,
          action: "RUBRIC_APPROVED",
          metadata: { version: saved.version, accepted },
        },
      });
    });
    return Response.json({ ok: true });
  } catch {
    return Response.json(
      { error: "Could not save this version. Refresh and retry." },
      { status: 409 },
    );
  }
}
