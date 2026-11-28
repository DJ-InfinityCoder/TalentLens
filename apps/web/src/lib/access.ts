import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { notFound, redirect } from "next/navigation";

export async function currentUser() {
  const session = await auth();
  if (!session?.user?.email) redirect("/login");
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
    select: { id: true, name: true, email: true },
  });
  if (!user) redirect("/login");
  return user;
}
export async function ownedJob(id: string) {
  const user = await currentUser();
  const job = await prisma.job.findFirst({
    where: { id, userId: user.id },
    include: { rubrics: { orderBy: { version: "desc" } } },
  });
  if (!job) notFound();
  return job;
}
export async function agent(path: string, body: FormData | object) {
  const form = body instanceof FormData;
  const res = await fetch(process.env.AGENT_SERVICE_URL + path, {
    method: "POST",
    headers: {
      "X-Api-Key": process.env.AGENT_API_KEY ?? "",
      ...(!form && { "Content-Type": "application/json" }),
    },
    body: form ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(90000),
  });
  if (!res.ok)
    throw new Error("Agent service could not complete this request.");
  return res.json();
}
