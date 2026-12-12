"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  FilePlus2,
  FileText,
  Inbox,
  Scale,
  TrendingUp,
  TriangleAlert,
} from "lucide-react";
import { api, errorMessage } from "@/lib/client";
import type { DashboardData } from "@/lib/types";
import { formatDate, formatINR, daysUntil } from "@/lib/utils";
import { Alert, CasePill, EmptyState, InvoicePill, KpiCard, Loading, PageHeader } from "@/components/app/ui";

export default function OverviewPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<DashboardData>("/api/dashboard")
      .then(setData)
      .catch((e) => setError(errorMessage(e)));
  }, []);

  if (error) return <Alert>{error}</Alert>;
  if (!data) return <Loading label="Loading your recovery overview…" />;

  const isEmpty = data.invoiceCount === 0;
  const trendMax = Math.max(1, ...data.trend.flatMap((t) => [t.invoicedPaise, t.recoveredPaise]));

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Recovery overview"
        title="Know what's due."
        description="Every figure below is calculated from the invoices, payments and recovery cases stored in your workspace."
        actions={
          <>
            <Link
              href="/app/invoices?new=1"
              className="btn-primary inline-flex h-10 items-center gap-2 rounded-full px-5 text-[12.5px] font-medium"
            >
              <FilePlus2 size={14} /> New invoice
            </Link>
            <Link
              href="/app/cases"
              className="btn-pill inline-flex h-10 items-center gap-2 rounded-full px-5 text-[12.5px] font-medium"
            >
              <Scale size={14} /> Recovery cases
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Total outstanding"
          value={formatINR(data.totalOutstandingPaise)}
          note={`${data.invoiceCount - data.paidInvoiceCount} invoice${data.invoiceCount - data.paidInvoiceCount === 1 ? "" : "s"} not fully paid`}
          index={0}
        />
        <KpiCard
          label="Overdue invoices"
          value={String(data.overdueInvoiceCount)}
          note={data.overdueInvoiceCount ? "Past their due date" : "Nothing overdue"}
          accent={data.overdueInvoiceCount > 0}
          index={1}
        />
        <KpiCard
          label="Amount recovered"
          value={formatINR(data.recoveredPaise)}
          note={`${formatINR(data.recoveredLast30Paise)} in the last 30 days`}
          index={2}
        />
        <KpiCard
          label="Active recovery cases"
          value={String(data.activeCaseCount)}
          note={data.cases.length ? "Open workflow stages" : "No cases opened yet"}
          index={3}
        />
      </div>

      {isEmpty ? (
        <EmptyState
          icon={<Inbox size={18} />}
          title="Your workspace is ready"
          body="Add your first invoice to start tracking outstanding payments, due dates and recovery actions."
          action={
            <Link
              href="/app/invoices?new=1"
              className="btn-primary inline-flex h-10 items-center gap-2 rounded-full px-5 text-[12.5px] font-medium"
            >
              <FilePlus2 size={14} /> Add your first invoice
            </Link>
          }
        />
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.15fr_1fr]">
        <section className="dash-card p-6">
          <div className="flex items-center justify-between">
            <div className="font-mono text-[10px] tracking-[0.24em] text-mist uppercase">
              Invoiced vs recovered · 6 months
            </div>
            <TrendingUp size={15} className="text-mist" />
          </div>
          <div className="mt-7 flex h-44 items-end gap-3 sm:gap-5">
            {data.trend.map((month) => {
              const invH = Math.round((month.invoicedPaise / trendMax) * 100);
              const recH = Math.round((month.recoveredPaise / trendMax) * 100);
              return (
                <div key={month.month} className="group flex h-full flex-1 flex-col justify-end gap-2">
                  <div className="flex h-full items-end justify-center gap-1">
                    <div
                      className="relative w-1/2 max-w-8 rounded-t-sm bg-white/12 transition-colors group-hover:bg-white/22"
                      style={{ height: `${Math.max(invH, month.invoicedPaise ? 3 : 0)}%` }}
                      title={`Invoiced ${formatINR(month.invoicedPaise)}`}
                    />
                    <div
                      className="relative w-1/2 max-w-8 rounded-t-sm bg-gradient-to-t from-violetdeep to-violethi"
                      style={{ height: `${Math.max(recH, month.recoveredPaise ? 3 : 0)}%` }}
                      title={`Recovered ${formatINR(month.recoveredPaise)}`}
                    />
                  </div>
                  <div className="text-center font-mono text-[9.5px] tracking-[0.1em] text-mist uppercase">
                    {month.label}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-5 flex items-center gap-5 border-t border-white/7 pt-4 font-mono text-[9.5px] tracking-[0.12em] text-mist uppercase">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm bg-white/20" /> Invoiced
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm bg-violethi" /> Recovered
            </span>
          </div>
        </section>

        <section className="dash-card p-6">
          <div className="flex items-center justify-between">
            <div className="font-mono text-[10px] tracking-[0.24em] text-mist uppercase">
              Upcoming payment deadlines
            </div>
            <CalendarClock size={15} className="text-mist" />
          </div>
          <div className="mt-5 space-y-2.5">
            {data.upcoming.map((inv, i) => (
              <Link
                key={inv.id}
                href={`/app/invoices/${inv.id}`}
                className="dash-row flex items-center justify-between gap-3 p-3.5"
                style={{ "--i": i } as React.CSSProperties}
              >
                <div className="min-w-0">
                  <div className="truncate text-[12.5px] text-white">{inv.buyer.name}</div>
                  <div className="mt-0.5 font-mono text-[10px] text-mist">
                    {inv.invoiceNumber} · due {formatDate(inv.dueDate)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono text-[11.5px] text-white">{formatINR(inv.outstandingPaise)}</div>
                  <div className="mt-0.5 font-mono text-[9.5px] text-violethi">
                    {daysUntil(inv.dueDate) === 0 ? "today" : `${daysUntil(inv.dueDate)}d`}
                  </div>
                </div>
              </Link>
            ))}
            {data.upcoming.length === 0 ? (
              <p className="py-6 text-center font-mono text-[11px] text-mist">
                No payment deadlines in the next 30 days.
              </p>
            ) : null}
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.15fr_1fr]">
        <section className="dash-card p-6">
          <div className="flex items-center justify-between">
            <div className="font-mono text-[10px] tracking-[0.24em] text-mist uppercase">
              Recently added invoices
            </div>
            <Link href="/app/invoices" className="font-mono text-[9.5px] tracking-[0.14em] text-violethi uppercase hover:underline">
              View all
            </Link>
          </div>
          <div className="mt-5 space-y-2.5">
            {data.recentInvoices.map((inv, i) => (
              <Link
                key={inv.id}
                href={`/app/invoices/${inv.id}`}
                className="dash-row flex items-center justify-between gap-3 p-3.5"
                style={{ "--i": i } as React.CSSProperties}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 text-mist">
                    <FileText size={13} />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[12.5px] text-white">{inv.buyer.name}</div>
                    <div className="mt-0.5 font-mono text-[10px] text-mist">
                      {inv.invoiceNumber} · {formatINR(inv.amountPaise)}
                    </div>
                  </div>
                </div>
                <InvoicePill status={inv.status} />
              </Link>
            ))}
            {data.recentInvoices.length === 0 ? (
              <p className="py-6 text-center font-mono text-[11px] text-mist">No invoices yet.</p>
            ) : null}
          </div>
        </section>

        <div className="space-y-6">
          <section className="dash-card p-6">
            <div className="flex items-center justify-between">
              <div className="font-mono text-[10px] tracking-[0.24em] text-mist uppercase">
                Overdue attention
              </div>
              <TriangleAlert size={15} className={data.overdueInvoices.length ? "text-[#e0c48a]" : "text-mist"} />
            </div>
            <div className="mt-5 space-y-2.5">
              {data.overdueInvoices.map((inv) => (
                <Link key={inv.id} href={`/app/invoices/${inv.id}`} className="dash-row flex items-center justify-between gap-3 p-3.5">
                  <div className="min-w-0">
                    <div className="truncate text-[12.5px] text-white">{inv.buyer.name}</div>
                    <div className="mt-1 font-mono text-[9.5px] text-mist">{inv.invoiceNumber}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-[11px] text-[#e0c48a]">{inv.overdueDays}d overdue</div>
                    <div className="mt-1 font-mono text-[10.5px] text-fog">{formatINR(inv.outstandingPaise)}</div>
                  </div>
                </Link>
              ))}
              {data.overdueInvoices.length === 0 ? (
                <p className="py-6 text-center font-mono text-[11px] text-mist">No overdue invoices.</p>
              ) : null}
            </div>
          </section>

          <section className="dash-card p-6">
            <div className="flex items-center justify-between">
              <div className="font-mono text-[10px] tracking-[0.24em] text-mist uppercase">Active cases</div>
              <Link href="/app/cases" className="text-mist hover:text-white">
                <ArrowRight size={14} />
              </Link>
            </div>
            <div className="mt-5 space-y-2.5">
              {data.cases.map((c) => (
                <Link key={c.id} href={`/app/cases/${c.id}`} className="dash-row flex items-center justify-between gap-3 p-3.5">
                  <div className="min-w-0">
                    <div className="truncate text-[12.5px] text-white">{c.buyer.name}</div>
                    <div className="mt-1 font-mono text-[9.5px] text-mist">{c.reference}</div>
                  </div>
                  <CasePill status={c.status} />
                </Link>
              ))}
              {data.cases.length === 0 ? (
                <p className="py-6 text-center font-mono text-[11px] text-mist">No recovery cases yet.</p>
              ) : null}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
