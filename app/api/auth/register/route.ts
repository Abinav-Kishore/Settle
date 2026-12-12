import { assertSameOrigin, errorResponse, json, readJson, requireEmail, requireString } from "@/lib/api";
import { AuthError, createSession, registerUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const body = await readJson(request);
    const name = requireString(body.name, "Your name", { min: 2, max: 120 });
    const businessName = requireString(body.businessName, "Business name", { min: 2, max: 160 });
    const email = requireEmail(body.email, "Email");
    const password = requireString(body.password, "Password", { min: 8, max: 200 });

    const user = registerUser({ name, businessName, email, password });
    await createSession(user.id);
    return json({ user }, 201);
  } catch (error) {
    if (error instanceof AuthError) {
      return json({ error: error.message, field: "email" }, 409);
    }
    return errorResponse(error);
  }
}
