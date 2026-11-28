import { prisma } from "./prisma";
export async function allowRequest(
  userId: string,
  action: string,
  limit: number,
) {
  const minute = Math.floor(Date.now() / 60000);
  const id = [action, userId, minute].join(":");
  const row = await prisma.rateLimit.upsert({
    where: { id },
    create: { id, count: 1, expiresAt: new Date((minute + 1) * 60000) },
    update: { count: { increment: 1 } },
  });
  return row.count <= limit;
}
