import { allowRequest } from "@/lib/limit";
import { z } from "zod";
import { agent, currentUser } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { biasSchema, defaultRubric, rubricSchema } from "@/lib/screening";
export async function POST(request: Request) {
  const user = await currentUser();
  if (!(await allowRequest(user.id, "jobs", 10)))
    return Response.json(
      { error: "Too many requests. Retry in a minute." },
      { status: 429 },
    );
  const form = await request.formData();
  let jd = form.get("jdText");
  const file = form.get("file");
  try {
    if (file instanceof File && file.size) {
      if (file.size > 10485760)
        return Response.json({ error: "File exceeds 10 MB." }, { status: 400 });
      const upload = new FormData();
      upload.set("file", file);
      jd = (await agent("/v1/documents/text", upload)).text;
    }
    const parsed = z
      .object({
        title: z.string().trim().min(2).max(150),
        jdText: z.string().trim().min(20).max(60000),
      })
      .safeParse({ title: form.get("title"), jdText: jd });
    if (!parsed.success)
      return Response.json(
        {
          error: "Enter a job title and at least 20 characters of description.",
        },
        { status: 400 },
      );
    const manual = form.get("mode") === "manual";
    const draft = manual
      ? { rubric: defaultRubric, biasFindings: [] }
      : await agent("/v1/rubric/generate", { jdText: parsed.data.jdText });
    const content = rubricSchema.parse(draft.rubric);
    const findings = biasSchema.parse(draft.biasFindings);
    const job = await prisma.job.create({
      data: {
        userId: user.id,
        ...parsed.data,
        status: "RUBRIC_READY",
        rubrics: { create: { version: 0, content, biasFindings: findings } },
      },
    });
    return Response.json({ id: job.id });
  } catch {
    return Response.json(
      {
        error:
          "Generation or document parsing failed. Check service configuration or create a manual rubric from pasted text.",
      },
      { status: 422 },
    );
  }
}
