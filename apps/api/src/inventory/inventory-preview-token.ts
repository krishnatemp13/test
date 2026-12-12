import { createHmac, timingSafeEqual } from "node:crypto";
import type { CsvStockRow } from "./inventory.repository";

const PREVIEW_TTL_MS = 10 * 60 * 1000;

function mac(key: string, domain: string, value: unknown): string {
  return createHmac("sha256", key)
    .update(JSON.stringify([`inventory-csv:${domain}:v1`, value]))
    .digest("base64url");
}

// Rows arrive in variant-ID order. Sign all rows, including rows whose on-hand will not change.
export function csvStockFingerprint(key: string, rows: CsvStockRow[]): string {
  return mac(
    key,
    "stock",
    rows.map((row) => [
      row.variantId,
      row.productId,
      row.sku,
      row.variantStatus,
      row.onHand,
      row.held,
      row.lowStockLevel,
      row.version,
      row.updatedAt.toISOString(),
    ]),
  );
}

export function makePreviewToken(
  key: string,
  adminId: string,
  csv: string,
  stock: CsvStockRow[],
  now = Date.now(),
): {
  previewToken: string;
  expiresAt: string;
} {
  const expiry = now + PREVIEW_TTL_MS;
  const fingerprint = csvStockFingerprint(key, stock);
  const signature = mac(key, "preview", [adminId, csv, expiry, fingerprint]);
  return {
    previewToken: `${expiry}.${fingerprint}.${signature}`,
    expiresAt: new Date(expiry).toISOString(),
  };
}

export function verifyPreviewToken(
  key: string,
  adminId: string,
  csv: string,
  token: string,
  now = Date.now(),
): {
  expiry: number;
  fingerprint: string;
} | null {
  const [time, fingerprint, signature, extra] = token.split(".");
  if (
    !time ||
    !fingerprint ||
    !signature ||
    extra !== undefined ||
    !/^\d{13}$/.test(time) ||
    !/^[A-Za-z0-9_-]{43}$/.test(fingerprint) ||
    !/^[A-Za-z0-9_-]{43}$/.test(signature)
  )
    return null;
  const expiry = Number(time);
  if (expiry <= now) return null;
  const expected = mac(key, "preview", [adminId, csv, expiry, fingerprint]);
  if (!timingSafeEqual(Buffer.from(signature, "ascii"), Buffer.from(expected, "ascii")))
    return null;
  return { expiry, fingerprint };
}
