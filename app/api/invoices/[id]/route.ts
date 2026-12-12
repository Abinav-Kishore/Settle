import {
  ApiError,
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
import {
  deleteInvoice,
  getCase,
  getInvoice,
  invoiceNumberExists,
  listActivity,
  listDocuments,
  listPayments,
  updateInvoice,
} from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const invoice = getInvoice(user.id, id);
    if (!invoice) throw new ApiError(404, "Invoice not found.");
    return json({
      invoice,
      payments: listPayments(user.id, id),
      documents: listDocuments(user.id, { invoiceId: id }),
      case: invoice.caseId ? getCase(user.id, invoice.caseId) : null,
      activity: invoice.caseId ? listActivity(user.id, invoice.caseId) : [],
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    const { id } = await params;
    const existing = getInvoice(user.id, id);
    if (!existing) throw new ApiError(404, "Invoice not found.");

    const body = await readJson(request);
    const invoiceNumber = requireString(body.invoiceNumber, "Invoice number", { max: 60 });
    const invoiceDate = requireDate(body.invoiceDate, "Invoice date");
    const dueDate = requireDate(body.dueDate, "Due date");
    assert(dueDate >= invoiceDate, "Due date cannot be before the invoice date.", "dueDate");
    const amountPaise = requirePaise(body.amountPaise, "Invoice amount", { positive: true });
    assert(
      amountPaise >= existing.paidPaise,
      "Invoice amount cannot be less than the payments already recorded.",
      "amountPaise"
    );
    const buyerName = requireString(body.buyerName, "Buyer name", { min: 2, max: 160 });

    if (invoiceNumberExists(user.id, invoiceNumber, id)) {
      return json({ error: "You already have an invoice with this number.", field: "invoiceNumber" }, 409);
    }

    const invoice = updateInvoice(user.id, id, {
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
    });
    return json({ invoice });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    const { id } = await params;
    const ok = deleteInvoice(user.id, id);
    if (!ok) throw new ApiError(404, "Invoice not found.");
    return json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
