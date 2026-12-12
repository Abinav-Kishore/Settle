import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AuthPanel from "@/components/auth/AuthPanel";
import { getSessionUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "SETTLE — Sign in",
};

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await getSessionUser()) redirect("/app");
  return <AuthPanel mode="login" />;
}
