"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Scale, Search } from "lucide-react";
import { Alert, CasePill, EmptyState, Field, Loading, Modal, PageHeader, inputCls } from "@/components/app/ui";
import { api, errorMessage } from "@/lib/client";
import type { CaseRecord, Invoice } from "@/lib/types";
import { CASE_STATUS_LABEL, formatDate, formatINR } from "@/lib/utils";

const TABS = [{ key: "all", label: "All" }, ...Object.entries(CASE_STATUS_LABEL).map(([key, label]) => ({ key, label }))];

export default function CasesPage() {
  const router = useRouter();
  const [cases, setCases] = useState<CaseRecord[] | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [invoiceId, setInvoiceId] = useState("");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [cs, inv] = await Promise.all([
        api<{ cases: CaseRecord[] }>("/api/cases"),
        api<{ invoices: Invoice[] }>("/api/invoices"),
      ]);
      setCases(cs.cases);
      setInvoices(inv.invoices);
      setError("");
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const eligible = useMemo(
    () => invoices.filter((i) => !i.caseId && i.outstandingPaise > 0),
    [invoices]
  );

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (cases ?? []).filter((c) => {
      if (tab !== "all" && c.status !== tab) return false;
      if (!q) return true;
      return `${c.reference} ${c.invoiceNumber} ${c.buyer.name}`.toLowerCase().includes(q);
    });
  }, [cases, query, tab]);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setFormError("");
    if (!invoiceId) {
      setFormError("Choose the overdue invoice for this case.");
      return;
    }
    setBusy(true);
    try {
      const res = await api<{ case: CaseRecord }>("/api/cases", {
        method: "POST",
        body: JSON.stringify({ invoiceId, notes }),
      });
      setCreateOpen(false);
      setInvoiceId("");
      setNotes("");
      router.push(`/app/cases/${res.case.id}`);
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Recovery case management"
        title="Recovery cases"
        description="Track each outstanding invoice through a structured workflow, from overdue to notice preparation, negotiation and closure."
        actions={
          <button
            type="button"
            onClick={() => {
              setFormError("");
              setCreateOpen(true);
            }}
            className="btn-primary inline-flex h-10 items-center gap-2 rounded-full px-5 text-[12.5px] font-medium"
          >
            <Plus size={14} /> New recovery case
          </button>
        }
      />

      <div className="dash-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            {TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`tab-pill rounded-full border border-white/10 px-3 py-1.5 font-mono text-[9.5px] tracking-[0.12em] uppercase ${
                  tab === t.key ? "is-on" : "text-mist"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <label className="flex min-w-[220px] items-center gap-2 rounded-full border border-white/10 px-3.5 py-2 focus-within:border-violet/45">
            <Search size={13} className="text-mist" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search case, invoice or buyer"
              className="w-full bg-transparent text-[12.5px] text-white placeholder:text-mist focus:outline-none"
            />
          </label>
        </div>
      </div>

      {error ? <Alert>{error}</Alert> : null}

      {!cases ? (
        <Loading label="Loading recovery cases…" />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Scale size={17} />}
          title={cases.length ? "No cases match this filter" : "No recovery cases yet"}
          body={
            cases.length
              ? "Try another search or stage filter."
              : "Open a case for an outstanding invoice to track evidence, follow-ups and recovery progress."
          }
          action={
            !cases.length ? (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="btn-primary inline-flex h-10 items-center gap-2 rounded-full px-5 text-[12.5px] font-medium"
              >
                <Plus size={14} /> Start a case
              </button>
            ) : null
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {rows.map((c, i) => (
            <Link
              key={c.id}
              href={`/app/cases/${c.id}`}
              className="dash-card dash-field group p-5 transition-colors hover:border-white/20"
              style={{ "--i": i } as React.CSSProperties}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-mono text-[10px] tracking-[0.2em] text-mist">{c.reference}</div>
                  <div className="mt-2 text-[14px] text-white">{c.buyer.name}</div>
                  <div className="mt-1 font-mono text-[10px] text-mist">
                    {c.invoiceNumber} · due {formatDate(c.dueDate)}
                  </div>
                </div>
                <CasePill status={c.status} />
              </div>
              <div className="mt-5 grid grid-cols-3 gap-3 border-t border-white/7 pt-4">
                <div>
                  <div className="font-mono text-[8.5px] tracking-[0.16em] text-mist uppercase">Outstanding</div>
                  <div className="mt-1 font-display text-[14px] text-white">{formatINR(c.outstandingPaise)}</div>
                </div>
                <div>
                  <div className="font-mono text-[8.5px] tracking-[0.16em] text-mist uppercase">Overdue</div>
                  <div className="mt-1 font-display text-[14px] text-white">
                    {c.overdueDays > 0 ? `${c.overdueDays}d` : "—"}
                  </div>
                </div>
                <div>
                  <div className="font-mono text-[8.5px] tracking-[0.16em] text-mist uppercase">Evidence</div>
                  <div className="mt-1 font-display text-[14px] text-white">{c.evidenceCount}</div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="New recovery case">
        <form onSubmit={create} className="space-y-4">
          <Field label="Outstanding invoice" hint="Only unpaid invoices without an existing case are listed.">
            <select value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)} className={inputCls}>
              <option value="">Choose an invoice</option>
              {eligible.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.invoiceNumber} · {i.buyer.name} · {formatINR(i.outstandingPaise)}
                </option>
              ))}
            </select>
          </Field>
          {!eligible.length ? (
            <p className="rounded-lg border border-white/10 bg-white/2 px-3.5 py-2.5 text-[11.5px] text-mist">
              No eligible invoices. Add an unpaid invoice first, or open the existing case for an invoice.
            </p>
          ) : null}
          <Field label="Opening notes">
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={inputCls}
              placeholder="What is the status of this payment? Which reminders were sent?"
            />
          </Field>
          {formError ? <Alert>{formError}</Alert> : null}
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-pill h-10 rounded-full px-5 text-[12.5px]">
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || !eligible.length}
              className="btn-primary h-10 rounded-full px-5 text-[12.5px] font-semibold disabled:opacity-50"
            >
              {busy ? "Opening…" : "Open case"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
