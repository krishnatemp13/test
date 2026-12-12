import { Prisma } from "@prisma/client";
import {
  INVENTORY_MAX_QUANTITY,
  inventoryStockStatus,
  type InventoryHistoryDto,
  type InventoryHistoryQuery,
  type InventoryItemDto,
  type InventoryListDto,
  type InventoryListQuery,
  type InventoryMovementDto,
} from "@shopbns/types";

type Reader = Pick<Prisma.TransactionClient, "$queryRaw">;
type InventoryRow = Omit<
  InventoryItemDto,
  "available" | "options" | "stockStatus" | "updatedAt"
> & {
  options: Prisma.JsonValue;
  updatedAt: Date;
};
export type MovementRow = Omit<InventoryMovementDto, "actorName" | "createdAt"> & {
  actorName?: string | null;
  createdAt: Date;
};
export type CsvStockRow = Pick<
  InventoryRow,
  | "variantId"
  | "variantStatus"
  | "productId"
  | "sku"
  | "onHand"
  | "held"
  | "lowStockLevel"
  | "version"
  | "updatedAt"
>;
export interface CsvStockChange {
  stock: CsvStockRow;
  finalOnHand: number;
}

const itemSelect = Prisma.sql`
  SELECT i."variantId", i."onHand", i."held", i."lowStockLevel", i."version", i."updatedAt",
         v."sku", v."status"::text AS "variantStatus", v."options", v."productId", p."name" AS "productName"
  FROM "Inventory" AS i
  JOIN "ProductVariant" AS v ON v."id" = i."variantId"
  JOIN "Product" AS p ON p."id" = v."productId"
`;

export function toInventoryItem(row: InventoryRow): InventoryItemDto {
  const { options, updatedAt, ...item } = row;
  const available = item.onHand - item.held;
  return {
    ...item,
    options:
      options && typeof options === "object" && !Array.isArray(options)
        ? Object.fromEntries(
            Object.entries(options).filter(
              (entry): entry is [string, string] => typeof entry[1] === "string",
            ),
          )
        : {},
    available,
    stockStatus: inventoryStockStatus(available, item.lowStockLevel),
    updatedAt: updatedAt.toISOString(),
  };
}

export function toMovement(row: MovementRow): InventoryMovementDto {
  return {
    ...row,
    actorName: row.actorName ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listInventory(
  db: Reader,
  { cursor, q, status, pageSize }: InventoryListQuery,
): Promise<InventoryListDto> {
  const size = pageSize ? Number(pageSize) : 25;
  const conditions: Prisma.Sql[] = [];
  if (cursor) conditions.push(Prisma.sql`i."variantId" > ${cursor}`);
  if (q) {
    const search = `%${q.replace(/[!%_]/g, "!$&")}%`;
    conditions.push(
      Prisma.sql`(v."sku" ILIKE ${search} ESCAPE '!' OR p."name" ILIKE ${search} ESCAPE '!')`,
    );
  }
  if (status === "SOLD_OUT") conditions.push(Prisma.sql`i."onHand" = i."held"`);
  if (status === "LOW_STOCK")
    conditions.push(
      Prisma.sql`i."onHand" > i."held" AND i."onHand" - i."held" <= i."lowStockLevel"`,
    );
  if (status === "IN_STOCK")
    conditions.push(Prisma.sql`i."onHand" - i."held" > i."lowStockLevel"`);

  const rows = await db.$queryRaw<InventoryRow[]>`
    ${itemSelect}
    ${conditions.length ? Prisma.sql`WHERE ${Prisma.join(conditions, " AND ")}` : Prisma.empty}
    ORDER BY i."variantId" ASC
    LIMIT ${size + 1}
  `;
  const items = rows.slice(0, size).map(toInventoryItem);
  return { items, nextCursor: rows.length > size ? items.at(-1)!.variantId : null };
}

export async function findInventory(
  db: Reader,
  variantId: string,
): Promise<InventoryRow | undefined> {
  const [row] = await db.$queryRaw<
    InventoryRow[]
  >`${itemSelect} WHERE i."variantId" = ${variantId}`;
  return row;
}

export async function listMovements(
  db: Reader,
  variantId: string,
  { cursor, pageSize }: InventoryHistoryQuery,
): Promise<InventoryHistoryDto> {
  const size = pageSize ? Number(pageSize) : 25;
  const rows = await db.$queryRaw<MovementRow[]>`
    SELECT m."id", m."variantId", m."previousOnHand", m."delta", m."finalOnHand",
           m."reason"::text AS "reason", m."note", m."actorType", m."actorId", m."createdAt", a."name" AS "actorName"
    FROM "StockMovement" AS m
    LEFT JOIN "AdminUser" AS a ON m."actorType" = 'ADMIN' AND a."id" = m."actorId"
    WHERE m."variantId" = ${variantId}
    ${
      cursor
        ? Prisma.sql`AND (m."createdAt", m."id") < (
      SELECT "createdAt", "id" FROM "StockMovement" WHERE "id" = ${cursor} AND "variantId" = ${variantId}
    )`
        : Prisma.empty
    }
    ORDER BY m."createdAt" DESC, m."id" DESC
    LIMIT ${size + 1}
  `;
  const movements = rows.slice(0, size).map(toMovement);
  return { movements, nextCursor: rows.length > size ? movements.at(-1)!.id : null };
}

export async function loadCsvStock(
  db: Reader,
  skus: string[],
  lock = false,
): Promise<CsvStockRow[]> {
  if (!skus.length) return [];
  return db.$queryRaw<CsvStockRow[]>`
    SELECT i."variantId", i."onHand", i."held", i."lowStockLevel", i."version", i."updatedAt",
           v."sku", v."status"::text AS "variantStatus", v."productId"
    FROM "ProductVariant" AS v
    JOIN "Inventory" AS i ON i."variantId" = v."id"
    WHERE v."sku" IN (${Prisma.join(skus)})
    ORDER BY v."id" ASC
    ${lock ? Prisma.sql`FOR NO KEY UPDATE OF v, i` : Prisma.empty}
  `;
}

export async function adjustOnHand(db: Reader, row: InventoryRow, delta: number) {
  const [updated] = await db.$queryRaw<
    Pick<InventoryRow, "onHand" | "version" | "updatedAt">[]
  >`
    UPDATE "Inventory"
    SET "onHand" = ("onHand"::bigint + ${delta}::bigint)::integer,
        "version" = "version" + 1, "updatedAt" = statement_timestamp() AT TIME ZONE 'UTC'
    WHERE "variantId" = ${row.variantId} AND "version" = ${row.version}::integer
      AND "onHand" = ${row.onHand}::integer AND "held" = ${row.held}::integer
      AND "version" < ${INVENTORY_MAX_QUANTITY}::integer
      AND "onHand"::bigint + ${delta}::bigint BETWEEN "held" AND ${INVENTORY_MAX_QUANTITY}::bigint
    RETURNING "onHand", "version", "updatedAt"
  `;
  return updated;
}

export async function applyCsvStock(
  tx: Pick<Prisma.TransactionClient, "$executeRaw">,
  changes: CsvStockChange[],
): Promise<number> {
  if (!changes.length) return 0;
  const targets = changes.map(
    ({ stock, finalOnHand }) => Prisma.sql`
    (${stock.variantId}::text, ${stock.version}::integer, ${stock.onHand}::integer, ${stock.held}::integer, ${finalOnHand}::integer)
  `,
  );
  return tx.$executeRaw`
    UPDATE "Inventory" AS i
    SET "onHand" = target.final, "version" = i."version" + 1,
        "updatedAt" = statement_timestamp() AT TIME ZONE 'UTC'
    FROM (VALUES ${Prisma.join(targets)}) AS target(variant_id, version, previous, held, final)
    WHERE i."variantId" = target.variant_id AND i."version" = target.version
      AND i."onHand" = target.previous AND i."held" = target.held
      AND i."version" < ${INVENTORY_MAX_QUANTITY}::integer AND target.final >= i."held"
  `;
}
