import type { CurrencyCode } from "./types";

export const DEFAULT_CURRENCY: CurrencyCode = "AUD";

export const CURRENCIES: { code: CurrencyCode; symbol: string; label: string }[] = [
  { code: "AUD", symbol: "A$",  label: "Australian Dollar" },
  { code: "INR", symbol: "₹",   label: "Indian Rupee" },
  { code: "USD", symbol: "$",   label: "US Dollar" },
  { code: "EUR", symbol: "€",   label: "Euro" },
  { code: "GBP", symbol: "£",   label: "British Pound" },
  { code: "JPY", symbol: "¥",   label: "Japanese Yen" },
  { code: "CAD", symbol: "C$",  label: "Canadian Dollar" },
  { code: "CNY", symbol: "¥",   label: "Chinese Yuan" },
  { code: "AED", symbol: "د.إ", label: "UAE Dirham" },
  { code: "SGD", symbol: "S$",  label: "Singapore Dollar" },
];

const CODES = new Set(CURRENCIES.map((c) => c.code));

export function isCurrencyCode(value: string): value is CurrencyCode {
  return CODES.has(value as CurrencyCode);
}

export function normalizeCurrency(raw: string): CurrencyCode | null {
  const upper = raw.trim().toUpperCase();
  return isCurrencyCode(upper) ? upper : null;
}

export function symbolOf(code: CurrencyCode): string {
  return CURRENCIES.find((c) => c.code === code)?.symbol ?? code;
}

export function formatAmount(amount: number, currency: CurrencyCode): string {
  const fractionDigits = currency === "JPY" ? 0 : 2;
  const formatted = amount.toLocaleString("en-US", {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
  return `${symbolOf(currency)}${formatted}`;
}
