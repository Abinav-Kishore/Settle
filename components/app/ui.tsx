"use client";

import { X } from "lucide-react";
import type { ReactNode } from "react";
import { INVOICE_STATUS_LABEL, type InvoiceStatus } from "@/lib/utils";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-5">
      <div>
        <div className="eyebrow mb-3">
          <span className="tick">/</span>&nbsp;&nbsp;{eyebrow}
        </div>
        <h1 className="font-display text-[clamp(24px,3.2vw,36px)] tracking-[0.02em] text-white uppercase">
          {title}
        </h1>
        {description ? <p className="lead mt-2.5 max-w-2xl text-[13px]">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-3">{actions}</div> : null}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[95] flex items-start justify-center overflow-y-auto bg-void/80 p-4 backdrop-blur-sm sm:p-8"
      data-lenis-prevent
    >
      <button
        type="button"
        aria-label="Close dialog"
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default"
        tabIndex={-1}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`dash-card relative my-auto w-full ${wide ? "max-w-3xl" : "max-w-xl"} p-6 shadow-2xl`}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 className="font-display text-[18px] tracking-[0.06em] text-white uppercase">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-8 w-8 place-items-center rounded-full border border-white/10 text-fog transition-colors hover:border-white/25 hover:text-white"
          >
            <X size={14} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/12 px-6 py-14 text-center">
      <div className="grid h-11 w-11 place-items-center rounded-full border border-violet/35 bg-violet/10 text-violethi">
        {icon}
      </div>
      <h3 className="mt-4 text-[14px] font-semibold text-white">{title}</h3>
      <p className="mt-1.5 max-w-sm text-[12.5px] leading-relaxed text-mist">{body}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function Loading({ label = "Loading records…" }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 py-16 text-[12px] text-mist" role="status">
      <span className="h-3.5 w-3.5 animate-spin rounded-full border border-white/20 border-t-violethi" />
      {label}
    </div>
  );
}

export function Alert({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p className="rounded-lg border border-red-400/25 bg-red-400/8 px-3.5 py-2.5 text-[12px] text-red-200" role="alert">
      {children}
    </p>
  );
}

export const inputCls =
  "w-full rounded-lg border border-white/12 bg-void/40 px-3.5 py-2.5 text-[13px] text-white placeholder:text-mist/70 transition-colors focus:border-violet/60 focus:outline-none";

export function Field({
  label,
  children,
  hint,
  className,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  className?: string;
}) {
  return (
    <label className={`block ${className ?? ""}`}>
      <span className="mb-1.5 block font-mono text-[9.5px] tracking-[0.2em] text-mist uppercase">
        {label}
      </span>
      {children}
      {hint ? <span className="mt-1 block text-[10.5px] text-mist">{hint}</span> : null}
    </label>
  );
}

const STATUS_TONE: Record<InvoiceStatus, string> = {
  paid: "text-violethi border-violet/45 bg-violet/10",
  overdue: "text-[#e0c48a] border-[#e0c48a]/35 bg-[#e0c48a]/10",
  partial: "text-fog border-white/18 bg-white/4",
  unpaid: "text-fog border-white/14 bg-white/3",
};

export function InvoicePill({ status }: { status: InvoiceStatus }) {
  return (
    <span
      className={`inline-flex rounded-full border px-2.5 py-1 font-mono text-[9.5px] tracking-[0.14em] uppercase ${STATUS_TONE[status]}`}
    >
      {INVOICE_STATUS_LABEL[status]}
    </span>
  );
}

export function CasePill({ status }: { status: string }) {
  const tone =
    status === "closed"
      ? "text-mist border-white/10"
      : status === "payment_received"
        ? "text-violethi border-violet/45 bg-violet/10"
        : status === "overdue"
          ? "text-[#e0c48a] border-[#e0c48a]/35 bg-[#e0c48a]/10"
          : "text-fog border-white/16";
  return (
    <span className={`inline-flex rounded-full border px-2.5 py-1 font-mono text-[9.5px] tracking-[0.14em] uppercase ${tone}`}>
      {status.replace(/_/g, " ")}
    </span>
  );
}

export function KpiCard({
  label,
  value,
  note,
  accent,
  index = 0,
}: {
  label: string;
  value: string;
  note: string;
  accent?: boolean;
  index?: number;
}) {
  return (
    <div className="dash-card stat-card dash-field p-5" style={{ "--i": index } as React.CSSProperties}>
      <div className="relative z-10">
        <div className="font-mono text-[9.5px] tracking-[0.24em] text-mist uppercase">{label}</div>
        <div className={`font-display mt-3 text-[clamp(20px,2.2vw,27px)] leading-none ${accent ? "text-violethi" : "text-white"}`}>
          {value}
        </div>
        <div className="mt-3 font-mono text-[10.5px] text-mist">{note}</div>
      </div>
    </div>
  );
}
