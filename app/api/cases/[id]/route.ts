import {
  ApiError,
  assert,
  assertSameOrigin,
  errorResponse,
  json,
  optionalString,
  readJson,
  requireEnum,
  requireUser,
} from "@/lib/api";
import {
  getCase,
  getInvoice,
  listActivity,
  listDocuments,
  listPayments,
  setCaseStatus,
  updateCaseNotes,
} from "@/lib/repo";
import { CASE_STATUSES, type CaseStatus } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const recoveryCase = getCase(user.id, id);
    if (!recoveryCase) throw new ApiError(404, "Recovery case not found.");
    const invoice = getInvoice(user.id, recoveryCase.invoiceId);
    return json({
      case: recoveryCase,
      invoice,
      payments: listPayments(user.id, recoveryCase.invoiceId),
      documents: listDocuments(user.id, { caseId: id }),
      activity: listActivity(user.id, id),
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
    const current = getCase(user.id, id);
    if (!current) throw new ApiError(404, "Recovery case not found.");

    const body = await readJson(request);
    let updated = current;

    if (body.status !== undefined) {
      const status = requireEnum(body.status, CASE_STATUSES, "status") as CaseStatus;
      if (current.status === "closed" && status !== "closed") {
        throw new ApiError(422, "A closed case cannot be moved to another stage.");
      }
      if (status === "payment_received") {
        assert(
          current.outstandingPaise === 0,
          "Record the outstanding payment on the invoice before marking payment received.",
          "status"
        );
      }
      const note = optionalString(body.note, "Note");
      updated = setCaseStatus(user.id, id, status, note) ?? current;
    }

    if (body.notes !== undefined) {
      updated = updateCaseNotes(user.id, id, optionalString(body.notes, "Notes")) ?? updated;
    }

    return json({ case: updated });
  } catch (error) {
    return errorResponse(error);
  }
}
