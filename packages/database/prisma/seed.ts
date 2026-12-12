import { PrismaClient, AdminRole, AdminStatus } from "@prisma/client";
import * as argon2 from "argon2";
import * as dotenv from "dotenv";
import * as path from "path";

dotenv.config({ path: path.resolve(__dirname, "..", ".env") });

const prisma = new PrismaClient();

async function main() {
  const email = process.env.SEED_ADMIN_EMAIL ?? "owner@shopbns.local";
  const password = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe!Dev123";
  const name = process.env.SEED_ADMIN_NAME ?? "Dev Owner";

  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  await prisma.adminUser.upsert({
    where: { email },
    update: { name, status: AdminStatus.ACTIVE },
    create: {
      email,
      name,
      passwordHash,
      role: AdminRole.OWNER,
      status: AdminStatus.ACTIVE,
    },
  });

  console.info("[seed] owner ready:", email);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
