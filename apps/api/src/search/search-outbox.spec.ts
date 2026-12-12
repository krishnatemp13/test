import type { Prisma } from "@prisma/client";
import { markSearchProducts } from "./search-outbox";

it("marks on the supplied transaction, deduplicates IDs, resets retries and issues a new revision", async () => {
  const execute = jest.fn(async (_parts: TemplateStringsArray, _rows: Prisma.Sql) => 2);
  const tx = { $executeRaw: execute } as unknown as Prisma.TransactionClient;
  await markSearchProducts(tx, []);
  expect(execute).not.toHaveBeenCalled();
  await markSearchProducts(tx, ["product-2", "product-1", "product-2"]);
  const first = execute.mock.calls[0];
  expect(first?.[0].join("")).toContain('ON CONFLICT ("productId") DO UPDATE');
  expect(first?.[0].join("")).toContain('"attempts" = 0');
  expect(first?.[1].values).toEqual([
    "product-1",
    expect.any(String),
    expect.any(Date),
    expect.any(Date),
    "product-2",
    expect.any(String),
    expect.any(Date),
    expect.any(Date),
  ]);
  await markSearchProducts(tx, ["product-1"]);
  expect(execute.mock.calls[1]?.[1].values[1]).not.toBe(first?.[1].values[1]);
});
