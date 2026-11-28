import { currentUser } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { driveId } from "@/lib/screening";
import { readOriginal } from "@/lib/storage";

const privateHeaders = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string; cid: string }> },
) {
  const [{ id, cid }, user] = await Promise.all([params, currentUser()]);
  const candidate = await prisma.candidate.findFirst({
    where: { id: cid, jobId: id, job: { userId: user.id } },
    select: { displayId: true, sourceUrl: true, filePath: true, mimeType: true },
  });
  const unavailable = () => new Response("Original resume unavailable.", {
    status: 404, headers: privateHeaders,
  });
  if (!candidate) return unavailable();

  if (candidate.sourceUrl) {
    const fileId = driveId(candidate.sourceUrl);
    if (!fileId) return unavailable();
    const viewer = new URL(`https://drive.google.com/file/d/${fileId}/view`);
    const resourceKey = new URL(candidate.sourceUrl).searchParams.get("resourcekey");
    if (resourceKey) viewer.searchParams.set("resourcekey", resourceKey);
    return new Response(null, {
      status: 302, headers: { ...privateHeaders, Location: viewer.href },
    });
  }

  const pdf = candidate.mimeType === "application/pdf";
  const docx = candidate.mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (!candidate.filePath || (!pdf && !docx)) return unavailable();
  try {
    const bytes = await readOriginal(candidate.filePath);
    if (pdf && Buffer.from(bytes.subarray(0, 5)).toString() !== "%PDF-") return unavailable();
    const name = encodeURIComponent(candidate.displayId.replace(/[^\w-]/g, "_"));
    return new Response(bytes, {
      headers: {
        ...privateHeaders,
        "Content-Type": candidate.mimeType,
        "Content-Disposition": `${pdf ? "inline" : "attachment"}; filename="${name}.${pdf ? "pdf" : "docx"}"`,
      },
    });
  } catch {
    return unavailable();
  }
}
