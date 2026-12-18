// Names the server and the bank pages share. No server-only imports.

export type BankType = "current" | "savings" | "overdraft" | "cash";
export const BANK_TYPES: Record<BankType, string> = {
  current: "Current account",
  savings: "Savings account",
  overdraft: "Overdraft",
  cash: "Cash in hand",
};

export const MONEY_IN = ["Online ticket payout", "Show collection", "Advertising", "Own money or loan", "Other money in"];
export const MONEY_OUT = [
  "Bank charge", "Salaries", "Electricity", "Rent", "Canteen stock", "Repairs", "Tax (GST or TDS)", "Own drawings or loan", "Other money out",
];
