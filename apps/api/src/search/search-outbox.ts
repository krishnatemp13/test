import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";

/** Call inside the same transaction as the catalogue or inventory change. */
export async function markSearchProducts(
  tx: Prisma.TransactionClient,
  productIds: readonly string[],
): Promise<void> {
  // Consistent lock order when overlapping publisher transactions dirty the same products.
  const ids = [...new Set(productIds)].sort();
  if (!ids.length) return;
  const revision = randomUUID();
  const now = new Date();
  for (let offset = 0; offset < ids.length; offset += 500) {
    const rows = ids
      .slice(offset, offset + 500)
      .map((id) => Prisma.sql`(${id}, ${revision}, ${now}, ${now})`);
    await tx.$executeRaw`
      INSERT INTO "SearchOutbox" ("productId", "revision", "requestedAt", "availableAt")
      VALUES ${Prisma.join(rows)}
      ON CONFLICT ("productId") DO UPDATE SET
        "revision" = EXCLUDED."revision",
        "requestedAt" = EXCLUDED."requestedAt",
        "availableAt" = EXCLUDED."availableAt",
        "attempts" = 0,
        "lastFailureCode" = NULL,
        "lastFailedAt" = NULL
    `;
  }
}
