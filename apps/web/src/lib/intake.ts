import { createHash, randomUUID } from "node:crypto";
import { storeOriginal, downloadUrl, deleteOriginal } from "./storage";
import { prisma } from "./prisma";
import { agent, ownedJob } from "./access";
import { driveId } from "./screening";
import { Prisma } from "@prisma/client";
import { z } from "zod";

const selectedSheetData = z.record(z.string().max(300)).catch({});

type Job = Awaited<ReturnType<typeof ownedJob>>;
export async function enqueue(job: Job, id: string, fairness = false) {
  if (job.status === "CLOSED") throw new Error("This job is closed.");
  const rubric = job.rubrics.find(
    (r) => r.id === job.activeRubricId && r.approvedAt,
  );
  if (!rubric) throw new Error("Approve a rubric first.");
  const candidate = await prisma.candidate.findFirstOrThrow({
    where: { id, jobId: job.id },
  });
  if (!candidate.filePath && !candidate.sourceUrl)
    throw Error("Original file has expired.");
  const runId = randomUUID();
  const claimed = await prisma.candidate.updateMany({
    where: {
      id,
      jobId: job.id,
      runId: candidate.runId,
      status: { in: ["UPLOADED", "FAILED", "COMPLETE", "QUARANTINED"] },
    },
    data: {
      runId,
      runRubricId: rubric.id,
      status: "VALIDATING",
      stage: "Queued",
      errorMessage: null,
    },
  });
  if (!claimed.count) throw new Error("Candidate already processing.");
  try {
    await agent("/v1/candidates/process", {
      candidateId: id,
      jobId: job.id,
      runId,
      rubricId: rubric.id,
      rubricVersion: rubric.version,
      rubric: rubric.content,
      filePath: candidate.filePath,
      fileUrl: await downloadUrl(candidate.filePath),
      driveId: candidate.sourceUrl ? driveId(candidate.sourceUrl) : null,
      sheetData: selectedSheetData.parse(candidate.sheetData),
      fairness,
    });
  } catch {
    await prisma.candidate.updateMany({
      where: { id, jobId: job.id, runId, status: "VALIDATING" },
      data: {
        status: "FAILED",
        errorMessage: "Queue unavailable. Retry this candidate.",
      },
    });
  }
}
export async function intake(
  job: Job,
  name: string,
  data: Buffer | null,
  url: string | null,
  sheetData: Record<string, string> = {},
) {
  if (job.status === "CLOSED") throw new Error("This job is closed.");
  if (!job.activeRubricId) throw new Error("Approve a rubric first.");
  const drive = url ? driveId(url) : null;
  if (!data && !drive)
    throw new Error("Enter a supported Google Drive file link.");
  const pdf = data?.subarray(0, 5).toString() === "%PDF-";
  if (
    data &&
    (data.length > 10485760 ||
      (!pdf &&
        !(
          name.toLowerCase().endsWith(".docx") &&
          data.length >= 4 &&
          data.readUInt32BE(0) === 0x504b0304
        )))
  )
    throw new Error("Expected PDF or DOCX up to 10 MB.");
  const fileHash = createHash("sha256")
    .update(data ?? "drive:" + drive)
    .digest("hex");
  const filePath = data ? await storeOriginal(randomUUID(), data) : "";
  let id: string;
  try {
    const row = await prisma.candidate.create({
      data: {
        jobId: job.id,
        displayId: "C-" + randomUUID().slice(0, 8).toUpperCase(),
        originalFilename: name.slice(0, 200),
        fileHash,
        filePath,
        mimeType: pdf
          ? "application/pdf"
          : data
            ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            : "application/octet-stream",
        sourceUrl: url,
        sheetData,
      },
    });
    id = row.id;
  } catch (error) {
    if (data) await deleteOriginal(filePath);
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      throw new Error("Duplicate already in this job.");
    throw error;
  }
  await enqueue(job, id);
  return id;
}
