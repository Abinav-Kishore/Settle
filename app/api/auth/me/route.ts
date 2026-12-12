import { errorResponse, json } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { updateProfile } from "@/lib/auth";
import { assertSameOrigin, readJson, requireString } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getSessionUser();
    return json({ user });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await getSessionUser();
    if (!user) return json({ error: "You must sign in to continue." }, 401);
    const body = await readJson(request);
    const name = requireString(body.name, "Your name", { min: 2, max: 120 });
    const businessName = requireString(body.businessName, "Business name", { min: 2, max: 160 });
    updateProfile(user.id, { name, businessName });
    const row = db.prepare("SELECT * FROM users WHERE id = ?").get(user.id) as {
      email: string;
      created_at: string;
    };
    return json({
      user: { ...user, name, businessName, email: row.email, createdAt: row.created_at },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
