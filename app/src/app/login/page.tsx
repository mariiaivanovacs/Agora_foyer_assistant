"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Mark } from "@/components/dashboard/parts";
import { IconEye, IconEyeOff } from "@/components/dashboard/icons";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next")?.startsWith("/") ? params.get("next")! : "/dashboard";
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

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
    <form onSubmit={submit} className="flex h-fit w-full max-w-sm flex-col gap-5 self-start rounded-2xl sm:self-center border border-line bg-card p-5 sm:p-7">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-[28px] font-bold leading-tight">Organizer login</h1>
        <p className="text-[15px] text-slate">For organizers and staff of this event.</p>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="pw" className="text-sm font-bold">Password</label>
        <div className="relative">
          {/* text-base (16px) stops iPhone from zooming into the field */}
          <input id="pw" type={show ? "text" : "password"} autoFocus required value={password}
            onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            aria-invalid={!!error} aria-describedby={error ? "pw-error" : undefined}
            className="h-12 w-full rounded-xl border border-line bg-paper pl-3.5 pr-12 text-base outline-none focus:border-cobalt" />
          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}
            className="absolute right-1 top-1 grid h-10 w-10 place-items-center rounded-lg text-slate hover:bg-card hover:text-ink">
            {show ? <IconEyeOff size={20} /> : <IconEye size={20} />}
          </button>
        </div>
      </div>
      {error && (
        <p id="pw-error" role="alert" className="text-sm font-bold" style={{ color: "color-mix(in srgb, var(--warn) 70%, var(--ink))" }}>{error}</p>
      )}
      <button disabled={busy || !password} className="h-12 rounded-xl bg-cobalt text-base font-bold text-[var(--on-cobalt)] disabled:opacity-60">
        {busy ? "Checking…" : "Open dashboard"}
      </button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-paper">
      <header className="flex h-[60px] shrink-0 items-center gap-2 bg-cobalt px-4 text-[var(--on-cobalt)] sm:px-6">
        <Mark />
        <span className="font-display text-2xl font-extrabold tracking-tight">foyer</span>
      </header>
      {/* Phone: form near the top so the keyboard never covers it. Laptop: centred. */}
      <main className="flex flex-1 justify-center px-4 pb-8 pt-8 sm:items-center sm:pt-8">
        <Suspense><LoginForm /></Suspense>
      </main>
    </div>
  );
}
