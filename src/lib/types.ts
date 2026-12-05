export type AppRole = "admin" | "manager" | "cashier";
export type PaymentMethod = "cash" | "card" | "bank_transfer";

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: "Administrator",
  manager: "Manager",
  cashier: "Cashier",
};

export const ROLE_DESCRIPTIONS: Record<AppRole, string> = {
  admin: "Everything, including branches, staff and reports",
  manager: "Products, receiving stock and sales",
  cashier: "Sales and receipts only",
};

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cash: "Cash",
  card: "Card",
  bank_transfer: "Bank Transfer",
};

export function canManageStock(roles: readonly AppRole[]): boolean {
  return roles.includes("admin") || roles.includes("manager");
}

export function isAdmin(roles: readonly AppRole[]): boolean {
  return roles.includes("admin");
}

export function topRole(roles: readonly AppRole[]): AppRole | null {
  if (roles.includes("admin")) return "admin";
  if (roles.includes("manager")) return "manager";
  if (roles.includes("cashier")) return "cashier";
  return null;
}
