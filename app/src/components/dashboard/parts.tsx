import type { ReactNode } from "react";
import type { Dashboard } from "@/lib/dashboard-types";
import { IconDoor, IconFail, IconHelp, IconPeople, IconWait } from "./icons";

export function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export function ago(iso: string, now: number): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return `${h} h ${m % 60} min`;
}

/** Tinted background from a token: tint("--ok") */
export const tint = (v: string, pct = 14) => `color-mix(in srgb, var(${v}) ${pct}%, var(--card))`;

export function Mark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <path fill="var(--on-cobalt)" fillRule="evenodd" d="M8 60V30A24 24 0 0 1 56 30V50L62 60Z M20 60V32A12 12 0 0 1 44 32V60Z" />
      <circle cx="32" cy="41" r="5" fill="var(--signal)" />
    </svg>
  );
}

export function Header({ event, status, tone }: { event: string; status: string; tone: "live" | "down" | "idle" }) {
  const dot = tone === "live" ? "var(--signal)" : tone === "down" ? "var(--slate)" : "var(--line)";
  return (
    <header className="flex min-h-[60px] flex-wrap items-center gap-x-4 gap-y-1 bg-cobalt px-4 py-2 text-[var(--on-cobalt)] sm:px-6">
      <div className="flex items-center gap-2">
        <Mark />
        <span className="font-display text-2xl font-extrabold tracking-tight">foyer</span>
      </div>
      <span className="hidden h-6 w-px bg-[var(--on-cobalt)] opacity-30 sm:block" />
      <span className="text-[15px]">{event}</span>
      <span className="ml-auto flex items-center gap-2 text-[13px]" aria-live="polite">
        <span className={`h-2 w-2 rounded-full ${tone === "live" ? "animate-pulse" : ""}`} style={{ background: dot }} />
        {status}
      </span>
    </header>
  );
}

/** fill: on laptop+ the pane takes the free height and its body scrolls inside (the page itself never scrolls). */
export function Pane({ title, icon, iconTone = "--cobalt", right, children, className = "", fill = false }: {
  title: string; icon?: ReactNode; iconTone?: string; right?: ReactNode; children: ReactNode; className?: string; fill?: boolean;
}) {
  return (
    <section className={`flex min-w-0 flex-col rounded-xl border border-line bg-card ${fill ? "lg:min-h-0 lg:flex-1" : ""} ${className}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-4 py-3">
        {icon && (
          <span className="grid h-8 w-8 flex-none place-items-center rounded-lg" style={{ background: tint(iconTone), color: `var(${iconTone})` }}>
            {icon}
          </span>
        )}
        <h2 className="font-display text-[17px] font-bold">{title}</h2>
        {right && <div className="ml-auto flex flex-wrap items-center gap-2">{right}</div>}
      </div>
      {fill ? <div className="flex flex-col lg:min-h-0 lg:flex-1 lg:overflow-auto">{children}</div> : children}
    </section>
  );
}

export function SampleTag() {
  return <span className="rounded-full border border-dashed border-line px-2 py-0.5 font-mono text-[11px] text-slate">sample data</span>;
}

export function Chip({ tone, children }: { tone: "ok" | "warn" | "fail" | "muted"; children: ReactNode }) {
  const v = tone === "ok" ? "--ok" : tone === "warn" ? "--warn" : tone === "fail" ? "--fail" : "--slate";
  return (
    <span className="inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold"
      style={{ background: tint(v, 16), color: tone === "muted" ? "var(--slate)" : `color-mix(in srgb, var(${v}) 80%, var(--ink))` }}>
      {children}
    </span>
  );
}

export function Tiles({ totals, onHelp }: { totals: Dashboard["totals"]; onHelp?: () => void }) {
  const notYet = Math.max(0, totals.registered - totals.checkedIn);
  const pct = totals.registered ? Math.round((totals.checkedIn / totals.registered) * 100) : 0;
  const tiles = [
    { label: "Registered", n: totals.registered, icon: <IconPeople size={18} />, tone: "--cobalt" },
    { label: `In the venue · ${pct}%`, n: totals.checkedIn, icon: <IconDoor size={18} />, tone: "--ok", strong: true },
    { label: "Still to come", n: notYet, icon: <IconWait size={18} />, tone: "--slate" },
    { label: "Failed check-ins", n: totals.failedCheckins ?? 0, icon: <IconFail size={18} />, tone: "--fail" },
    { label: "Asking for help", n: totals.openHelp, icon: <IconHelp size={18} />, tone: "--warn", alert: totals.openHelp > 0 },
  ];
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
      {tiles.map((t) => {
        const body = (
          <>
            <div className="flex items-center gap-2 text-[13px] text-slate">
              <span style={{ color: `var(${t.tone})` }}>{t.icon}</span>{t.label}
            </div>
            <div className="font-display text-[34px] font-extrabold leading-[1.1] tabular-nums">{t.n}</div>
          </>
        );
        const cls = "rounded-xl bg-card px-4 py-2.5 text-left";
        const style = { border: t.alert ? "2px solid var(--signal)" : "1px solid var(--line)" };
        return t.alert && onHelp ? (
          <button key={t.label} onClick={onHelp} className={`${cls} hover:brightness-95`} style={style} title="Show help requests">{body}</button>
        ) : (
          <div key={t.label} className={cls} style={style}>{body}</div>
        );
      })}
    </div>
  );
}
