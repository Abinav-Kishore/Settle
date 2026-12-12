"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, BellRing, CheckCheck, PackageCheck, Scale, TriangleAlert } from "lucide-react";
import { Alert, Loading, PageHeader } from "@/components/app/ui";
import { api, errorMessage } from "@/lib/client";
import type { NotificationRecord } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

const ICONS = {
  deadline: BellRing,
  overdue: TriangleAlert,
  followup: Scale,
  package: PackageCheck,
  case: Scale,
} as const;

export default function NotificationsPage() {
  const [items, setItems] = useState<NotificationRecord[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api<{ notifications: NotificationRecord[] }>("/api/notifications");
      setItems(res.notifications);
      setError("");
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function markAll() {
    setBusy(true);
    try {
      await api("/api/notifications", { method: "PATCH" });
      window.dispatchEvent(new Event("settle:notifications"));
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function markOne(id: string) {
    try {
      await api(`/api/notifications/${id}`, { method: "PATCH" });
      setItems((list) => (list ? list.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)) : list));
      window.dispatchEvent(new Event("settle:notifications"));
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  const unread = items?.filter((n) => !n.readAt).length ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Notifications & follow-ups"
        title="Notifications"
        description="Alerts are generated from your stored invoices and cases: approaching deadlines, newly overdue invoices and recovery updates."
        actions={
          <button
            type="button"
            onClick={markAll}
            disabled={busy || !unread}
            className="btn-pill inline-flex h-10 items-center gap-2 rounded-full px-5 text-[12.5px] font-medium disabled:opacity-40"
          >
            <CheckCheck size={14} /> Mark all read
          </button>
        }
      />

      {error ? <Alert>{error}</Alert> : null}

      {!items ? (
        <Loading label="Loading notifications…" />
      ) : items.length === 0 ? (
        <div className="dash-card flex flex-col items-center px-6 py-16 text-center">
          <div className="grid h-11 w-11 place-items-center rounded-full border border-violet/35 bg-violet/10 text-violethi">
            <Bell size={17} />
          </div>
          <h3 className="mt-4 text-[14px] font-semibold text-white">No notifications yet</h3>
          <p className="mt-1.5 max-w-sm text-[12.5px] text-mist">
            Add an invoice with a due date. Settle will notify you when it approaches and when it becomes overdue.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((n, i) => {
            const Icon = ICONS[n.kind as keyof typeof ICONS] ?? Bell;
            return (
              <div
                key={n.id}
                className={`dash-row flex flex-wrap items-start justify-between gap-4 p-4 ${n.readAt ? "opacity-70" : ""}`}
                style={{ "--i": i } as React.CSSProperties}
              >
                <div className="flex min-w-0 items-start gap-3.5">
                  <span
                    className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full border ${
                      n.readAt ? "border-white/10 text-mist" : "border-violet/40 bg-violet/10 text-violethi"
                    }`}
                  >
                    <Icon size={14} />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13px] text-white">{n.title}</span>
                      {!n.readAt ? (
                        <span className="rounded-full border border-violet/40 px-1.5 py-0.5 font-mono text-[8px] tracking-[0.12em] text-violethi uppercase">
                          New
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-[12px] text-mist">{n.body}</p>
                    <p className="mt-1.5 font-mono text-[9px] tracking-[0.14em] text-mist/70 uppercase">
                      {formatDateTime(n.createdAt)} · {n.kind}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {n.link ? (
                    <Link
                      href={n.link}
                      onClick={() => !n.readAt && markOne(n.id)}
                      className="font-mono text-[9.5px] tracking-[0.14em] text-violethi uppercase hover:underline"
                    >
                      Open
                    </Link>
                  ) : null}
                  {!n.readAt ? (
                    <button
                      type="button"
                      onClick={() => markOne(n.id)}
                      className="font-mono text-[9.5px] tracking-[0.14em] text-mist uppercase hover:text-white"
                    >
                      Mark read
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
