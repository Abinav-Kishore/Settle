"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  MessageSquarePlus,
  PackageCheck,
  Scale,
  Upload,
} from "lucide-react";
import { DocumentList, DocumentUploader } from "@/components/app/Documents";
import {
  Alert,
  CasePill,
  Field,
  Loading,
  Modal,
  inputCls,
} from "@/components/app/ui";
import { api, errorMessage } from "@/lib/client";
import type { Activity, CaseRecord, DocumentRecord, Invoice, Payment } from "@/lib/types";
import {
  CASE_STATUSES,
  CASE_STATUS_LABEL,
  formatDate,
  formatDateTime,
  formatINR,
  type CaseStatus,
} from "@/lib/utils";

type Bundle = {
  case: CaseRecord;
  invoice: Invoice | null;
  payments: Payment[];
  documents: DocumentRecord[];
  activity: Activity[];
};

export default function CaseDetailPage() {
  const params = useParams<{ id: string }>();
  const [data, setData] = useState<Bundle | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState<CaseStatus>("overdue");
  const [statusNote, setStatusNote] = useState("");
  const [notes, setNotes] = useState("");
  const [activityNote, setActivityNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [pkgOpen, setPkgOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api<Bundle>(`/api/cases/${params.id}`);
      setData(res);
      setStatus(res.case.status);
      setNotes(res.case.notes);
      setError("");
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [params.id]);

  useEffect(() => {
    load();
  }, [load]);

  async function updateStatus(event: React.FormEvent) {
    event.preventDefault();
    if (!data) return;
    setBusy("status");
    setError("");
    setMessage("");
    try {
      await api(`/api/cases/${data.case.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status, note: statusNote }),
      });
      setStatusNote("");
      setMessage("Status updated and added to the activity history.");
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function saveNotes() {
    if (!data) return;
    setBusy("notes");
    setError("");
    setMessage("");
    try {
      await api(`/api/cases/${data.case.id}`, {
        method: "PATCH",
        body: JSON.stringify({ notes }),
      });
      setMessage("Case notes saved.");
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function addFollowUp(event: React.FormEvent) {
    event.preventDefault();
    if (!data || !activityNote.trim()) return;
    setBusy("note");
    setError("");
    try {
      await api(`/api/cases/${data.case.id}/activity`, {
        method: "POST",
        body: JSON.stringify({ message: activityNote }),
      });
      setActivityNote("");
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function downloadPackage() {
    if (!data) return;
    setBusy("package");
    setError("");
    try {
      const res = await fetch(`/api/cases/${data.case.id}/package?download=1`, {
        credentials: "same-origin",
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error || "Could not generate the evidence package.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `evidence-package-${data.case.reference}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setMessage("Evidence package generated and downloaded. A copy is stored on the case.");
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  if (error && !data) return <Alert>{error}</Alert>;
  if (!data) return <Loading label="Loading recovery case…" />;

  const c = data.case;
  const currentIndex = CASE_STATUSES.indexOf(c.status);
  const canMarkPaid = c.outstandingPaise === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/app/cases"
          className="inline-flex items-center gap-2 font-mono text-[10px] tracking-[0.18em] text-mist uppercase transition-colors hover:text-white"
        >
          <ArrowLeft size={12} /> All recovery cases
        </Link>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setPkgOpen(true)}
            className="btn-primary inline-flex h-9 items-center gap-2 rounded-full px-4 text-[11.5px] font-medium"
          >
            <PackageCheck size={13} /> Evidence package
          </button>
        </div>
      </div>

      {error ? <Alert>{error}</Alert> : null}
      {message ? (
        <p className="inline-flex items-center gap-2 rounded-lg border border-violet/30 bg-violet/8 px-3.5 py-2 font-mono text-[10.5px] text-violethi">
          <CheckCircle2 size={12} /> {message}
        </p>
      ) : null}

      <div className="dash-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono text-[10.5px] tracking-[0.2em] text-mist">{c.reference}</span>
              <CasePill status={c.status} />
              <Link
                href={`/app/invoices/${c.invoiceId}`}
                className="font-mono text-[10px] tracking-[0.12em] text-violethi uppercase hover:underline"
              >
                Invoice {c.invoiceNumber}
              </Link>
            </div>
            <h1 className="font-display mt-3 text-[clamp(22px,2.8vw,32px)] tracking-[0.02em] text-white uppercase">
              {c.buyer.name}
            </h1>
            <p className="mt-2 text-[12.5px] text-mist">
              Opened {formatDateTime(c.createdAt)} · due {formatDate(c.dueDate)}
              {c.overdueDays > 0 ? ` · ${c.overdueDays} days overdue` : ""}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <div className="font-mono text-[9.5px] tracking-[0.22em] text-mist uppercase">Outstanding</div>
            <div className="font-display mt-2 text-[clamp(24px,3vw,34px)] leading-none text-white">
              {formatINR(c.outstandingPaise)}
            </div>
            <div className="mt-2 font-mono text-[10.5px] text-mist">
              {formatINR(c.paidPaise)} recovered of {formatINR(c.amountPaise)}
            </div>
          </div>
        </div>

        <div className="mt-7 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {CASE_STATUSES.map((stage, index) => {
            const done = index < currentIndex;
            const active = index === currentIndex;
            return (
              <div key={stage} className="flex flex-col gap-2">
                <div
                  className={`h-1 rounded-full ${
                    done ? "bg-violet/50" : active ? "bg-gradient-to-r from-violetdeep to-violethi" : "bg-white/8"
                  }`}
                />
                <div
                  className={`font-mono text-[8.5px] tracking-[0.1em] uppercase ${
                    active ? "text-violethi" : done ? "text-fog" : "text-mist"
                  }`}
                >
                  {CASE_STATUS_LABEL[stage]}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.15fr_1fr]">
        <div className="space-y-6">
          <section className="dash-card p-6">
            <div className="font-mono text-[10px] tracking-[0.24em] text-mist uppercase">Case facts</div>
            <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
              {[
                ["Invoice", c.invoiceNumber],
                ["Invoice date", formatDate(c.invoiceDate)],
                ["Due date", formatDate(c.dueDate)],
                ["Invoiced", formatINR(c.amountPaise)],
                ["Recovered", formatINR(c.paidPaise)],
                ["Evidence linked", String(data.documents.length)],
              ].map(([label, value], i) => (
                <div key={label} className="rounded-xl border border-white/7 bg-white/2 p-3.5" style={{ "--i": i } as React.CSSProperties}>
                  <div className="font-mono text-[9px] tracking-[0.2em] text-mist uppercase">{label}</div>
                  <div className="mt-2 font-display text-[13.5px] text-white">{value}</div>
                </div>
              ))}
            </div>
            <div className="mt-5 grid grid-cols-1 gap-4 border-t border-white/7 pt-4 sm:grid-cols-2">
              <div>
                <div className="font-mono text-[9px] tracking-[0.2em] text-mist uppercase">Buyer email</div>
                <div className="mt-1.5 text-[12px] text-fog">{c.buyer.email || "Not recorded"}</div>
              </div>
              <div>
                <div className="font-mono text-[9px] tracking-[0.2em] text-mist uppercase">Buyer phone</div>
                <div className="mt-1.5 text-[12px] text-fog">{c.buyer.phone || "Not recorded"}</div>
              </div>
            </div>
          </section>

          <section className="dash-card p-6">
            <div className="flex items-center justify-between">
              <div className="font-mono text-[10px] tracking-[0.24em] text-mist uppercase">Update recovery stage</div>
              <Scale size={15} className="text-mist" />
            </div>
            <form onSubmit={updateStatus} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="New stage">
                  <select value={status} onChange={(e) => setStatus(e.target.value as CaseStatus)} className={inputCls}>
                    {CASE_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {CASE_STATUS_LABEL[s]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Note for the activity log (optional)">
                  <input
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                    className={inputCls}
                    placeholder="Reminder sent to accounts@buyer.com"
                  />
                </Field>
              </div>
              {status === "payment_received" && !canMarkPaid ? (
                <p className="rounded-lg border border-[#e0c48a]/30 bg-[#e0c48a]/8 px-3.5 py-2.5 text-[11.5px] text-[#e0c48a]">
                  Record the received payment on the invoice first. Settle will not mark payment received while{" "}
                  {formatINR(c.outstandingPaise)} is outstanding.
                </p>
              ) : null}
              <div className="flex items-center justify-between gap-3">
                <p className="font-mono text-[9.5px] text-mist">
                  Stages are recorded as your own reported actions. Settle does not send legal notices.
                </p>
                <button
                  type="submit"
                  disabled={busy === "status"}
                  className="btn-primary inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-4 text-[11.5px] font-medium disabled:opacity-60"
                >
                  {busy === "status" ? "Saving…" : "Update stage"}
                </button>
              </div>
            </form>
          </section>

          <section className="dash-card p-6">
            <div className="flex items-center justify-between">
              <div className="font-mono text-[10px] tracking-[0.24em] text-mist uppercase">Case notes</div>
              <FileText size={14} className="text-mist" />
            </div>
            <textarea
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={`${inputCls} mt-4`}
              placeholder="Negotiation position, promised payment date, contact person…"
            />
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={saveNotes}
                disabled={busy === "notes"}
                className="btn-pill inline-flex h-9 items-center rounded-full px-4 text-[11.5px] font-medium disabled:opacity-60"
              >
                {busy === "notes" ? "Saving…" : "Save notes"}
              </button>
            </div>
          </section>

          <section className="dash-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="font-mono text-[10px] tracking-[0.24em] text-mist uppercase">
                Supporting evidence · {data.documents.length}
              </div>
              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/12 px-3.5 text-[11px] text-fog hover:border-white/25 hover:text-white"
              >
                <Upload size={11} /> Add evidence
              </button>
            </div>
            <div className="mt-4">
              <DocumentList documents={data.documents} onChanged={load} />
            </div>
          </section>
        </div>

        <section className="dash-card h-fit p-6">
          <div className="flex items-center justify-between">
            <div className="font-mono text-[10px] tracking-[0.24em] text-mist uppercase">Activity timeline</div>
            <span className="font-mono text-[9.5px] text-mist">{data.activity.length} entries</span>
          </div>
          <form onSubmit={addFollowUp} className="mt-4 flex items-end gap-2">
            <div className="flex-1">
              <Field label="Add follow-up">
                <input
                  value={activityNote}
                  onChange={(e) => setActivityNote(e.target.value)}
                  className={inputCls}
                  placeholder="Called buyer; promised payment by Friday"
                />
              </Field>
            </div>
            <button
              type="submit"
              disabled={busy === "note" || !activityNote.trim()}
              aria-label="Add follow-up"
              className="btn-primary inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[11.5px] font-medium disabled:opacity-50"
            >
              <MessageSquarePlus size={13} />
            </button>
          </form>

          <div className="relative mt-6 pl-5">
            <span className="absolute top-2 bottom-2 left-[5px] w-px bg-gradient-to-b from-violet/60 to-white/5" aria-hidden />
            <div className="space-y-4">
              {data.activity.map((a, i) => (
                <div key={a.id} className="dash-field relative" style={{ "--i": i } as React.CSSProperties}>
                  <span className="absolute top-[7px] -left-[19px] h-1.5 w-1.5 rounded-full bg-violethi" aria-hidden />
                  <div className="font-mono text-[9.5px] tracking-[0.16em] text-mist uppercase">
                    {formatDateTime(a.createdAt)} · {a.kind}
                  </div>
                  <div className="mt-1 text-[12px] leading-relaxed text-fog">{a.message}</div>
                </div>
              ))}
              {data.activity.length === 0 ? (
                <p className="font-mono text-[11px] text-mist">No activity yet.</p>
              ) : null}
            </div>
          </div>
        </section>
      </div>

      <Modal open={uploadOpen} onClose={() => setUploadOpen(false)} title="Add evidence to this case" wide>
        <DocumentUploader
          caseId={c.id}
          onUploaded={async () => {
            await load();
          }}
        />
      </Modal>

      <Modal open={pkgOpen} onClose={() => setPkgOpen(false)} title="Evidence package">
        <div className="space-y-4">
          <p className="text-[12.5px] leading-relaxed text-mist">
            Generate a consolidated PDF for {c.reference}. It includes the invoice details, buyer information,
            outstanding summary, supporting document list, recovery activity and case notes.
          </p>
          <ul className="space-y-1.5 font-mono text-[10.5px] text-mist">
            <li>· {data.documents.length} supporting documents linked</li>
            <li>· {data.activity.length} activity entries</li>
            <li>· Outstanding {formatINR(c.outstandingPaise)}</li>
          </ul>
          <div className="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              onClick={() => window.open(`/api/cases/${c.id}/package`, "_blank", "noopener")}
              className="btn-pill inline-flex h-10 items-center rounded-full px-5 text-[12.5px] font-medium"
            >
              Preview PDF
            </button>
            <button
              type="button"
              onClick={downloadPackage}
              disabled={busy === "package"}
              className="btn-primary inline-flex h-10 items-center gap-2 rounded-full px-5 text-[12.5px] font-semibold disabled:opacity-60"
            >
              <Download size={13} /> {busy === "package" ? "Generating…" : "Generate & download"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
