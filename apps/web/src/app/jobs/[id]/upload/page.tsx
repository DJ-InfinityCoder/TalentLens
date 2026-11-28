import Link from "next/link";
import { ownedJob } from "@/lib/access";
import Intake from "./intake";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const job = await ownedJob((await params).id);
  if (job.status === "CLOSED")
    return <div className="panel pad">Intake is closed for this job.</div>;
  return job.activeRubricId ? (
    <Intake id={job.id} />
  ) : (
    <div className="panel pad">
      <h2>Approve a rubric before intake</h2>
      <Link href={"/jobs/" + job.id + "/rubric"}>Review rubric →</Link>
    </div>
  );
}
