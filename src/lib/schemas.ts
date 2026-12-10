import { z } from "zod";

import { BARCODE_PATTERN } from "./barcode";

const text = (label: string, max: number) =>
  z.string().trim().min(1, `${label} is required`).max(max, `${label} must be ${max} characters or fewer`);

export const productSchema = z.object({
  id: z.string().uuid().optional(),
  brandName: text("Brand name", 150),
  genericName: text("Generic name", 150),
  category: text("Category", 80),
  sku: text("SKU", 60).regex(/^[A-Za-z0-9._\-/]+$/, "SKU can only use letters, numbers, dots, dashes and slashes"),
  barcode: z
    .string()
    .trim()
    .toUpperCase()
    .refine((value) => value === "" || BARCODE_PATTERN.test(value), "Barcode must be 3 to 60 letters or numbers, without spaces"),
  packSize: text("Pack size", 60),
  sellingPrice: z.number({ message: "Selling price is required" }).positive("Selling price must be above zero").max(100_000_000),
  reorderThreshold: z.number({ message: "Reorder level is required" }).int("Reorder level must be a whole number").min(0).max(1_000_000),
  isActive: z.boolean(),
});
export type ProductInput = z.infer<typeof productSchema>;

export const branchSchema = z.object({
  id: z.string().uuid().optional(),
  name: text("Branch name", 100),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,6}$/, "Code must be 2 to 6 letters or numbers"),
  address: z.string().trim().max(250),
  phone: z.string().trim().max(40),
  isActive: z.boolean(),
});
export type BranchInput = z.infer<typeof branchSchema>;

export const receiveStockSchema = z.object({
  productId: z.string().uuid("Choose a product"),
  branchId: z.string().uuid("Choose a branch"),
  batchNumber: text("Batch number", 60),
  quantity: z.number({ message: "Quantity is required" }).int("Quantity must be a whole number").positive("Quantity must be above zero").max(10_000_000),
  purchaseCost: z.number({ message: "Purchase cost is required" }).min(0, "Purchase cost cannot be negative").max(100_000_000),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose an expiry date"),
  supplierId: z.string().uuid().optional(),
});
export type ReceiveStockInput = z.infer<typeof receiveStockSchema>;

export const checkoutSchema = z.object({
  branchId: z.string().uuid("Choose a branch"),
  paymentMethod: z.enum(["cash", "card", "bank_transfer"]),
  customerName: z.string().trim().max(120).optional(),
  customerId: z.string().uuid().optional(),
  amountTendered: z.number().min(0).max(1_000_000_000).optional(),
  items: z
    .array(z.object({ productId: z.string().uuid(), quantity: z.number().int().positive().max(1_000_000) }))
    .min(1, "The cart is empty")
    .max(200),
});
export type CheckoutInput = z.infer<typeof checkoutSchema>;

export const supplierSchema = z.object({
  id: z.string().uuid().optional(),
  name: text("Supplier name", 150),
  contactPerson: z.string().trim().max(120),
  phone: z.string().trim().max(40),
  email: z
    .string()
    .trim()
    .max(255)
    .refine((value) => value === "" || /^\S+@\S+\.\S+$/.test(value), "Enter a valid email address"),
  address: z.string().trim().max(250),
  isActive: z.boolean(),
});
export type SupplierInput = z.infer<typeof supplierSchema>;

export const customerSchema = z.object({
  id: z.string().uuid().optional(),
  name: text("Customer name", 120),
  phone: z.string().trim().max(40),
  address: z.string().trim().max(250),
  notes: z.string().trim().max(500),
});
export type CustomerInput = z.infer<typeof customerSchema>;

export const EXPENSE_CATEGORIES = [
  "Rent",
  "Salaries",
  "Fuel",
  "Electricity",
  "Transport",
  "Repairs & maintenance",
  "Office supplies",
  "Taxes & levies",
  "Other",
] as const;

const dayString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date");

export const expenseSchema = z.object({
  branchId: z.string().uuid("Choose a branch"),
  category: text("Category", 60),
  description: z.string().trim().max(250),
  amount: z.number({ message: "Amount is required" }).positive("Amount must be above zero").max(1_000_000_000),
  expenseDate: dayString,
});
export type ExpenseInput = z.infer<typeof expenseSchema>;

const counted = (label: string) =>
  z.number({ message: `${label} is required (enter 0 if none)` }).min(0, `${label} cannot be negative`).max(1_000_000_000);

export const closingSchema = z.object({
  branchId: z.string().uuid("Choose a branch"),
  date: dayString,
  countedCash: counted("Cash counted"),
  countedCard: counted("Card total"),
  countedTransfer: counted("Transfer total"),
  notes: z.string().trim().max(500),
});
export type ClosingInput = z.infer<typeof closingSchema>;

export const roleSchema = z.enum(["admin", "manager", "cashier"]);

export const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(255),
  role: roleSchema,
});

export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Please check the form";
}

/** Keeps letters, numbers, spaces and dashes so a search term is safe inside a filter. */
export function cleanSearch(value: string | undefined): string {
  return (value ?? "")
    .replace(/[^\p{L}\p{N}\s._/-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}
