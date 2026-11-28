import { ownedJob } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import Tabs from "./tabs";
import { CloseJobDialog } from "./close-job-dialog";
export default async function Layout({
  params,
  children,
}: {
  params: Promise<{ id: string }>;
  children: React.ReactNode;
}) {
  const { id } = await params;
  const job = await ownedJob(id);

  async function changeJobStatus(target: "close" | "reopen") {
    "use server";
    const current = await ownedJob(id);
    if ((target === "close") === (current.status === "CLOSED")) return;
    await prisma.$transaction(async (tx) => {
      let status: "CLOSED" | "DRAFT" | "RUBRIC_READY" | "ACTIVE" = "CLOSED";
      if (target === "reopen") {
        const lastClose = await tx.auditLog.findFirst({
          where: { jobId: id, userId: current.userId, action: "JOB_CLOSED" },
          orderBy: { createdAt: "desc" },
          select: { metadata: true },
        });
        const previous = z.object({
          previousStatus: z.enum(["DRAFT", "RUBRIC_READY", "ACTIVE"]),
        }).safeParse(lastClose?.metadata);
        status = previous.success ? previous.data.previousStatus
          : current.activeRubricId ? "ACTIVE" : current.rubrics.length ? "RUBRIC_READY" : "DRAFT";
      }
      const { count } = await tx.job.updateMany({
        where: { id, userId: current.userId, status: current.status },
        data: { status },
      });
      if (count) {
        await tx.auditLog.create({
          data: {
            jobId: id, userId: current.userId,
            action: target === "close" ? "JOB_CLOSED" : "JOB_REOPENED",
            metadata: { previousStatus: current.status, status },
          },
        });
      }
    });
    revalidatePath("/jobs");
    revalidatePath(`/jobs/${id}`, "layout");
  }
  return (
    <>
      <header className="page-head job-heading">
        <div>
          <h1>{job.title}</h1>
        </div>
        <div className="actions">
          {job.status === "CLOSED" ? (
            <form action={changeJobStatus.bind(null, "reopen")}>
              <button className="secondary" type="submit">Reopen job</button>
            </form>
          ) : (
            <CloseJobDialog action={changeJobStatus.bind(null, "close")} />
          )}
        </div>
      </header>
      <Tabs id={job.id} />
      {children}
    </>
  );
}
