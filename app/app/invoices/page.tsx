"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { FilePlus2, FileText, Search } from "lucide-react";
import InvoiceForm from "@/components/app/InvoiceForm";
import { Alert, EmptyState, InvoicePill, Loading, PageHeader, inputCls } from "@/components/app/ui";
import { api, errorMessage } from "@/lib/client";
import type { Invoice } from "@/lib/types";
import { formatDate, formatINR } from "@/lib/utils";

const TABS = [
  { key: "all", label: "All" },
  { key: "overdue", label: "Overdue" },
  { key: "unpaid", label: "Unpaid" },
  { key: "partial", label: "Part paid" },
  { key: "paid", label: "Paid" },
];

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("all");
  const [formOpen, setFormOpen] = useState(false);

  async function load() {
    try {
      const res = await api<{ invoices: Invoice[] }>("/api/invoices");
      setInvoices(res.invoices);
      setError("");
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  useEffect(() => {
    load();
    if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("new") === "1") {
      setFormOpen(true);
    }
  }, []);

  const rows = useMemo(() => {
    if (!invoices) return [];
    const q = query.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (tab !== "all" && inv.status !== tab) return false;
      if (!q) return true;
      return `${inv.invoiceNumber} ${inv.buyer.name} ${inv.buyer.email} ${inv.caseReference ?? ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [invoices, query, tab]);

  const totals = useMemo(() => {
    const list = invoices ?? [];
    return {
      outstanding: list.reduce((s, i) => s + i.outstandingPaise, 0),
      overdue: list.filter((i) => i.status === "overdue").length,
    };
  }, [invoices]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Invoice management"
        title="Invoices"
        description="Record invoices with their due dates. Overdue status is calculated automatically from the due date and recorded payments."
        actions={
          <button
            type="button"
            onClick={() => setFormOpen(true)}
            className="btn-primary inline-flex h-10 items-center gap-2 rounded-full px-5 text-[12.5px] font-medium"
          >
            <FilePlus2 size={14} /> New invoice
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
                className={`tab-pill rounded-full border border-white/10 px-3.5 py-1.5 font-mono text-[10px] tracking-[0.14em] uppercase ${
                  tab === t.key ? "is-on" : "text-mist"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <label className="flex min-w-[230px] items-center gap-2 rounded-full border border-white/10 px-3.5 py-2 focus-within:border-violet/45">
            <Search size={13} className="text-mist" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search invoice, buyer or case"
              className="w-full bg-transparent text-[12.5px] text-white placeholder:text-mist focus:outline-none"
            />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap gap-5 border-t border-white/7 pt-4 font-mono text-[10px] tracking-[0.12em] text-mist uppercase">
          <span>{rows.length} shown</span>
          <span>Outstanding {formatINR(totals.outstanding)}</span>
          <span className={totals.overdue ? "text-[#e0c48a]" : ""}>{totals.overdue} overdue</span>
        </div>
      </div>

      {error ? <Alert>{error}</Alert> : null}

      {!invoices ? (
        <Loading label="Loading invoices…" />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<FileText size={17} />}
          title={invoices.length ? "No invoices match this filter" : "No invoices yet"}
          body={
            invoices.length
              ? "Try another search or status filter."
              : "Add your first invoice to track the amount, due date and payment status."
          }
          action={
            !invoices.length ? (
              <button
                type="button"
                onClick={() => setFormOpen(true)}
                className="btn-primary inline-flex h-10 items-center gap-2 rounded-full px-5 text-[12.5px] font-medium"
              >
                <FilePlus2 size={14} /> Add invoice
              </button>
            ) : null
          }
        />
      ) : (
        <div className="dash-card overflow-hidden">
          <div className="hidden grid-cols-[1.1fr_1.4fr_0.8fr_0.8fr_0.7fr_0.7fr] gap-4 border-b border-white/8 px-5 py-3 font-mono text-[9px] tracking-[0.2em] text-mist uppercase md:grid">
            <span>Invoice</span>
            <span>Buyer</span>
            <span>Due date</span>
            <span className="text-right">Amount</span>
            <span className="text-right">Outstanding</span>
            <span className="text-right">Status</span>
          </div>
          {rows.map((inv, i) => (
            <Link
              key={inv.id}
              href={`/app/invoices/${inv.id}`}
              className="grid grid-cols-1 gap-2 border-b border-white/6 px-5 py-3.5 transition-colors last:border-b-0 hover:bg-white/2 md:grid-cols-[1.1fr_1.4fr_0.8fr_0.8fr_0.7fr_0.7fr] md:items-center md:gap-4"
              style={{ "--i": i } as React.CSSProperties}
            >
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11.5px] text-white">{inv.invoiceNumber}</span>
                {inv.caseReference ? (
                  <span className="rounded-full border border-violet/30 px-1.5 py-0.5 font-mono text-[8.5px] text-violethi">
                    {inv.caseReference}
                  </span>
                ) : null}
              </div>
              <div className="min-w-0">
                <div className="truncate text-[12.5px] text-fog">{inv.buyer.name}</div>
                <div className="mt-0.5 font-mono text-[9.5px] text-mist md:hidden">
                  Due {formatDate(inv.dueDate)} · {formatINR(inv.amountPaise)}
                </div>
              </div>
              <div className="hidden font-mono text-[10.5px] text-mist md:block">
                {formatDate(inv.dueDate)}
                {inv.overdueDays > 0 && inv.status !== "paid" ? (
                  <span className="ml-1.5 text-[#e0c48a]">+{inv.overdueDays}d</span>
                ) : null}
              </div>
              <div className="hidden text-right font-mono text-[11px] text-fog md:block">
                {formatINR(inv.amountPaise)}
              </div>
              <div className="flex items-center justify-between md:contents">
                <span className="font-mono text-[11px] text-white md:text-right">
                  {formatINR(inv.outstandingPaise)}
                </span>
                <span className="md:text-right">
                  <InvoicePill status={inv.status} />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}

      {formOpen ? (
        <InvoiceForm
          open={formOpen}
          onClose={() => setFormOpen(false)}
          onSaved={() => load()}
        />
      ) : null}
    </div>
  );
}
