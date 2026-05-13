import { z } from "zod";
import { CURRENCIES } from "./currency";
import type { CurrencyCode } from "./types";

const currencyCodes = CURRENCIES.map((c) => c.code) as [CurrencyCode, ...CurrencyCode[]];

export const currencyEnum = z.enum(currencyCodes);

export const expenseInputSchema = z.object({
  description: z.string().trim().min(1, "Description is required").max(200),
  amount: z.number().positive("Amount must be greater than zero").finite(),
  currency: currencyEnum,
  categoryId: z.number().int().positive().nullable(),
  expenseDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
});

export const expensePatchSchema = expenseInputSchema.partial();

export const categoryInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(60),
  limitAmount: z.number().positive().finite().nullable().optional(),
  limitCurrency: currencyEnum.nullable().optional(),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Color must be hex like #aabbcc")
    .optional(),
});

export const categoryPatchSchema = categoryInputSchema.partial();

export const budgetInputSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/, "Month must be YYYY-MM"),
  amount: z.number().positive().finite(),
  currency: currencyEnum,
});

export type ExpenseInput = z.infer<typeof expenseInputSchema>;
export type CategoryInput = z.infer<typeof categoryInputSchema>;
export type BudgetInput = z.infer<typeof budgetInputSchema>;

// ── Split ────────────────────────────────────────────────────────────────────

export const splitPersonInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
});

export const splitGroupInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  memberIds: z.array(z.number().int().positive()).min(1),
});

export const splitGroupPatchSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  memberIds: z.array(z.number().int().positive()).optional(),
});

const splitPayerSchema = z.object({
  personId: z.number().int().positive(),
  amountPaid: z.number().positive(),
});

const splitShareSchema = z.object({
  personId: z.number().int().positive(),
  shareAmount: z.number().positive(),
});

export const splitExpenseInputSchema = z.object({
  groupId: z.number().int().positive(),
  description: z.string().trim().min(1).max(200),
  totalAmount: z.number().positive(),
  currency: currencyEnum,
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  categoryId: z.number().int().positive().nullable().optional(),
  payers: z.array(splitPayerSchema).min(1),
  shares: z.array(splitShareSchema).min(1),
});

export const splitExpensePatchSchema = splitExpenseInputSchema.partial().omit({ groupId: true });

export type SplitPersonInput = z.infer<typeof splitPersonInputSchema>;
export type SplitGroupInput = z.infer<typeof splitGroupInputSchema>;
export type SplitGroupPatch = z.infer<typeof splitGroupPatchSchema>;
export type SplitExpenseInput = z.infer<typeof splitExpenseInputSchema>;
export type SplitExpensePatch = z.infer<typeof splitExpensePatchSchema>;
