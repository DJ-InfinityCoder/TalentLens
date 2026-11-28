"use server";
import { z } from "zod";
import { Decision } from "@prisma/client";
import { ownedJob } from "@/lib/access";
import { prisma } from "@/lib/prisma";
export async function saveDecision(jobId: string, input: unknown) {
  const job = await ownedJob(jobId);
  const c = z
    .object({
      ids: z.array(z.string()).min(1).max(500),
      decision: z.nativeEnum(Decision),
      note: z.string().max(3000),
    })
    .parse(input);
  const ids = [...new Set(c.ids)];
  await prisma.$transaction(async (tx) => {
    const rows = await tx.candidate.updateMany({
      where: { id: { in: ids }, jobId: job.id },
      data: {
        decision: c.decision,
        decisionNote: c.note,
        decidedAt: new Date(),
      },
    });
    if (rows.count !== ids.length) throw Error("Selection changed");
    await tx.auditLog.createMany({
      data: ids.map((candidateId) => ({
        jobId: job.id,
        candidateId,
        userId: job.userId,
        action: "DECISION_SET",
        metadata: { decision: c.decision, note: c.note },
      })),
    });
  });
}
