"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Mark } from "@/components/dashboard/parts";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next")?.startsWith("/") ? params.get("next")! : "/dashboard";
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) router.replace(next);
    else setError(res?.status === 401 ? "Wrong password. Ask the event lead." : "Can't reach the server. Try again.");
  }

  return (
    <form onSubmit={submit} className="flex w-full max-w-sm flex-col gap-4 rounded-xl border border-line bg-card p-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Organizer login</h1>
        <p className="text-sm text-slate">For organizers and staff of this event.</p>
      </div>
      <label className="flex flex-col gap-1.5 text-sm font-bold">
        Password
        <input type="password" autoFocus required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password"
          className="h-11 rounded-lg border border-line bg-paper px-3 text-base font-normal outline-none focus:border-cobalt" />
      </label>
      {error && <p role="alert" className="text-sm" style={{ color: "var(--warn)" }}>{error}</p>}
      <button disabled={busy} className="h-11 rounded-lg bg-cobalt font-bold text-[var(--on-cobalt)] disabled:opacity-60">
        {busy ? "Checking…" : "Open dashboard"}
      </button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-paper">
      <header className="flex h-[60px] items-center gap-2 bg-cobalt px-4 text-[var(--on-cobalt)] sm:px-6">
        <Mark />
        <span className="font-display text-2xl font-extrabold tracking-tight">foyer</span>
      </header>
      <main className="grid place-items-center px-4 py-16">
        <Suspense><LoginForm /></Suspense>
      </main>
    </div>
  );
}
