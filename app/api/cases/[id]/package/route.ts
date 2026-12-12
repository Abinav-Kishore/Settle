import { ApiError, assertSameOrigin, errorResponse, requireUser } from "@/lib/api";
import { buildEvidencePackage } from "@/lib/pdf";
import {
  createDocument,
  deleteDocument,
  getCase,
  getDocument,
  listActivity,
  listDocuments,
  notify,
} from "@/lib/repo";
import { buildStorageKey, storage } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    const { id } = await params;

    const recoveryCase = getCase(user.id, id);
    if (!recoveryCase) throw new ApiError(404, "Recovery case not found.");

    // Generated packages are stored, and a fresh generation replaces the old one.
    const existing = listDocuments(user.id, { caseId: id }).filter(
      (d) => d.filename.startsWith("evidence-package-") || d.title.startsWith("Evidence package (generated)")
    );
    for (const doc of existing) {
      const full = getDocument(user.id, doc.id);
      deleteDocument(user.id, doc.id, { silent: true });
      if (full) await storage.delete(full.storageKey).catch(() => undefined);
    }

    const documents = listDocuments(user.id).filter(
      (d) => d.caseId === id || d.invoiceId === recoveryCase.invoiceId
    );
    const activity = listActivity(user.id, id);
    const bytes = buildEvidencePackage({
      caseData: recoveryCase,
      documents,
      activity,
      businessName: user.businessName || user.name,
      generatedBy: `${user.name}${user.businessName ? ` (${user.businessName})` : ""}`,
    });

    const filename = `evidence-package-${recoveryCase.reference}.pdf`;
    const storageKey = buildStorageKey(user.id, "packages", filename);
    await storage.put(storageKey, bytes, "application/pdf");
    createDocument(user.id, {
      invoiceId: recoveryCase.invoiceId,
      caseId: id,
      category: "other",
      title: "Evidence package (generated)",
      filename,
      mimeType: "application/pdf",
      sizeBytes: bytes.length,
      storageKey,
      silent: true,
    });
    notify(user.id, {
      kind: "package",
      title: `Evidence package generated · ${recoveryCase.reference}`,
      body: `${documents.length} supporting document${documents.length === 1 ? "" : "s"} included in the PDF.`,
      link: `/app/cases/${id}`,
      dedupeKey: `package-${id}-${Date.now()}`,
    });

    const download = new URL(request.url).searchParams.get("download") === "1";
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Length": String(bytes.length),
        "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
