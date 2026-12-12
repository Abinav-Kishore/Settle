import {
  ApiError,
  assertSameOrigin,
  errorResponse,
  json,
  optionalString,
  readJson,
  requireString,
  requireUser,
} from "@/lib/api";
import { createCase, listCases } from "@/lib/repo";
import { CASE_STATUSES } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const url = new URL(request.url);
    const cases = listCases(user.id, {
      status: url.searchParams.get("status") ?? "all",
      query: url.searchParams.get("q") ?? "",
    });
    return json({ cases, statuses: CASE_STATUSES });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    const body = await readJson(request);
    const invoiceId = requireString(body.invoiceId, "Invoice", { max: 60 });
    const notes = optionalString(body.notes, "Notes");
    try {
      const recoveryCase = createCase(user.id, invoiceId, notes);
      return json({ case: recoveryCase }, 201);
    } catch (error) {
      throw new ApiError(422, error instanceof Error ? error.message : "Could not open the case.");
    }
  } catch (error) {
    return errorResponse(error);
  }
}
