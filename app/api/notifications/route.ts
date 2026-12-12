import { assertSameOrigin, errorResponse, json, requireUser } from "@/lib/api";
import { listNotifications, markAllNotificationsRead, syncNotifications } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    syncNotifications(user.id);
    const notifications = listNotifications(user.id);
    return json({
      notifications,
      unread: notifications.filter((n) => !n.readAt).length,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    markAllNotificationsRead(user.id);
    return json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
