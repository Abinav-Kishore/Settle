"use client";

import { useState } from "react";
import { api, errorMessage } from "@/lib/client";
import { parseRupees } from "@/lib/utils";
import type { Invoice } from "@/lib/types";
import { Alert, Field, inputCls, Modal } from "./ui";

function isoToday(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

export default function InvoiceForm({
  open,
  onClose,
  onSaved,
  initial,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (invoice: Invoice) => void;
  initial?: Invoice | null;
}) {
  const editing = !!initial;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState(() => ({
    invoiceNumber: initial?.invoiceNumber ?? "",
    invoiceDate: initial?.invoiceDate ?? isoToday(),
    dueDate: initial?.dueDate ?? isoToday(30),
    amount: initial ? String(initial.amountPaise / 100) : "",
    buyerName: initial?.buyer.name ?? "",
    buyerEmail: initial?.buyer.email ?? "",
    buyerPhone: initial?.buyer.phone ?? "",
    buyerAddress: initial?.buyer.address ?? "",
    notes: initial?.notes ?? "",
    paymentStatus: "unpaid",
    received: "",
    receivedOn: isoToday(),
  }));

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((f) => {
      const next = { ...f, [key]: value };
      if (key === "paymentStatus" && value === "paid") next.received = f.amount;
      return next;
    });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const amountPaise = parseRupees(form.amount);
    if (!amountPaise || amountPaise <= 0) {
      setError("Enter an invoice amount greater than zero.");
      return;
    }
    let payment: { amountPaise: number; paidOn: string; note: string } | null = null;
    if (!editing && form.paymentStatus !== "unpaid") {
      const received = parseRupees(form.received);
      if (!received || received <= 0) {
        setError("Enter the amount received.");
        return;
      }
      if (received > amountPaise) {
        setError("The received amount cannot be more than the invoice amount.");
        return;
      }
      payment = { amountPaise: received, paidOn: form.receivedOn, note: "Recorded at invoice creation" };
    }

    const payload = {
      invoiceNumber: form.invoiceNumber,
      invoiceDate: form.invoiceDate,
      dueDate: form.dueDate,
      amountPaise,
      notes: form.notes,
      buyerName: form.buyerName,
      buyerEmail: form.buyerEmail,
      buyerPhone: form.buyerPhone,
      buyerAddress: form.buyerAddress,
      payment,
    };

    setBusy(true);
    try {
      const res = await api<{ invoice: Invoice }>(
        editing ? `/api/invoices/${initial!.id}` : "/api/invoices",
        { method: editing ? "PATCH" : "POST", body: JSON.stringify(payload) }
      );
      onSaved(res.invoice);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={editing ? "Edit invoice" : "New invoice"} wide>
      <form onSubmit={submit} className="space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Invoice number">
            <input
              required
              value={form.invoiceNumber}
              onChange={(e) => set("invoiceNumber", e.target.value)}
              className={inputCls}
              placeholder="INV-0001"
            />
          </Field>
          <Field label="Invoice date">
            <input
              required
              type="date"
              value={form.invoiceDate}
              onChange={(e) => set("invoiceDate", e.target.value)}
              className={inputCls}
            />
          </Field>
          <Field label="Due date">
            <input
              required
              type="date"
              value={form.dueDate}
              min={form.invoiceDate}
              onChange={(e) => set("dueDate", e.target.value)}
              className={inputCls}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Amount (₹)">
            <input
              required
              inputMode="decimal"
              value={form.amount}
              onChange={(e) => set("amount", e.target.value)}
              className={inputCls}
              placeholder="125000"
            />
          </Field>
          {!editing ? (
            <>
              <Field label="Payment status">
                <select
                  value={form.paymentStatus}
                  onChange={(e) => set("paymentStatus", e.target.value)}
                  className={inputCls}
                >
                  <option value="unpaid">Not paid</option>
                  <option value="partial">Partially paid</option>
                  <option value="paid">Paid in full</option>
                </select>
              </Field>
              <Field label="Amount received (₹)">
                <input
                  inputMode="decimal"
                  disabled={form.paymentStatus === "unpaid"}
                  value={form.paymentStatus === "unpaid" ? "" : form.received}
                  onChange={(e) => set("received", e.target.value)}
                  className={`${inputCls} disabled:opacity-40`}
                  placeholder="0"
                />
              </Field>
            </>
          ) : (
            <div className="sm:col-span-2">
              <div className="mb-1.5 block font-mono text-[9.5px] tracking-[0.2em] text-mist uppercase">
                Recorded payments
              </div>
              <div className="rounded-lg border border-white/10 bg-white/2 px-3.5 py-2.5 text-[12.5px] text-fog">
                ₹{(initial!.paidPaise / 100).toLocaleString("en-IN")} received. Manage payments on the invoice page.
              </div>
            </div>
          )}
        </div>

        {!editing && form.paymentStatus !== "unpaid" ? (
          <Field label="Payment received on">
            <input
              required
              type="date"
              value={form.receivedOn}
              max={isoToday()}
              onChange={(e) => set("receivedOn", e.target.value)}
              className={inputCls}
            />
          </Field>
        ) : null}

        <div className="border-t border-white/8 pt-5">
          <div className="mb-4 font-mono text-[10px] tracking-[0.24em] text-violethi uppercase">Buyer / debtor</div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Business name">
              <input
                required
                minLength={2}
                value={form.buyerName}
                onChange={(e) => set("buyerName", e.target.value)}
                className={inputCls}
                placeholder="Meridian Traders Pvt Ltd"
              />
            </Field>
            <Field label="Email">
              <input
                type="email"
                value={form.buyerEmail}
                onChange={(e) => set("buyerEmail", e.target.value)}
                className={inputCls}
                placeholder="accounts@buyer.com"
              />
            </Field>
            <Field label="Phone">
              <input
                value={form.buyerPhone}
                onChange={(e) => set("buyerPhone", e.target.value)}
                className={inputCls}
                placeholder="+91 ..."
              />
            </Field>
            <Field label="Address">
              <input
                value={form.buyerAddress}
                onChange={(e) => set("buyerAddress", e.target.value)}
                className={inputCls}
                placeholder="Billing address"
              />
            </Field>
          </div>
        </div>

        <Field label="Notes">
          <textarea
            rows={2}
            value={form.notes}
            onChange={(e) => set("notes", e.target.value)}
            className={inputCls}
            placeholder="Payment terms, purchase order reference, reminders sent…"
          />
        </Field>

        {error ? <Alert>{error}</Alert> : null}

        <div className="flex flex-wrap justify-end gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="btn-pill inline-flex h-10 items-center rounded-full px-5 text-[12.5px] font-medium"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="btn-primary inline-flex h-10 items-center rounded-full px-5 text-[12.5px] font-semibold disabled:opacity-60"
          >
            {busy ? "Saving…" : editing ? "Save changes" : "Create invoice"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
