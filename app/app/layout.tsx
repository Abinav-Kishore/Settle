import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AppShell from "@/components/app/AppShell";
import { getSessionUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "SETTLE — Recovery workspace",
  description: "Track invoices, evidence and recovery cases in one place.",
};

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return <AppShell user={user}>{children}</AppShell>;
}
