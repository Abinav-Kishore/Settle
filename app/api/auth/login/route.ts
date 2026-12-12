import { assertSameOrigin, errorResponse, json, readJson, requireEmail, requireString } from "@/lib/api";
import { AuthError, authenticate, createSession } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const body = await readJson(request);
    const email = requireEmail(body.email, "Email");
    const password = requireString(body.password, "Password", { min: 1, max: 200 });
    const user = authenticate(email, password);
    await createSession(user.id);
    return json({ user });
  } catch (error) {
    if (error instanceof AuthError) {
      return json({ error: error.message }, 401);
    }
    return errorResponse(error);
  }
}
