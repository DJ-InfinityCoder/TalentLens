import { ownedJob } from "@/lib/access";
import { results } from "@/lib/results";
import Compare from "./compare";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ids?: string }>;
}) {
  const j = await ownedJob((await params).id);
  return (
    <Compare
      rows={await results(j.id, { includeStudentDetails: true })}
      initial={((await searchParams).ids ?? "")
        .split(",")
        .filter(Boolean)
        .slice(0, 3)}
    />
  );
}
