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
  requireUser,
} from "@/lib/api";
import { addPayment, getInvoice, listPayments } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const user = await requireUser();
    const { id } = await params;
    if (!getInvoice(user.id, id)) throw new ApiError(404, "Invoice not found.");
    return json({ payments: listPayments(user.id, id) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    const { id } = await params;
    const invoice = getInvoice(user.id, id);
    if (!invoice) throw new ApiError(404, "Invoice not found.");

    const body = await readJson(request);
    const amountPaise = requirePaise(body.amountPaise, "Payment amount", { positive: true });
    assert(
      amountPaise <= invoice.outstandingPaise,
      "Payment cannot be more than the outstanding balance.",
      "amountPaise"
    );
    const payment = addPayment(user.id, id, {
      amountPaise,
      paidOn: requireDate(body.paidOn, "Payment date"),
      note: optionalString(body.note, "Payment note", 500),
    });
    return json({ payment, invoice: getInvoice(user.id, id) }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
