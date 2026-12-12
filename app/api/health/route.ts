import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    db.prepare("SELECT 1").get();
    return Response.json({ status: "ok" });
  } catch (error) {
    console.error("[health]", error);
    return Response.json({ status: "error" }, { status: 503 });
  }
}
