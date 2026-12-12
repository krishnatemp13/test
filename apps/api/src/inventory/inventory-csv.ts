import {
  INVENTORY_CSV_MAX_ROWS,
  INVENTORY_MAX_QUANTITY,
  INVENTORY_MAX_SKU_LENGTH,
  type InventoryCsvRowErrorDto,
} from "@shopbns/types";

export interface InventoryCsvRow {
  line: number;
  sku: string;
  onHand: number;
}

interface CsvRecord {
  line: number;
  cells: string[];
  malformed: boolean;
}

/** Track record-start line numbers even when a quoted cell spans multiple lines. */
function readRecords(csv: string): CsvRecord[] {
  const source = csv.charCodeAt(0) === 0xfeff ? csv.slice(1) : csv;
  const records: CsvRecord[] = [];
  let line = 1;
  let start = 1;
  let cells: string[] = [];
  let cell = "";
  let mode: "start" | "plain" | "quoted" | "closed" = "start";
  let malformed = false;

  function finishCell() {
    cells.push(cell);
    cell = "";
    mode = "start";
  }

  function finishRecord() {
    if (cells.length > 0 || cell.trim() !== "" || mode === "closed" || malformed) {
      finishCell();
      records.push({ line: start, cells, malformed });
    }
    cells = [];
    cell = "";
    mode = "start";
    malformed = false;
  }

  for (let index = 0; index < source.length; index++) {
    const char = source[index]!;
    if (char === "\r" || char === "\n") {
      const crlf = char === "\r" && source[index + 1] === "\n";
      if (mode === "quoted") {
        cell += crlf ? "\r\n" : char;
        line++;
      } else {
        finishRecord();
        // Header, allowed rows, and the first excess row for its error location.
        if (records.length > INVENTORY_CSV_MAX_ROWS + 1) return records;
        start = ++line;
      }
      if (crlf) index++;
    } else if (mode === "quoted") {
      if (char === '"') {
        if (source[index + 1] === '"') {
          cell += '"';
          index++;
        } else {
          mode = "closed";
        }
      } else {
        cell += char;
      }
    } else if (char === ",") {
      finishCell();
    } else if (mode === "start" && char === '"') {
      mode = "quoted";
    } else {
      if (mode === "closed" || char === '"') malformed = true;
      mode = "plain";
      cell += char;
    }
  }

  if (mode === "quoted") malformed = true;
  finishRecord();
  return records;
}

export function parseInventoryCsv(csv: string): {
  rows: InventoryCsvRow[];
  errors: InventoryCsvRowErrorDto[];
} {
  const records = readRecords(csv);
  const header = records[0];
  if (
    !header ||
    header.malformed ||
    header.cells.length !== 2 ||
    header.cells[0]?.trim().toLowerCase() !== "sku" ||
    header.cells[1]?.trim().toLowerCase() !== "onhand"
  ) {
    return {
      rows: [],
      errors: [
        {
          line: header?.line ?? 1,
          code: "INVALID_HEADER",
          message: "The header must be sku,onHand.",
        },
      ],
    };
  }
  if (records.length === 1) {
    return {
      rows: [],
      errors: [
        {
          line: header.line,
          code: "NO_DATA_ROWS",
          message: "Add at least one stock row after the header.",
        },
      ],
    };
  }
  const firstExcess = records[INVENTORY_CSV_MAX_ROWS + 1];
  if (firstExcess) {
    return {
      rows: [],
      errors: [
        {
          line: firstExcess.line,
          code: "TOO_MANY_ROWS",
          message: `Use at most ${INVENTORY_CSV_MAX_ROWS} stock rows per file.`,
        },
      ],
    };
  }

  const candidates: InventoryCsvRow[] = [];
  const errors: InventoryCsvRowErrorDto[] = [];
  const linesBySku = new Map<string, number[]>();
  for (const { line, cells, malformed } of records.slice(1)) {
    if (malformed) {
      errors.push({
        line,
        code: "MALFORMED_CSV",
        message: "Fix the quoting on this record.",
      });
      continue;
    }
    if (cells.length !== 2) {
      errors.push({
        line,
        code: "INVALID_COLUMNS",
        message: "Enter exactly two columns: sku and onHand.",
      });
      continue;
    }
    const sku = cells[0]!.trim();
    const quantity = cells[1]!.trim();
    if (!sku || sku.length > INVENTORY_MAX_SKU_LENGTH || /[\r\n\0]/.test(sku)) {
      errors.push({
        line,
        code: "INVALID_SKU",
        message: "Enter a valid single-line SKU.",
      });
      continue;
    }
    const lines = linesBySku.get(sku);
    if (lines) lines.push(line);
    else linesBySku.set(sku, [line]);

    const onHand = Number(quantity);
    if (!/^\d+$/.test(quantity) || onHand > INVENTORY_MAX_QUANTITY) {
      errors.push({
        line,
        code: "INVALID_QUANTITY",
        message: `Enter a whole number from 0 to ${INVENTORY_MAX_QUANTITY}.`,
      });
      continue;
    }
    candidates.push({ line, sku, onHand });
  }

  for (const lines of linesBySku.values()) {
    if (lines.length <= 1) continue;
    for (const line of lines) {
      errors.push({
        line,
        code: "DUPLICATE_SKU",
        message: "Include each SKU only once.",
      });
    }
  }
  return {
    rows: candidates.filter(({ sku }) => linesBySku.get(sku)?.length === 1),
    errors: errors.sort((left, right) => left.line - right.line),
  };
}
