export type CurrencyCode =
  | "AUD"
  | "INR"
  | "USD"
  | "EUR"
  | "GBP"
  | "JPY"
  | "CAD"
  | "CNY"
  | "AED"
  | "SGD";

export type Category = {
  id: number;
  name: string;
  limitAmount: number | null;
  limitCurrency: CurrencyCode | null;
  color: string;
  position: number;
  icon?: string;
  createdAt: string;
};

export type Expense = {
  id: number;
  description: string;
  amount: number;
  currency: CurrencyCode;
  categoryId: number | null;
  expenseDate: string;
  createdAt: string;
  splitExpenseId?: number | null;
  transactionType: "debit" | "credit";
};

export type MonthlyBudget = {
  month: string;
  amount: number;
  currency: CurrencyCode;
};

export type ExpenseFilters = {
  categoryIds?: number[];
  from?: string;
  to?: string;
  minAmount?: number;
  maxAmount?: number;
  currency?: CurrencyCode;
  limit?: number;
};

export type SplitPerson = {
  id: number;
  name: string;
  isSelf: boolean;
  createdAt: string;
};

export type SplitGroup = {
  id: number;
  name: string;
  members: SplitPerson[];
  createdAt: string;
};

export type SplitPayer = {
  personId: number;
  personName: string;
  amountPaid: number;
};

export type SplitShare = {
  personId: number;
  personName: string;
  shareAmount: number;
  settled: boolean;
};

export type SplitExpense = {
  id: number;
  groupId: number;
  description: string;
  totalAmount: number;
  currency: CurrencyCode;
  expenseDate: string;
  categoryId: number | null;
  payers: SplitPayer[];
  shares: SplitShare[];
  createdAt: string;
};

export type OwedEntry = {
  splitExpenseId: number;
  groupId: number;
  description: string;
  groupName: string;
  currency: CurrencyCode;
  owedAmount: number;
  expenseDate: string;
  settled: boolean;
  debtorPersonId: number;
  debtorPersonName: string;
};

export type DebtEntry = {
  splitExpenseId: number;
  groupId: number;
  description: string;
  groupName: string;
  payerName: string;
  payerPersonId: number;
  currency: CurrencyCode;
  debtAmount: number;
  expenseDate: string;
};

export type ImportRow = {
  description: string;
  amount: number;
  currency: CurrencyCode;
  category: string;
  date: string;
  transactionType?: "debit" | "credit";
};

export type ImportError = { row: number; reason: string };
export type ImportResult = { valid: ImportRow[]; errors: ImportError[] };
