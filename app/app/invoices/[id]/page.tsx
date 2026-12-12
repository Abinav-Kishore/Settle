"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Banknote,
  FilePlus2,
  Pencil,
  Plus,
  Scale,
  Trash2,
  Upload,
} from "lucide-react";
import InvoiceForm from "@/components/app/InvoiceForm";
import { DocumentList, DocumentUploader } from "@/components/app/Documents";
import {
  Alert,
  CasePill,
  EmptyState,
  Field,
  InvoicePill,
  Loading,
  Modal,
  inputCls,
} from "@/components/app/ui";
import { api, errorMessage } from "@/lib/client";
import type { Activity, CaseRecord, DocumentRecord, Invoice, Payment } from "@/lib/types";
import { CATEGORY_LABEL, formatDate, formatDateTime, formatINR, parseRupees } from "@/lib/utils";

type Bundle = {
  invoice: Invoice;
  payments: Payment[];
  documents: DocumentRecord[];
  case: CaseRecord | null;
  activity: Activity[];
};

export default function InvoiceDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<Bundle | null>(null);
  const [error, setError] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [caseOpen, setCaseOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [caseNotes, setCaseNotes] = useState("");
  const [payment, setPayment] = useState({ amount: "", paidOn: new Date().toISOString().slice(0, 10), note: "" });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await api<Bundle>(`/api/invoices/${params.id}`);
      setData(res);
      setError("");
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [params.id]);

  useEffect(() => {
    load();
  }, [load]);

  async function removeInvoice() {
    if (!data) return;
    if (!window.confirm(`Delete invoice ${data.invoice.invoiceNumber}? Its payments and recovery case will also be removed.`))
      return;
    try {
      await api(`/api/invoices/${data.invoice.id}`, { method: "DELETE" });
      router.push("/app/invoices");
      router.refresh();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function openCase(event: React.FormEvent) {
    event.preventDefault();
    if (!data) return;
    setBusy(true);
    setFormError("");
    try {
      const res = await api<{ case: CaseRecord }>("/api/cases", {
        method: "POST",
        body: JSON.stringify({ invoiceId: data.invoice.id, notes: caseNotes }),
      });
      setCaseOpen(false);
      await load();
      router.push(`/app/cases/${res.case.id}`);
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function addPayment(event: React.FormEvent) {
    event.preventDefault();
    if (!data) return;
    const amountPaise = parseRupees(payment.amount);
    if (!amountPaise || amountPaise <= 0) {
      setFormError("Enter the amount received.");
      return;
    }
    setBusy(true);
    setFormError("");
    try {
      await api(`/api/invoices/${data.invoice.id}/payments`, {
        method: "POST",
        body: JSON.stringify({ amountPaise, paidOn: payment.paidOn, note: payment.note }),
      });
      setPayOpen(false);
      setPayment({ amount: "", paidOn: new Date().toISOString().slice(0, 10), note: "" });
      await load();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function removePayment(p: Payment) {
    if (!data) return;
    if (!window.confirm(`Remove the payment of ${formatINR(p.amountPaise)} recorded on ${formatDate(p.paidOn)}?`)) return;
    try {
      await api(`/api/invoices/${data.invoice.id}/payments/${p.id}`, { method: "DELETE" });
      await load();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  if (error && !data) return <Alert>{error}</Alert>;
  if (!data) return <Loading label="Loading invoice…" />;

  const inv = data.invoice;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/app/invoices"
          className="inline-flex items-center gap-2 font-mono text-[10px] tracking-[0.18em] text-mist uppercase transition-colors hover:text-white"
        >
          <ArrowLeft size={12} /> All invoices
        </Link>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="btn-pill inline-flex h-9 items-center gap-2 rounded-full px-4 text-[11.5px] font-medium"
          >
            <Pencil size={12} /> Edit
          </button>
          <button
            type="button"
            onClick={removeInvoice}
            className="inline-flex h-9 items-center gap-2 rounded-full border border-white/12 px-4 text-[11.5px] text-mist transition-colors hover:border-red-400/40 hover:text-red-300"
          >
            <Trash2 size={12} /> Delete
          </button>
        </div>
      </div>

      {error ? <Alert>{error}</Alert> : null}

      <div className="dash-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono text-[10.5px] tracking-[0.2em] text-mist">{inv.invoiceNumber}</span>
              <InvoicePill status={inv.status} />
              {inv.caseReference ? <CasePill status={data.case?.status ?? "outstanding"} /> : null}
            </div>
            <h1 className="font-display mt-3 text-[clamp(22px,2.8vw,32px)] tracking-[0.02em] text-white uppercase">
              {inv.buyer.name}
            </h1>
            <p className="mt-2 text-[12.5px] text-mist">
              Issued {formatDate(inv.invoiceDate)} · due {formatDate(inv.dueDate)}
              {inv.overdueDays > 0 && inv.status !== "paid" ? ` · ${inv.overdueDays} days overdue` : ""}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <div className="font-mono text-[9.5px] tracking-[0.22em] text-mist uppercase">Outstanding</div>
            <div className="font-display mt-2 text-[clamp(24px,3vw,34px)] leading-none text-white">
              {formatINR(inv.outstandingPaise)}
            </div>
            <div className="mt-2 font-mono text-[10.5px] text-mist">
              of {formatINR(inv.amountPaise)} invoiced
            </div>
          </div>
        </div>
        {inv.notes ? <p className="lead mt-5 border-t border-white/7 pt-4 text-[12.5px]">{inv.notes}</p> : null}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.2fr_1fr]">
        <div className="space-y-6">
          <section className="dash-card p-6">
            <div className="font-mono text-[10px] tracking-[0.24em] text-mist uppercase">Invoice facts</div>
            <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
              {[
                ["Invoice amount", formatINR(inv.amountPaise)],
                ["Received", formatINR(inv.paidPaise)],
                ["Outstanding", formatINR(inv.outstandingPaise)],
                ["Invoice date", formatDate(inv.invoiceDate)],
                ["Due date", formatDate(inv.dueDate)],
                ["Documents", String(inv.documentCount)],
              ].map(([label, value], i) => (
                <div
                  key={label}
                  className="rounded-xl border border-white/7 bg-white/2 p-3.5"
                  style={{ "--i": i } as React.CSSProperties}
                >
                  <div className="font-mono text-[9px] tracking-[0.2em] text-mist uppercase">{label}</div>
                  <div className="mt-2 font-display text-[14px] text-white">{value}</div>
                </div>
              ))}
            </div>
          </section>

          <section className="dash-card p-6">
            <div className="flex items-center justify-between">
              <div className="font-mono text-[10px] tracking-[0.24em] text-mist uppercase">Buyer / debtor</div>
              <span className="font-mono text-[9.5px] text-mist">Used in evidence packages</span>
            </div>
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {[
                ["Business name", inv.buyer.name],
                ["Email", inv.buyer.email || "Not recorded"],
                ["Phone", inv.buyer.phone || "Not recorded"],
                ["Address", inv.buyer.address || "Not recorded"],
              ].map(([label, value]) => (
                <div key={label}>
                  <div className="font-mono text-[9px] tracking-[0.2em] text-mist uppercase">{label}</div>
                  <div className="mt-1.5 text-[12.5px] break-words text-fog">{value}</div>
                </div>
              ))}
            </div>
          </section>

          <section className="dash-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="font-mono text-[10px] tracking-[0.24em] text-mist uppercase">Payments</div>
              {inv.outstandingPaise > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setFormError("");
                    setPayOpen(true);
                  }}
                  className="btn-pill inline-flex h-9 items-center gap-2 rounded-full px-4 text-[11.5px] font-medium"
                >
                  <Plus size={12} /> Record payment
                </button>
              ) : null}
            </div>
            <div className="mt-4 space-y-2.5">
              {data.payments.map((p) => (
                <div key={p.id} className="dash-row flex items-center justify-between gap-3 p-3.5">
                  <div>
                    <div className="font-mono text-[12px] text-white">{formatINR(p.amountPaise)}</div>
                    <div className="mt-0.5 font-mono text-[9.5px] text-mist">
                      {formatDate(p.paidOn)}
                      {p.note ? ` · ${p.note}` : ""}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removePayment(p)}
                    aria-label="Remove payment"
                    className="grid h-7 w-7 place-items-center rounded-full border border-white/10 text-mist hover:border-red-400/40 hover:text-red-300"
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              ))}
              {data.payments.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/12 py-6 text-center font-mono text-[11px] text-mist">
                  No payments recorded against this invoice.
                </p>
              ) : null}
            </div>
            <div className="mt-4 flex items-center gap-2 border-t border-white/7 pt-4 font-mono text-[10px] text-mist">
              <Banknote size={12} /> Received amounts are stored as payment records, not typed statistics.
            </div>
          </section>
        </div>

        <div className="space-y-6">
          <section className="dash-card p-6">
            <div className="flex items-center justify-between">
              <div className="font-mono text-[10px] tracking-[0.24em] text-mist uppercase">Recovery case</div>
              <Scale size={15} className="text-mist" />
            </div>
            {data.case ? (
              <div className="mt-5">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-[12px] text-white">{data.case.reference}</span>
                  <CasePill status={data.case.status} />
                </div>
                <div className="mt-3 space-y-1.5 font-mono text-[10.5px] text-mist">
                  <div>Opened {formatDateTime(data.case.createdAt)}</div>
                  <div>{data.case.evidenceCount} documents linked to the case</div>
                  <div>{data.activity.length} activity entries</div>
                </div>
                <Link
                  href={`/app/cases/${data.case.id}`}
                  className="btn-primary mt-5 inline-flex h-9 items-center gap-2 rounded-full px-4 text-[11.5px] font-medium"
                >
                  Open recovery case
                </Link>
              </div>
            ) : (
              <div className="mt-4">
                <p className="text-[12px] leading-relaxed text-mist">
                  {inv.outstandingPaise === 0
                    ? "This invoice is fully paid, so there is no balance to recover."
                    : "Open a recovery case to track notices, negotiation and evidence for this outstanding invoice."}
                </p>
                {inv.outstandingPaise > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setFormError("");
                      setCaseOpen(true);
                    }}
                    className="btn-primary mt-4 inline-flex h-9 items-center gap-2 rounded-full px-4 text-[11.5px] font-medium"
                  >
                    <FilePlus2 size={12} /> Start recovery case
                  </button>
                ) : null}
              </div>
            )}
          </section>

          <section className="dash-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="font-mono text-[10px] tracking-[0.24em] text-mist uppercase">Documents</div>
              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/12 px-3.5 text-[11px] text-fog hover:border-white/25 hover:text-white"
              >
                <Upload size={11} /> Upload
              </button>
            </div>
            <div className="mt-4">
              <DocumentList documents={data.documents} onChanged={load} />
            </div>
          </section>
        </div>
      </div>

      {editOpen ? (
        <InvoiceForm
          open={editOpen}
          initial={inv}
          onClose={() => setEditOpen(false)}
          onSaved={() => load()}
        />
      ) : null}

      <Modal open={caseOpen} onClose={() => setCaseOpen(false)} title="Start recovery case">
        <form onSubmit={openCase} className="space-y-4">
          <p className="text-[12.5px] leading-relaxed text-mist">
            Settle will create a case for invoice {inv.invoiceNumber} with an outstanding balance of{" "}
            {formatINR(inv.outstandingPaise)}. No notice is sent automatically.
          </p>
          <Field label="Opening notes">
            <textarea
              rows={3}
              value={caseNotes}
              onChange={(e) => setCaseNotes(e.target.value)}
              className={inputCls}
              placeholder="Delivery confirmed, two reminders sent by email…"
            />
          </Field>
          {formError ? <Alert>{formError}</Alert> : null}
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setCaseOpen(false)} className="btn-pill h-10 rounded-full px-5 text-[12.5px]">
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="btn-primary h-10 rounded-full px-5 text-[12.5px] font-semibold disabled:opacity-60"
            >
              {busy ? "Opening…" : "Open case"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={payOpen} onClose={() => setPayOpen(false)} title="Record a payment">
        <form onSubmit={addPayment} className="space-y-4">
          <p className="text-[12px] text-mist">
            Outstanding balance: <span className="text-white">{formatINR(inv.outstandingPaise)}</span>
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Amount received (₹)">
              <input
                required
                inputMode="decimal"
                value={payment.amount}
                onChange={(e) => setPayment((p) => ({ ...p, amount: e.target.value }))}
                className={inputCls}
                placeholder={String(inv.outstandingPaise / 100)}
              />
            </Field>
            <Field label="Received on">
              <input
                required
                type="date"
                value={payment.paidOn}
                max={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setPayment((p) => ({ ...p, paidOn: e.target.value }))}
                className={inputCls}
              />
            </Field>
          </div>
          <Field label="Note">
            <input
              value={payment.note}
              onChange={(e) => setPayment((p) => ({ ...p, note: e.target.value }))}
              className={inputCls}
              placeholder="NEFT reference, part payment…"
            />
          </Field>
          {formError ? <Alert>{formError}</Alert> : null}
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setPayOpen(false)} className="btn-pill h-10 rounded-full px-5 text-[12.5px]">
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="btn-primary h-10 rounded-full px-5 text-[12.5px] font-semibold disabled:opacity-60"
            >
              {busy ? "Saving…" : "Save payment"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={uploadOpen} onClose={() => setUploadOpen(false)} title="Upload invoice document" wide>
        <DocumentUploader
          invoiceId={inv.id}
          onUploaded={async () => {
            await load();
          }}
        />
        <p className="mt-3 font-mono text-[9.5px] text-mist">
          Stored privately and linked to this invoice. Categories: {Object.values(CATEGORY_LABEL).slice(0, 4).join(", ")}…
        </p>
      </Modal>
    </div>
  );
}
