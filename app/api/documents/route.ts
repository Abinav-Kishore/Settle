import {
  ALLOWED_UPLOAD_TYPES,
  ApiError,
  MAX_UPLOAD_BYTES,
  assert,
  assertSameOrigin,
  errorResponse,
  json,
  optionalString,
  requireEnum,
  requireUser,
} from "@/lib/api";
import { createDocument, getCase, getInvoice, listDocuments } from "@/lib/repo";
import { buildStorageKey, storage } from "@/lib/storage";
import { DOCUMENT_CATEGORIES, CATEGORY_LABEL } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function hasValidSignature(mime: string, bytes: Buffer): boolean {
  if (bytes.length < 12) return false;
  if (mime === "application/pdf") return bytes.subarray(0, 5).toString("latin1") === "%PDF-";
  if (mime === "image/png") {
    return bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (mime === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mime === "image/webp") {
    return bytes.subarray(0, 4).toString("latin1") === "RIFF" && bytes.subarray(8, 12).toString("latin1") === "WEBP";
  }
  return false;
}

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const url = new URL(request.url);
    const documents = listDocuments(user.id, {
      invoiceId: url.searchParams.get("invoiceId") ?? undefined,
      caseId: url.searchParams.get("caseId") ?? undefined,
      category: url.searchParams.get("category") ?? "all",
      query: url.searchParams.get("q") ?? "",
    });
    return json({ documents });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();

    const form = await request.formData().catch(() => null);
    if (!form) throw new ApiError(400, "Upload must be a multipart form.");

    const file = form.get("file");
    if (!(file instanceof File)) throw new ApiError(422, "Choose a document to upload.", "file");
    assert(file.size > 0, "The selected file is empty.", "file");
    assert(file.size <= MAX_UPLOAD_BYTES, "Documents must be 10 MB or smaller.", "file");

    const mime = file.type;
    const ext = ALLOWED_UPLOAD_TYPES[mime];
    assert(
      !!ext,
      "Only PDF, PNG, JPEG or WebP documents are supported.",
      "file"
    );

    const bytes = Buffer.from(await file.arrayBuffer());
    assert(hasValidSignature(mime, bytes), "The file content does not match its type.", "file");

    const category = requireEnum(form.get("category"), DOCUMENT_CATEGORIES, "category");
    const invoiceId = optionalString(form.get("invoiceId"), "invoiceId", 60) || null;
    const caseId = optionalString(form.get("caseId"), "caseId", 60) || null;
    if (invoiceId && !getInvoice(user.id, invoiceId)) throw new ApiError(404, "Invoice not found.");
    if (caseId && !getCase(user.id, caseId)) throw new ApiError(404, "Recovery case not found.");

    const filename = file.name || `document.${ext}`;
    const title =
      optionalString(form.get("title"), "title", 160) || filename.replace(/\.[^.]+$/, "");

    const scope = caseId ? "cases" : invoiceId ? "invoices" : "evidence";
    const storageKey = buildStorageKey(user.id, scope, filename);
    await storage.put(storageKey, bytes, mime);

    try {
      const document = createDocument(user.id, {
        invoiceId,
        caseId,
        category,
        title,
        filename,
        mimeType: mime,
        sizeBytes: bytes.length,
        storageKey,
      });
      return json({ document, categoryLabel: CATEGORY_LABEL[category] }, 201);
    } catch (error) {
      await storage.delete(storageKey).catch(() => undefined);
      throw new ApiError(422, error instanceof Error ? error.message : "Could not save the document.");
    }
  } catch (error) {
    return errorResponse(error);
  }
}
