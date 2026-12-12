import { assertSameOrigin, errorResponse, json, requireUser } from "@/lib/api";
import { markNotificationRead } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    const { id } = await params;
    markNotificationRead(user.id, id);
    return json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
