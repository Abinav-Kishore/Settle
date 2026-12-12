"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, ShieldCheck } from "lucide-react";
import { api, errorMessage } from "@/lib/client";
import { Alert, inputCls } from "@/components/app/ui";

type Mode = "login" | "register";

export default function AuthPanel({ mode }: { mode: Mode }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: "",
    businessName: "",
    email: "",
    password: "",
  });

  const isRegister = mode === "register";

  function set(key: keyof typeof form, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (isRegister) {
        await api("/api/auth/register", {
          method: "POST",
          body: JSON.stringify(form),
        });
      } else {
        await api("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ email: form.email, password: form.password }),
        });
      }
      router.replace("/app");
      router.refresh();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-void">
      <div className="fx-spotlight" aria-hidden />
      <div className="fx-vignette" aria-hidden />

      <div className="mx-auto grid min-h-screen max-w-[1180px] grid-cols-1 lg:grid-cols-[1fr_460px]">
        <div className="flex flex-col justify-between px-6 py-8 lg:px-12 lg:py-12">
          <Link href="/" className="inline-flex items-center gap-2.5" data-cursor>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z" fill="#f2f1f3" />
            </svg>
            <span className="font-display text-[15px] tracking-[0.18em] text-white">SETTLE</span>
          </Link>

          <div className="max-w-lg py-14">
            <div className="eyebrow mb-5">
              <span className="tick">/</span>&nbsp;&nbsp;Evidence first, policy always
            </div>
            <h1 className="h-display text-[clamp(34px,5vw,62px)] text-white">
              Know what&apos;s due.
              <br />
              <span className="accent">know what to do.</span>
            </h1>
            <p className="lead mt-6 max-w-md text-[14px]">
              One workspace for outstanding payments, supporting documents and recovery cases.
              Every dashboard figure comes from records you enter.
            </p>
            <ul className="mt-9 space-y-3.5 text-[12.5px] text-fog">
              {[
                "Invoices with real due dates and payment tracking",
                "Evidence attached to invoices and recovery cases",
                "Structured case workflow and a downloadable evidence package",
              ].map((line) => (
                <li key={line} className="flex items-start gap-3">
                  <ShieldCheck size={15} className="mt-0.5 shrink-0 text-violet" />
                  {line}
                </li>
              ))}
            </ul>
          </div>

          <p className="font-mono text-[9.5px] tracking-[0.18em] text-mist uppercase">
            MSME delayed-payment evidence &amp; recovery
          </p>
        </div>

        <div className="flex items-center justify-center border-t border-white/7 px-6 py-12 lg:border-t-0 lg:border-l lg:px-10">
          <div className="w-full max-w-[380px]">
            <h2 className="font-display text-[24px] tracking-[0.03em] text-white uppercase">
              {isRegister ? "Create your account" : "Sign in"}
            </h2>
            <p className="mt-2 text-[12.5px] leading-relaxed text-mist">
              {isRegister
                ? "Set up your business workspace. Your records stay in your account."
                : "Enter your account details to open your recovery workspace."}
            </p>

            <form onSubmit={submit} className="mt-7 space-y-4">
              {isRegister ? (
                <>
                  <label className="block">
                    <span className="mb-1.5 block font-mono text-[9.5px] tracking-[0.2em] text-mist uppercase">
                      Your name
                    </span>
                    <input
                      required
                      minLength={2}
                      autoComplete="name"
                      value={form.name}
                      onChange={(e) => set("name", e.target.value)}
                      className={inputCls}
                      placeholder="Asha Verma"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block font-mono text-[9.5px] tracking-[0.2em] text-mist uppercase">
                      Business name
                    </span>
                    <input
                      required
                      minLength={2}
                      autoComplete="organization"
                      value={form.businessName}
                      onChange={(e) => set("businessName", e.target.value)}
                      className={inputCls}
                      placeholder="Verma Components Pvt Ltd"
                    />
                  </label>
                </>
              ) : null}

              <label className="block">
                <span className="mb-1.5 block font-mono text-[9.5px] tracking-[0.2em] text-mist uppercase">
                  Email
                </span>
                <input
                  required
                  type="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={(e) => set("email", e.target.value)}
                  className={inputCls}
                  placeholder="you@business.com"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block font-mono text-[9.5px] tracking-[0.2em] text-mist uppercase">
                  Password
                </span>
                <input
                  required
                  type="password"
                  minLength={isRegister ? 8 : 1}
                  autoComplete={isRegister ? "new-password" : "current-password"}
                  value={form.password}
                  onChange={(e) => set("password", e.target.value)}
                  className={inputCls}
                  placeholder={isRegister ? "At least 8 characters" : "Your password"}
                />
              </label>

              {error ? <Alert>{error}</Alert> : null}

              <button
                type="submit"
                disabled={busy}
                data-cursor
                className="btn-primary group inline-flex h-11 w-full items-center justify-center gap-2 rounded-full px-6 text-[13px] font-semibold disabled:opacity-60"
              >
                {busy ? "Please wait…" : isRegister ? "Create account" : "Sign in"}
                {!busy ? (
                  <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" />
                ) : null}
              </button>
            </form>

            <p className="mt-6 text-center text-[12px] text-mist">
              {isRegister ? "Already have an account? " : "New to Settle? "}
              <Link
                href={isRegister ? "/login" : "/register"}
                className="text-violethi underline-offset-4 hover:underline"
              >
                {isRegister ? "Sign in" : "Create an account"}
              </Link>
            </p>

            <Link
              href="/"
              className="mt-7 inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.18em] text-mist uppercase transition-colors hover:text-white"
            >
              <ArrowLeft size={11} /> Back to site
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
