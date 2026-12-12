import { ApiError, errorResponse, requireUser } from "@/lib/api";
import { getDocument } from "@/lib/repo";
import { storage } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const doc = getDocument(user.id, id);
    if (!doc) throw new ApiError(404, "Document not found.");

    const bytes = await storage.get(doc.storageKey);
    const download = new URL(request.url).searchParams.get("download") === "1";
    const safeName = doc.filename.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "");

    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": doc.mimeType,
        "Content-Length": String(bytes.length),
        "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${safeName}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
