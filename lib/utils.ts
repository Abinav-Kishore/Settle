export const CASE_STATUSES = [
  "outstanding",
  "overdue",
  "notice_preparation",
  "notice_sent",
  "negotiation",
  "payment_received",
  "closed",
] as const;

export type CaseStatus = (typeof CASE_STATUSES)[number];

export const CASE_STATUS_LABEL: Record<CaseStatus, string> = {
  outstanding: "Outstanding",
  overdue: "Overdue",
  notice_preparation: "Notice preparation",
  notice_sent: "Notice sent",
  negotiation: "Negotiation",
  payment_received: "Payment received",
  closed: "Closed",
};

export const DOCUMENT_CATEGORIES = [
  "invoice",
  "purchase_order",
  "delivery_receipt",
  "payment_confirmation",
  "email",
  "contract",
  "other",
] as const;

export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export const CATEGORY_LABEL: Record<DocumentCategory, string> = {
  invoice: "Invoice",
  purchase_order: "Purchase order",
  delivery_receipt: "Delivery receipt",
  payment_confirmation: "Payment confirmation",
  email: "Email correspondence",
  contract: "Agreement / contract",
  other: "Other supporting document",
};

export type InvoiceStatus = "unpaid" | "partial" | "paid" | "overdue";

export function invoiceStatus(amountPaise: number, paidPaise: number, dueDate: string): InvoiceStatus {
  if (paidPaise >= amountPaise) return "paid";
  if (isPast(dueDate)) return "overdue";
  if (paidPaise > 0) return "partial";
  return "unpaid";
}

export const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
  unpaid: "Unpaid",
  partial: "Part paid",
  paid: "Paid",
  overdue: "Overdue",
};

export function isPast(dateIso: string): boolean {
  return dateIso < new Date().toISOString().slice(0, 10);
}

export function daysPastDue(dueDate: string): number {
  const due = Date.parse(`${dueDate}T00:00:00Z`);
  const today = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  return Math.max(0, Math.floor((today - due) / 86_400_000));
}

export function daysUntil(dateIso: string): number {
  const target = Date.parse(`${dateIso}T00:00:00Z`);
  const today = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  return Math.floor((target - today) / 86_400_000);
}

export const inr = (v: number) => `₹${Math.round(v).toLocaleString("en-IN")}`;

/** Money is stored as integer paise. */
export function formatINR(paise: number): string {
  return `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;
}

export function formatAmount(paise: number): string {
  return (paise / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatDate(dateIso: string): string {
  const d = new Date(`${dateIso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateIso;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Parse a user-entered rupee amount ("1,25,000.50") into paise. */
export function parseRupees(value: string | number): number | null {
  const raw = String(value).replace(/[₹,\s]/g, "");
  if (raw === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}
