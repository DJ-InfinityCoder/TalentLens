import { allowRequest } from "@/lib/limit";
import { ownedJob } from "@/lib/access";
import { intake } from "@/lib/intake";
import { z } from "zod";
import JSZip from "jszip";
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const job = await ownedJob((await params).id);
  if (job.status === "CLOSED")
    return Response.json({ error: "This job is closed." }, { status: 409 });
  if (!(await allowRequest(job.userId, "intake", 120)))
    return Response.json(
      { error: "Too many requests. Retry in a minute." },
      { status: 429 },
    );
  try {
    if (req.headers.get("content-type")?.includes("application/json")) {
      const row = z
        .object({
          url: z.string().max(2048),
          name: z.string().max(200),
          sheetData: z.record(z.string().max(300), z.string().max(300))
            .refine((data) => Object.keys(data).length <= 101).optional(),
        })
        .parse(await req.json());
      await intake(job, row.name, null, row.url, row.sheetData);
    } else {
      const file = (await req.formData()).get("file");
      if (!(file instanceof File) || file.size > 10485760)
        throw new Error("Maximum upload size is 10 MB.");
      const buf = Buffer.from(await file.arrayBuffer());
      if (file.name.toLowerCase().endsWith(".zip")) {
        const zip = await JSZip.loadAsync(buf);
        const entries = Object.values(zip.files).filter((e) => !e.dir);
        if (
          !entries.length ||
          entries.length > 500 ||
          entries.some((e) => !/\.(pdf|docx)$/i.test(e.name))
        )
          throw new Error("ZIP must contain 1–500 PDF or DOCX files.");
        let total = 0;
        const errors: string[] = [];
        for (const entry of entries) {
          const chunks: Buffer[] = [];
          let size = 0;
          for await (const chunk of entry.nodeStream("nodebuffer")) {
            size += chunk.length;
            total += chunk.length;
            if (size > 10485760 || total > 100 * 1048576)
              throw new Error("ZIP expansion limit reached.");
            chunks.push(Buffer.from(chunk));
          }
          try {
            await intake(
              job,
              entry.name.split("/").pop()!,
              Buffer.concat(chunks),
              null,
            );
          } catch (e) {
            errors.push(
              entry.name + ": " + (e instanceof Error ? e.message : "failed"),
            );
          }
        }
        if (errors.length)
          return Response.json({ error: errors.join("\n") }, { status: 422 });
      } else await intake(job, file.name, buf, null);
    }
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : "Import failed" },
      { status: 400 },
    );
  }
}
