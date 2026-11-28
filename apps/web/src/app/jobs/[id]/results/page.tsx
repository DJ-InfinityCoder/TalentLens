import { ownedJob } from "@/lib/access";
import { results } from "@/lib/results";
import Table from "./table";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const job = await ownedJob((await params).id);
  return <Table id={job.id} rows={await results(job.id, { includeStudentDetails: true })} />;
}
