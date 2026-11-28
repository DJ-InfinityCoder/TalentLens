import { PDFDocument, StandardFonts } from "pdf-lib";
import { z } from "zod";
import { ownedJob } from "@/lib/access";
import { results } from "@/lib/results";
import { prisma } from "@/lib/prisma";
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const job = await ownedJob((await params).id);
  const parsed = z
    .object({
      format: z.enum(["csv", "pdf"]),
      ids: z.array(z.string()).max(10000),
    })
    .safeParse(await req.json());
  if (!parsed.success) return new Response(null, { status: 400 });
  const ids = new Set(parsed.data.ids);
  const all = await results(job.id, { includeResumeLinks: true });
  const data = [
    [
      "Rank",
      "Candidate",
      "Score",
      "Technical",
      "Impact",
      "Potential",
      "Tier",
      "Criteria",
      "Flags",
      "Status",
      "Decision",
      "Resume links",
    ],
    ...all.flatMap((r, i) =>
      ids.has(r.id)
        ? [
            [
              i + 1,
              r.displayId,
              r.score,
              r.technical,
              r.impact,
              r.potential,
              r.tier,
              r.checks
                .map((c) => [c.rule, c.status, c.source, c.evidence].filter(Boolean).join(" · "))
                .join(" | "),
              r.flags,
              r.status,
              r.decision,
              r.resumeLinks.map((link) => `${link.label}: ${link.url}`).join(" | "),
            ].map((x) => String(x ?? "")),
          ]
        : [],
    ),
  ];
  let body: BodyInit;
  if (parsed.data.format === "csv") {
    body =
      "\uFEFF" +
      data
        .map((row) =>
          row
            .map(
              (cell) =>
                '"' +
                (/^[=+@\-\t\r]/.test(cell) ? "'" : "") +
                cell.replaceAll('"', '""') +
                '"',
            )
            .join(","),
        )
        .join("\r\n");
  } else {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    let page = doc.addPage();
    let y = 790;
    function line(text: string) {
      for (const part of text
        .replace(/[^\x20-\x7e]/g, " ")
        .match(/.{1,90}/g) ?? [""]) {
        if (y < 50) {
          page = doc.addPage();
          y = 790;
        }
        page.drawText(part, { x: 40, y, size: 10, font });
        y -= 16;
      }
    }
    line(job.title);
    for (const row of data.slice(1)) {
      line("");
      row.forEach((v, i) => line(data[0][i] + ": " + v));
    }
    body = new Uint8Array(await doc.save()).buffer;
  }
  await prisma.auditLog.create({
    data: {
      jobId: job.id,
      userId: job.userId,
      action: "EXPORT",
      metadata: { format: parsed.data.format, count: data.length - 1 },
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type":
        parsed.data.format === "csv"
          ? "text/csv;charset=utf-8"
          : "application/pdf",
      "Content-Disposition":
        "attachment; filename=talentlens." + parsed.data.format,
    },
  });
}
