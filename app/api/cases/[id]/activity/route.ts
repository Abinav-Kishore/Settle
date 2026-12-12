import {
  ApiError,
  assertSameOrigin,
  errorResponse,
  json,
  readJson,
  requireString,
  requireUser,
} from "@/lib/api";
import { addCaseNote, getCase, listActivity, notify } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const user = await requireUser();
    const { id } = await params;
    if (!getCase(user.id, id)) throw new ApiError(404, "Recovery case not found.");
    return json({ activity: listActivity(user.id, id) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    const { id } = await params;
    const recoveryCase = getCase(user.id, id);
    if (!recoveryCase) throw new ApiError(404, "Recovery case not found.");

    const body = await readJson(request);
    const message = requireString(body.message, "Follow-up note", { min: 2, max: 1000 });
    addCaseNote(user.id, id, message);
    notify(user.id, {
      kind: "followup",
      title: `Follow-up noted · ${recoveryCase.reference}`,
      body: message.slice(0, 120),
      link: `/app/cases/${id}`,
      dedupeKey: `note-${id}-${Date.now()}`,
    });
    return json({ activity: listActivity(user.id, id) }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
