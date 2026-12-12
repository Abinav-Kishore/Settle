import { ApiError, assertSameOrigin, errorResponse, json, requireUser } from "@/lib/api";
import { deletePayment, getInvoice } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; paymentId: string }> };

export async function DELETE(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    const { id, paymentId } = await params;
    if (!getInvoice(user.id, id)) throw new ApiError(404, "Invoice not found.");
    const ok = deletePayment(user.id, id, paymentId);
    if (!ok) throw new ApiError(404, "Payment not found.");
    return json({ ok: true, invoice: getInvoice(user.id, id) });
  } catch (error) {
    return errorResponse(error);
  }
}
