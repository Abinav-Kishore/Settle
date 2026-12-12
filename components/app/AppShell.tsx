"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  ChevronRight,
  FileText,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  Scale,
  X,
} from "lucide-react";
import { api } from "@/lib/client";
import type { SessionUser } from "@/lib/types";

const NAV = [
  { href: "/app", label: "Overview", icon: LayoutDashboard },
  { href: "/app/invoices", label: "Invoices", icon: FileText },
  { href: "/app/evidence", label: "Evidence", icon: FolderOpen },
  { href: "/app/cases", label: "Recovery cases", icon: Scale },
  { href: "/app/notifications", label: "Notifications", icon: Bell },
];

export default function AppShell({
  user,
  children,
}: {
  user: SessionUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => setMenuOpen(false), [pathname]);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      api<{ unread: number }>("/api/notifications")
        .then((res) => active && setUnread(res.unread))
        .catch(() => undefined);
    };
    refresh();
    window.addEventListener("settle:notifications", refresh);
    return () => {
      active = false;
      window.removeEventListener("settle:notifications", refresh);
    };
  }, [pathname]);

  async function logout() {
    setLoggingOut(true);
    try {
      await api("/api/auth/logout", { method: "POST" });
      router.replace("/");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  const initials = (user.name || user.email)
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

  const nav = (
    <nav className="space-y-1">
      {NAV.map((item) => {
        const active = item.href === "/app" ? pathname === "/app" : pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`group flex items-center gap-3 rounded-lg px-3 py-2.5 text-[12.5px] transition-colors ${
              active
                ? "border border-violet/35 bg-violet/10 text-white"
                : "border border-transparent text-fog hover:border-white/10 hover:text-white"
            }`}
          >
            <Icon size={15} className={active ? "text-violethi" : "text-mist group-hover:text-fog"} />
            <span className="flex-1">{item.label}</span>
            {item.href === "/app/notifications" && unread > 0 ? (
              <span className="rounded-full bg-violet/25 px-1.5 py-0.5 font-mono text-[9px] text-violethi">
                {unread}
              </span>
            ) : null}
            {active ? <ChevronRight size={12} className="text-violet" /> : null}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="relative min-h-screen bg-ink">
      <div className="fx-spotlight" aria-hidden />
      <div className="fx-vignette" aria-hidden />

      <header className="sticky top-0 z-50 border-b border-white/8 bg-ink/85 backdrop-blur-xl lg:hidden">
        <div className="flex items-center gap-3 px-4 py-3.5">
          <Link href="/app" className="flex items-center gap-2">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z" fill="#f2f1f3" />
            </svg>
            <span className="font-display text-[14px] tracking-[0.18em] text-white">SETTLE</span>
          </Link>
          <div className="ml-auto flex items-center gap-2">
            <Link
              href="/app/notifications"
              aria-label="Notifications"
              className="relative grid h-9 w-9 place-items-center rounded-full border border-white/10"
            >
              <Bell size={14} className="text-fog" />
              {unread > 0 ? (
                <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-violethi" />
              ) : null}
            </Link>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Toggle menu"
              aria-expanded={menuOpen}
              className="grid h-9 w-9 place-items-center rounded-full border border-white/10 text-fog"
            >
              {menuOpen ? <X size={15} /> : <Menu size={15} />}
            </button>
          </div>
        </div>
        {menuOpen ? (
          <div className="border-t border-white/8 px-4 py-4">
            {nav}
            <button
              type="button"
              onClick={logout}
              disabled={loggingOut}
              className="mt-3 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[12.5px] text-mist hover:text-white"
            >
              <LogOut size={15} /> {loggingOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        ) : null}
      </header>

      <div className="mx-auto flex w-full max-w-[1440px]">
        <aside className="sticky top-0 hidden h-screen w-[238px] shrink-0 flex-col border-r border-white/7 px-5 py-6 lg:flex">
          <Link href="/app" className="flex items-center gap-2.5 px-2" data-cursor>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z" fill="#f2f1f3" />
            </svg>
            <span className="font-display text-[15px] tracking-[0.18em] text-white">SETTLE</span>
          </Link>
          <div className="mt-1 px-2 font-mono text-[8.5px] tracking-[0.22em] text-mist uppercase">
            Recovery workspace
          </div>

          <div className="mt-8">{nav}</div>

          <div className="mt-auto space-y-4">
            <div className="rounded-xl border border-white/8 bg-white/2 p-3.5">
              <div className="font-mono text-[9px] tracking-[0.2em] text-mist uppercase">Workspace</div>
              <div className="mt-1.5 truncate text-[12.5px] text-white">{user.businessName || "Your business"}</div>
              <div className="mt-0.5 truncate text-[10.5px] text-mist">{user.email}</div>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-violet/40 bg-violet/15 font-mono text-[10px] text-violethi">
                {initials || "ST"}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12px] text-white">{user.name}</div>
                <div className="truncate font-mono text-[9px] tracking-[0.1em] text-mist uppercase">Signed in</div>
              </div>
              <button
                type="button"
                onClick={logout}
                disabled={loggingOut}
                aria-label="Sign out"
                title="Sign out"
                className="grid h-7 w-7 place-items-center rounded-full border border-white/10 text-mist transition-colors hover:border-white/25 hover:text-white"
              >
                <LogOut size={12} />
              </button>
            </div>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <div className="hidden items-center justify-end gap-3 border-b border-white/7 px-9 py-4 lg:flex">
            <Link
              href="/app/notifications"
              aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
              className="relative grid h-9 w-9 place-items-center rounded-full border border-white/10 text-fog transition-colors hover:border-white/25 hover:text-white"
            >
              <Bell size={14} />
              {unread > 0 ? (
                <span className="status-dot absolute top-2 right-2 h-1.5 w-1.5 rounded-full bg-violethi" />
              ) : null}
            </Link>
          </div>
          <main className="px-5 py-7 lg:px-9 lg:py-9">{children}</main>
        </div>
      </div>
    </div>
  );
}
