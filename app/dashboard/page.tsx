import { redirect } from "next/navigation";

/** The old hardcoded demonstration is gone. Old links now open the real app. */
export default function LegacyDashboardPage() {
  redirect("/app");
}
