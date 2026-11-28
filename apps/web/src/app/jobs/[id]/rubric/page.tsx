import { ownedJob } from "@/lib/access";
import { defaultRubric, rubricSchema, biasSchema } from "@/lib/screening";
import Editor from "./editor";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const job = await ownedJob((await params).id);
  const latest = job.rubrics[0];
  return (
    <Editor
      id={job.id}
      version={latest?.version ?? 0}
      draftRevision={job.updatedAt.toISOString()}
      canGenerate={!job.activeRubricId && latest?.version === 0 && !latest.approvedAt && job.status !== "CLOSED"}
      initial={rubricSchema.catch(defaultRubric).parse(latest?.content)}
      findings={biasSchema.catch([]).parse(latest?.biasFindings)}
      description={job.jdText}
      closed={job.status === "CLOSED"}
    />
  );
}
