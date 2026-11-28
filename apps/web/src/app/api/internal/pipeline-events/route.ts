import { fingerprint, similarity } from "@/lib/fingerprint";
import {
  CandidateStatus,
  FlagType,
  Severity,
  Tier,
  Prisma,
} from "@prisma/client";
import { z } from "zod";
import { validSignature } from "@/lib/hmac";
import { prisma } from "@/lib/prisma";
import { resumeLinksSchema } from "@/lib/resume-links";

const id = z.string().min(1).max(128);
const base = z.object({
  eventId: id,
  candidateId: id,
  jobId: id,
  runId: id.optional(),
});
const jsonObject = z
  .record(z.unknown())
  .transform((v) => v as Prisma.InputJsonObject);
const percent = z.number().int().min(0).max(100);
const evaluation = z.object({
  technicalScore: percent,
  impactScore: percent,
  potentialScore: percent,
  finalScore: percent,
  tier: z.nativeEnum(Tier),
  confidence: z.number().min(0).max(1),
  summary: z.string(),
  pros: z.array(jsonObject),
  cons: z.array(jsonObject),
  criteriaResults: z.array(jsonObject),
  fairnessReport: z.array(jsonObject),
  interviewQuestions: z.array(z.string()),
  skepticReport: jsonObject.nullable(),
  needsHumanReview: z.boolean(),
  promptVersion: z.string(),
});
const agentRun = z.object({
  agent: z.string(),
  model: z.string(),
  inputTokens: z.number().int(),
  outputTokens: z.number().int(),
  latencyMs: z.number().int(),
  costUsd: z.number().nonnegative(),
  output: jsonObject,
});
const eventSchema = z.discriminatedUnion("type", [
  base.extend({ type: z.literal("agent.completed"), run: agentRun }),
  base.extend({
    type: z.literal("stage.updated"),
    status: z.nativeEnum(CandidateStatus),
    stage: z.string().max(160),
  }),
  base.extend({
    type: z.literal("candidate.failed"),
    error: z.string().max(1000),
  }),
  base.extend({
    type: z.literal("parse.completed"),
    redactedText: z.string().max(200000),
    contentHash: z.string(),
    resumeLinks: resumeLinksSchema.optional(),
  }),
  base.extend({
    type: z.literal("flag.created"),
    flagType: z.nativeEnum(FlagType),
    severity: z.nativeEnum(Severity),
    detail: z.string(),
  }),
  base.extend({
    type: z.literal("evaluation.completed"),
    profile: jsonObject,
    evaluation,
    agentRuns: z.array(agentRun),
  }),
]);
const maxBodyBytes = 4 * 1024 * 1024;

export async function POST(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return new Response(null, { status: 400 });

  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBodyBytes) {
        await reader.cancel();
        return new Response(null, { status: 413 });
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = Buffer.concat(chunks);
  if (
    !validSignature(
      body,
      request.headers.get("x-timestamp"),
      request.headers.get("x-signature"),
      process.env.WEBHOOK_SECRET,
    )
  )
    return new Response(null, { status: 401 });

  let decoded: unknown;
  try {
    decoded = JSON.parse(body.toString("utf8"));
  } catch {
    return new Response(null, { status: 400 });
  }
  const parsed = eventSchema.safeParse(decoded);
  if (!parsed.success) return new Response(null, { status: 400 });
  const event = parsed.data;
  const { eventId, candidateId, jobId } = event;

  try {
    const duplicate = await prisma.$transaction(async (tx) => {
      const inserted = await tx.processedEvent.createMany({
        data: { eventId },
        skipDuplicates: true,
      });
      if (inserted.count === 0) return true;
      const candidate = await tx.candidate.findUniqueOrThrow({
        where: { id: candidateId, jobId },
      });
      if (candidate.runId !== (event.runId ?? null)) return true;
      const where = { id: candidateId, jobId, runId: candidate.runId };
      switch (event.type) {
        case "stage.updated":
          await tx.candidate.update({
            where,
            data: { status: event.status, stage: event.stage },
          });
          break;
        case "candidate.failed":
          await tx.candidate.update({
            where,
            data: {
              status: "FAILED",
              errorMessage: event.error,
              stage: "Processing failed",
            },
          });
          break;
        case "agent.completed":
          await tx.agentRun.create({ data: { ...event.run, candidateId } });
          break;
        case "flag.created":
          await tx.flag.create({
            data: {
              candidateId,
              type: event.flagType,
              severity: event.severity,
              detail: event.detail,
            },
          });
          break;
        case "parse.completed": {
          const duplicate = await tx.candidate.findFirst({
            where: {
              jobId,
              id: { not: candidateId },
              OR: [
                { fileHash: event.contentHash },
                { redactedText: event.redactedText },
              ],
            },
          });
          const sketch = fingerprint(event.redactedText);
          const previous = duplicate
            ? []
            : await tx.candidate.findMany({
                where: {
                  jobId,
                  id: { not: candidateId },
                  fingerprint: { isEmpty: false },
                },
                select: { displayId: true, fingerprint: true },
              });
          const match =
            duplicate ??
            previous.find((c) => similarity(sketch, c.fingerprint) >= 0.85);
          if (match)
            await tx.flag.create({
              data: {
                candidateId,
                type: "DUPLICATE",
                severity: "WARN",
                detail: "Matches " + match.displayId,
              },
            });
          await tx.candidate.update({
            where,
            data: {
              redactedText: event.redactedText,
              fingerprint: sketch,
              ...(event.resumeLinks && {
                profile: { ...jsonObject.catch({}).parse(candidate.profile), resumeLinks: event.resumeLinks },
              }),
            },
          });
          break;
        }
        case "evaluation.completed": {
          if (!candidate.runRubricId) throw new Error("Missing pinned rubric");
          const data = {
            ...event.evaluation,
            skepticReport: event.evaluation.skepticReport ?? Prisma.JsonNull,
            rubricId: candidate.runRubricId,
          };
          await tx.evaluation.upsert({
            where: { candidateId },
            create: { candidateId, ...data },
            update: data,
          });
          await tx.agentRun.createMany({
            data: event.agentRuns.map((run) => ({ ...run, candidateId })),
          });
          await tx.candidate.update({
            where,
            data: {
              status: "COMPLETE",
              stage: "Review ready",
              errorMessage: null,
              profile: event.profile,
            },
          });
          await tx.auditLog.create({
            data: {
              jobId,
              candidateId,
              action: "EVALUATED",
              metadata: {
                rubricId: candidate.runRubricId,
                runId: candidate.runId,
              },
            },
          });
          break;
        }
      }
      return false;
    });
    return Response.json({ duplicate });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return new Response(null, { status: 404 });
    }
    throw error;
  }
}
