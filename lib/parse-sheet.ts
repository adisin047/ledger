import * as XLSX from "xlsx";
import type { ImportResult, ImportRow } from "./types";
import { normalizeCurrency } from "./currency";

const REQUIRED = ["description", "amount", "currency", "category", "date"] as const;

type RawRow = Record<string, unknown>;

export function parseSheet(buffer: ArrayBuffer | Uint8Array): ImportResult {
  const wb = XLSX.read(buffer, { type: "array", cellDates: true });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) return { valid: [], errors: [{ row: 0, reason: "No sheets found in file" }] };
  const sheet = wb.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<RawRow>(sheet, {
    raw: false,
    defval: null,
    blankrows: false,
  });

  if (rows.length === 0) {
    return { valid: [], errors: [{ row: 0, reason: "Sheet is empty (header required)" }] };
  }

  const headerMap = buildHeaderMap(rows[0]);
  const missing = REQUIRED.filter((k) => !headerMap[k]);
  if (missing.length > 0) {
    return {
      valid: [],
      errors: [{ row: 1, reason: `Missing columns: ${missing.join(", ")}` }],
    };
  }

  const valid: ImportRow[] = [];
  const errors: ImportResult["errors"] = [];

  rows.forEach((raw, idx) => {
    const rowNum = idx + 2;
    const result = validateRow(raw, headerMap);
    if ("error" in result) errors.push({ row: rowNum, reason: result.error });
    else valid.push(result.row);
  });

  return { valid, errors };
}

function buildHeaderMap(sample: RawRow): Record<(typeof REQUIRED)[number], string> {
  const map: Record<string, string> = {};
  const keys = Object.keys(sample);
  for (const want of REQUIRED) {
    const found = keys.find((k) => k.trim().toLowerCase() === want);
    if (found) map[want] = found;
  }
  return map as Record<(typeof REQUIRED)[number], string>;
}

function validateRow(
  raw: RawRow,
  hdr: Record<(typeof REQUIRED)[number], string>
): { row: ImportRow } | { error: string } {
  const description = asString(raw[hdr.description]);
  const amountStr = asString(raw[hdr.amount]);
  const currencyStr = asString(raw[hdr.currency]);
  const category = asString(raw[hdr.category]);
  const dateRaw = raw[hdr.date];

  if (!description) return { error: "Description is empty" };
  if (!amountStr) return { error: "Amount is empty" };
  const amount = parseFloat(amountStr.replace(/[, ]/g, ""));
  if (!Number.isFinite(amount)) return { error: `Amount "${amountStr}" is not a number` };
  if (amount <= 0) return { error: "Amount must be greater than zero" };

  if (!currencyStr) return { error: "Currency is empty" };
  const currency = normalizeCurrency(currencyStr);
  if (!currency) return { error: `Currency "${currencyStr}" is not supported` };

  if (!category) return { error: "Category is empty" };

  const date = toIsoDate(dateRaw);
  if (!date) return { error: `Date "${String(dateRaw)}" is not a valid date` };

  return {
    row: {
      description: description.slice(0, 200),
      amount,
      currency,
      category: category.slice(0, 60),
      date,
    },
  };
}

function asString(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" || typeof v === "boolean") return String(v).trim();
  if (v instanceof Date) return v.toISOString();
  return String(v).trim();
}

function toIsoDate(v: unknown): string | null {
  if (v == null || v === "") return null;
  if (v instanceof Date && !isNaN(v.getTime())) {
    return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
  }
  const s = asString(v);
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (valid(y, mo, d)) return `${y}-${pad(mo)}-${pad(d)}`;
  }
  const slash = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (slash) {
    const d = Number(slash[1]);
    const mo = Number(slash[2]);
    const y = Number(slash[3]);
    if (valid(y, mo, d)) return `${y}-${pad(mo)}-${pad(d)}`;
  }
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`;
  }
  return null;
}

function valid(y: number, m: number, d: number): boolean {
  if (y < 1900 || y > 2100) return false;
  if (m < 1 || m > 12) return false;
  if (d < 1 || d > 31) return false;
  return true;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}
