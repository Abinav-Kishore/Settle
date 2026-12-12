import { errorResponse, json, requireUser } from "@/lib/api";
import { getDashboard } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    return json(getDashboard(user.id));
  } catch (error) {
    return errorResponse(error);
  }
}
