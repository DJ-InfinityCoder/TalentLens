import { prisma } from "../src/lib/prisma";
import { hashPassword } from "../src/lib/password";

async function seed() {
  const password = process.env.DEMO_PASSWORD;
  if (!password || password.length < 12 || password.length > 256) {
    throw new Error("Set DEMO_PASSWORD to 12–256 characters before seeding.");
  }
  const email = "demo@talentlens.example";
  const passwordHash = await hashPassword(password);
  await prisma.user.upsert({
    where: { email },
    update: { passwordHash },
    create: { email, passwordHash, name: "Demo Recruiter" },
  });
}

seed()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
