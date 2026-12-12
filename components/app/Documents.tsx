"use client";

import { useRef, useState } from "react";
import { Download, Eye, FileText, Image as ImageIcon, Paperclip, Trash2, Upload } from "lucide-react";
import { api, errorMessage } from "@/lib/client";
import type { DocumentRecord } from "@/lib/types";
import { CATEGORY_LABEL, formatDateTime, type DocumentCategory } from "@/lib/utils";
import { Alert, EmptyState, Field, inputCls, Loading, Modal } from "./ui";

export function DocumentUploader({
  invoiceId,
  caseId,
  onUploaded,
  compact,
  invoiceOptions,
  caseOptions,
}: {
  invoiceId?: string;
  caseId?: string;
  onUploaded: () => void;
  compact?: boolean;
  invoiceOptions?: { id: string; label: string }[];
  caseOptions?: { id: string; label: string }[];
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [category, setCategory] = useState<DocumentCategory>(invoiceId ? "invoice" : "purchase_order");
  const [title, setTitle] = useState("");
  const [linkInvoice, setLinkInvoice] = useState(invoiceId ?? "");
  const [linkCase, setLinkCase] = useState(caseId ?? "");

  async function upload(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (!file) {
      setError("Choose a PDF or image to upload.");
      return;
    }
    const data = new FormData();
    data.append("file", file);
    data.append("category", category);
    if (title.trim()) data.append("title", title.trim());
    if (linkInvoice) data.append("invoiceId", linkInvoice);
    if (linkCase) data.append("caseId", linkCase);

    setBusy(true);
    try {
      await api("/api/documents", { method: "POST", body: data });
      setFile(null);
      setTitle("");
      if (fileRef.current) fileRef.current.value = "";
      onUploaded();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={upload} className={compact ? "space-y-3" : "space-y-4"}>
      {invoiceOptions || caseOptions ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {invoiceOptions ? (
            <Field label="Link to invoice (optional)">
              <select value={linkInvoice} onChange={(e) => setLinkInvoice(e.target.value)} className={inputCls}>
                <option value="">Not linked to an invoice</option>
                {invoiceOptions.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
          {caseOptions ? (
            <Field label="Link to recovery case (optional)">
              <select value={linkCase} onChange={(e) => setLinkCase(e.target.value)} className={inputCls}>
                <option value="">Not linked to a case</option>
                {caseOptions.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Document file" hint="PDF, PNG, JPEG or WebP · up to 10 MB">
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              setFile(f);
              if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, ""));
            }}
            className="w-full rounded-lg border border-white/12 bg-void/40 px-3 py-2 text-[12px] text-fog file:mr-3 file:rounded-full file:border-0 file:bg-white/10 file:px-3 file:py-1.5 file:text-[11px] file:text-white"
          />
        </Field>
        <Field label="Category">
          <select value={category} onChange={(e) => setCategory(e.target.value as DocumentCategory)} className={inputCls}>
            {(Object.keys(CATEGORY_LABEL) as DocumentCategory[]).map((key) => (
              <option key={key} value={key}>
                {CATEGORY_LABEL[key]}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[200px] flex-1">
          <Field label="Title">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={inputCls}
              placeholder="Purchase order PO-8841"
            />
          </Field>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="btn-primary inline-flex h-10 items-center gap-2 rounded-full px-5 text-[12.5px] font-medium disabled:opacity-60"
        >
          <Upload size={13} /> {busy ? "Uploading…" : "Upload document"}
        </button>
      </div>
      {error ? <Alert>{error}</Alert> : null}
    </form>
  );
}

export function DocumentList({
  documents,
  loading,
  onChanged,
  emptyBody = "Upload purchase orders, delivery receipts, emails or payment confirmations to build the evidence trail.",
}: {
  documents: DocumentRecord[];
  loading?: boolean;
  onChanged: () => void;
  emptyBody?: string;
}) {
  const [preview, setPreview] = useState<DocumentRecord | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function remove(doc: DocumentRecord) {
    if (!window.confirm(`Delete "${doc.title}"? This removes the stored file.`)) return;
    setDeleting(doc.id);
    setError("");
    try {
      await api(`/api/documents/${doc.id}`, { method: "DELETE" });
      onChanged();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setDeleting(null);
    }
  }

  if (loading) return <Loading label="Loading evidence…" />;
  if (!documents.length)
    return (
      <EmptyState
        icon={<Paperclip size={17} />}
        title="No evidence attached yet"
        body={emptyBody}
      />
    );

  const isImage = (mime: string) => mime.startsWith("image/");

  return (
    <div className="space-y-2.5">
      {error ? <Alert>{error}</Alert> : null}
      {documents.map((doc, i) => (
        <div
          key={doc.id}
          className="dash-row flex flex-wrap items-center justify-between gap-3 p-3.5"
          style={{ "--i": i } as React.CSSProperties}
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 text-mist">
              {isImage(doc.mimeType) ? <ImageIcon size={14} /> : <FileText size={14} />}
            </span>
            <div className="min-w-0">
              <div className="truncate text-[12.5px] text-white">{doc.title}</div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[9.5px] text-mist">
                <span className="rounded-full border border-white/10 px-2 py-0.5 text-violethi">
                  {CATEGORY_LABEL[doc.category] ?? doc.category}
                </span>
                <span className="truncate">{doc.filename}</span>
                <span>{Math.max(1, Math.round(doc.sizeBytes / 1024))} KB</span>
                <span>{formatDateTime(doc.createdAt)}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPreview(doc)}
              aria-label="Preview document"
              title="Preview"
              className="grid h-8 w-8 place-items-center rounded-full border border-white/10 text-fog transition-colors hover:border-white/25 hover:text-white"
            >
              <Eye size={13} />
            </button>
            <a
              href={`/api/documents/${doc.id}/file?download=1`}
              aria-label="Download document"
              title="Download"
              className="grid h-8 w-8 place-items-center rounded-full border border-white/10 text-fog transition-colors hover:border-white/25 hover:text-white"
            >
              <Download size={13} />
            </a>
            <button
              type="button"
              onClick={() => remove(doc)}
              disabled={deleting === doc.id}
              aria-label="Delete document"
              title="Delete"
              className="grid h-8 w-8 place-items-center rounded-full border border-white/10 text-mist transition-colors hover:border-red-400/40 hover:text-red-300 disabled:opacity-50"
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>
      ))}

      <Modal open={!!preview} onClose={() => setPreview(null)} title={preview?.title ?? "Document"} wide>
        {preview ? (
          <div className="space-y-3">
            {isImage(preview.mimeType) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`/api/documents/${preview.id}/file`}
                alt={preview.title}
                className="max-h-[65vh] w-full rounded-lg border border-white/10 object-contain"
              />
            ) : (
              <iframe
                src={`/api/documents/${preview.id}/file`}
                title={preview.title}
                className="h-[65vh] w-full rounded-lg border border-white/10 bg-white"
              />
            )}
            <div className="flex justify-between font-mono text-[10px] text-mist">
              <span>{preview.filename}</span>
              <a
                href={`/api/documents/${preview.id}/file?download=1`}
                className="inline-flex items-center gap-1.5 text-violethi hover:underline"
              >
                <Download size={11} /> Download
              </a>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
