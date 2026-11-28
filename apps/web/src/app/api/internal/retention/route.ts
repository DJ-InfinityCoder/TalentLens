import { prisma } from "@/lib/prisma";

import { deleteOriginal } from "@/lib/storage";
import { validSignature } from "@/lib/hmac";
export async function POST(request: Request) {
  const body = Buffer.from(await request.arrayBuffer());
  if (
    !validSignature(
      body,
      request.headers.get("x-timestamp"),
      request.headers.get("x-signature"),
      process.env.WEBHOOK_SECRET,
    )
  )
    return new Response(null, { status: 401 });
  const days = Number(process.env.RETENTION_DAYS ?? 30);
  if (!Number.isFinite(days) || days < 1)
    return new Response(null, { status: 400 });
  const expired = await prisma.candidate.findMany({
    where: {
      createdAt: { lt: new Date(Date.now() - days * 86400000) },
      filePath: { not: "" },
      NOT: { filePath: { startsWith: "s3:" } },
      status: { in: ["COMPLETE", "FAILED", "QUARANTINED"] },
    },
    select: { id: true, filePath: true, jobId: true },
    take: 500,
  });
  for (const row of expired) {
    await deleteOriginal(row.filePath);
    await prisma.candidate.updateMany({
      where: { id: row.id, filePath: row.filePath },
      data: { filePath: "" },
    });
  }
  await prisma.rateLimit.deleteMany({
    where: { expiresAt: { lt: new Date() } },
  });
  return Response.json({ checked: expired.length });
}
