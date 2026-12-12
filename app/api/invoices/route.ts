import {
  assert,
  assertSameOrigin,
  errorResponse,
  json,
  optionalString,
  readJson,
  requireDate,
  requirePaise,
  requireString,
  requireUser,
} from "@/lib/api";
import { createInvoice, invoiceNumberExists, listInvoices } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PaymentInput = { amountPaise: number; paidOn: string; note: string } | null;

function parsePayment(value: unknown, invoiceAmount: number): PaymentInput {
  if (!value || typeof value !== "object") return null;
  const p = value as Record<string, unknown>;
  const amountPaise = requirePaise(p.amountPaise, "Payment amount");
  if (amountPaise === 0) return null;
  assert(amountPaise <= invoiceAmount, "Payment cannot be more than the invoice amount.", "payment.amountPaise");
  return {
    amountPaise,
    paidOn: requireDate(p.paidOn, "Payment date"),
    note: optionalString(p.note, "Payment note", 500),
  };
}

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const url = new URL(request.url);
    const invoices = listInvoices(user.id, {
      query: url.searchParams.get("q") ?? "",
      status: url.searchParams.get("status") ?? "all",
    });
    return json({ invoices });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    const body = await readJson(request);

    const invoiceNumber = requireString(body.invoiceNumber, "Invoice number", { max: 60 });
    const invoiceDate = requireDate(body.invoiceDate, "Invoice date");
    const dueDate = requireDate(body.dueDate, "Due date");
    assert(dueDate >= invoiceDate, "Due date cannot be before the invoice date.", "dueDate");
    const amountPaise = requirePaise(body.amountPaise, "Invoice amount", { positive: true });
    const buyerName = requireString(body.buyerName, "Buyer name", { min: 2, max: 160 });

    if (invoiceNumberExists(user.id, invoiceNumber)) {
      return json({ error: "You already have an invoice with this number.", field: "invoiceNumber" }, 409);
    }

    const invoice = createInvoice(user.id, {
      invoiceNumber,
      invoiceDate,
      dueDate,
      amountPaise,
      notes: optionalString(body.notes, "Notes"),
      buyer: {
        name: buyerName,
        email: optionalString(body.buyerEmail, "Buyer email", 254),
        phone: optionalString(body.buyerPhone, "Buyer phone", 40),
        address: optionalString(body.buyerAddress, "Buyer address", 500),
      },
      payment: parsePayment(body.payment, amountPaise),
    });

    return json({ invoice }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
