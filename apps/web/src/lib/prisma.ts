import { PrismaClient } from "@prisma/client";

const globalStore = globalThis as typeof globalThis & { prisma?: PrismaClient };
export const prisma = globalStore.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") globalStore.prisma = prisma;
