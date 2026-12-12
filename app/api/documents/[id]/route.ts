import { ApiError, assertSameOrigin, errorResponse, json, readJson, requireUser } from "@/lib/api";
import { deleteDocument, getDocument, updateDocument } from "@/lib/repo";
import { storage } from "@/lib/storage";
import { DOCUMENT_CATEGORIES } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const document = getDocument(user.id, id);
    if (!document) throw new ApiError(404, "Document not found.");
    return json({ document });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    const { id } = await params;
    const existing = getDocument(user.id, id);
    if (!existing) throw new ApiError(404, "Document not found.");

    const body = await readJson(request);
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 160) : existing.title;
    const category =
      typeof body.category === "string" && (DOCUMENT_CATEGORIES as readonly string[]).includes(body.category)
        ? body.category
        : existing.category;
    if (!title) throw new ApiError(422, "Document title is required.", "title");

    const document = updateDocument(user.id, id, { title, category });
    return json({ document });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    const { id } = await params;
    const doc = deleteDocument(user.id, id);
    if (!doc) throw new ApiError(404, "Document not found.");
    await storage.delete(doc.storageKey).catch((error) => {
      console.error("[storage] failed to delete object", doc.storageKey, error);
    });
    return json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
