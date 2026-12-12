"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FolderOpen, Search, Upload } from "lucide-react";
import { DocumentList, DocumentUploader } from "@/components/app/Documents";
import { Alert, Loading, Modal, PageHeader, inputCls } from "@/components/app/ui";
import { api, errorMessage } from "@/lib/client";
import type { CaseRecord, DocumentRecord, Invoice } from "@/lib/types";
import { CATEGORY_LABEL, type DocumentCategory } from "@/lib/utils";

export default function EvidencePage() {
  const [documents, setDocuments] = useState<DocumentRecord[] | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [uploadOpen, setUploadOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const [docs, inv, cs] = await Promise.all([
        api<{ documents: DocumentRecord[] }>("/api/documents"),
        api<{ invoices: Invoice[] }>("/api/invoices"),
        api<{ cases: CaseRecord[] }>("/api/cases"),
      ]);
      setDocuments(docs.documents);
      setInvoices(inv.invoices);
      setCases(cs.cases);
      setError("");
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const rows = useMemo(() => {
    const list = documents ?? [];
    const q = query.trim().toLowerCase();
    return list.filter((d) => {
      if (category !== "all" && d.category !== category) return false;
      if (!q) return true;
      return `${d.title} ${d.filename} ${d.category}`.toLowerCase().includes(q);
    });
  }, [documents, query, category]);

  const invoiceById = useMemo(() => new Map(invoices.map((i) => [i.id, i])), [invoices]);
  const caseById = useMemo(() => new Map(cases.map((c) => [c.id, c])), [cases]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Evidence management"
        title="Evidence library"
        description="Upload and organise the documents behind each payment dispute: purchase orders, delivery receipts, emails, agreements and payment confirmations."
        actions={
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="btn-primary inline-flex h-10 items-center gap-2 rounded-full px-5 text-[12.5px] font-medium"
          >
            <Upload size={14} /> Upload evidence
          </button>
        }
      />

      <div className="dash-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            {[{ key: "all", label: "All" }, ...Object.entries(CATEGORY_LABEL).map(([key, label]) => ({ key, label }))].map(
              (c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setCategory(c.key)}
                  className={`tab-pill rounded-full border border-white/10 px-3.5 py-1.5 font-mono text-[10px] tracking-[0.12em] uppercase ${
                    category === c.key ? "is-on" : "text-mist"
                  }`}
                >
                  {c.label}
                </button>
              )
            )}
          </div>
          <label className="flex min-w-[220px] items-center gap-2 rounded-full border border-white/10 px-3.5 py-2 focus-within:border-violet/45">
            <Search size={13} className="text-mist" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search documents"
              className="w-full bg-transparent text-[12.5px] text-white placeholder:text-mist focus:outline-none"
            />
          </label>
        </div>
        <div className="mt-4 border-t border-white/7 pt-4 font-mono text-[10px] tracking-[0.12em] text-mist uppercase">
          {rows.length} of {documents?.length ?? 0} documents ·{" "}
          {cases.length} recovery case{cases.length === 1 ? "" : "s"} available
        </div>
      </div>

      {error ? <Alert>{error}</Alert> : null}

      {!documents ? (
        <Loading label="Loading evidence…" />
      ) : (
        <div className="dash-card p-5 sm:p-6">
          <DocumentList
            documents={rows}
            onChanged={load}
            emptyBody={
              documents.length
                ? "No documents match this filter."
                : "Upload purchase orders, delivery receipts, emails or payment confirmations. Link them to an invoice or recovery case."
            }
          />
          {rows.length > 0 ? (
            <div className="mt-6 space-y-1.5 border-t border-white/7 pt-4 font-mono text-[10px] text-mist">
              {rows.slice(0, 30).map((d) => {
                const inv = d.invoiceId ? invoiceById.get(d.invoiceId) : null;
                const cs = d.caseId ? caseById.get(d.caseId) : null;
                if (!inv && !cs) return null;
                return (
                  <div key={d.id} className="flex flex-wrap items-center gap-2">
                    <FolderOpen size={10} className="text-violet" />
                    <span className="max-w-[200px] truncate text-fog">{d.title}</span>
                    <span>→</span>
                    {inv ? <span>invoice {inv.invoiceNumber}</span> : null}
                    {cs ? <span className="text-violethi">{cs.reference}</span> : null}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      )}

      <Modal open={uploadOpen} onClose={() => setUploadOpen(false)} title="Upload evidence" wide>
        <DocumentUploader
          invoiceOptions={invoices.map((i) => ({
            id: i.id,
            label: `${i.invoiceNumber} · ${i.buyer.name}`,
          }))}
          caseOptions={cases.map((c) => ({
            id: c.id,
            label: `${c.reference} · ${c.buyer.name}`,
          }))}
          onUploaded={async () => {
            await load();
            setUploadOpen(false);
          }}
        />
        <p className="mt-3 font-mono text-[9.5px] leading-relaxed text-mist">
          Files are stored privately. Downloads and previews require your signed-in session, and every document is
          checked against the owner record.
        </p>
      </Modal>
    </div>
  );
}
