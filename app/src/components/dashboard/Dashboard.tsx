"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Dashboard as D, Attendee } from "@/lib/dashboard-types";
import { dashboardEmpty, dashboardMock } from "@/lib/dashboard-mock";
import { Header, Tiles, Pane, ago, clock } from "./parts";
import { Venue, LastScans } from "./venue";
import { Participants } from "./participants";
import { HelpRequests } from "./help";
import { Announcements } from "./announcements";
import { Analytics } from "./analytics";

export type Source = "live" | "sample" | "offline";

const POLL_MS = 2000;
const PENDING = ["attendees", "scans", "zones", "announcements"] as const;

export default function Dashboard({ demo }: { demo?: string }) {
  const router = useRouter();
  const [data, setData] = useState<D | null>(null);
  const [source, setSource] = useState<Source>("live");
  const [sampleFields, setSampleFields] = useState<string[]>([]);
  const [lastOk, setLastOk] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  // Optimistic changes, applied over every poll until the server catches up.
  const [doneCases, setDoneCases] = useState<Set<number>>(new Set());
  const [endedAnn, setEndedAnn] = useState<Set<number>>(new Set());
  const [manualIn, setManualIn] = useState<Record<string, string>>({});
  const hadLive = useRef(false);
  const [tab, setTab] = useState<Tab>("live");

  const load = useCallback(async () => {
    if (demo === "empty" || demo === "sample") {
      setData(demo === "empty" ? dashboardEmpty() : dashboardMock());
      setSource("sample");
      setSampleFields([]);
      setLastOk(Date.now());
      return;
    }
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (res.status === 401) {
        router.replace("/login?next=/dashboard");
        return;
      }
      if (res.status === 404) throw new Error("missing");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const live = (await res.json()) as D;
      const mock = dashboardMock();
      const filled: string[] = [];
      const merged: D = { ...live, totals: { ...live.totals } };
      for (const k of PENDING) {
        if (merged[k] === undefined) {
          (merged as Record<string, unknown>)[k] = mock[k];
          filled.push(k);
        }
      }
      if (filled.includes("zones")) {
        // No per-hall presence data: show the real reception points, never invented hall counts.
        merged.zones = live.byPoint.map((p) => ({
          id: p.pointId, name: p.name, count: p.count,
          openHelp: live.openCases.filter((c) => c.point === p.name).length,
        }));
        filled.splice(filled.indexOf("zones"), 1);
      }
      if (merged.totals.failedCheckins === undefined) {
        merged.totals.failedCheckins = live.feed.filter((f) => f.outcome === "not_found").length;
      }
      hadLive.current = true;
      setData(merged);
      setSampleFields(filled);
      setSource("live");
      setLastOk(Date.now());
    } catch (e) {
      if (hadLive.current) {
        setSource("offline"); // keep the last real data on screen
      } else if (!(e instanceof Error && e.message.startsWith("HTTP"))) {
        setData(dashboardMock());
        setSource("sample");
        setSampleFields([]);
        setLastOk(Date.now());
      } else {
        setSource("offline");
      }
    }
  }, [demo, router]);

  useEffect(() => {
    load();
    const t = setInterval(load, POLL_MS);
    const c = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearInterval(t); clearInterval(c); };
  }, [load]);

  const view = useMemo(() => {
    if (!data) return null;
    const openCases = data.openCases.filter((c) => !doneCases.has(c.id));
    const announcements = (data.announcements ?? []).filter((a) => !endedAnn.has(a.id));
    const attendees: Attendee[] = (data.attendees ?? []).map((a) =>
      manualIn[a.code] && a.status !== "in" ? { ...a, status: "in", checkedInAt: manualIn[a.code], point: "Staff desk" } : a,
    );
    const extraIn = attendees.filter((a) => manualIn[a.code] && (data.attendees ?? []).find((o) => o.code === a.code)?.status !== "in").length;
    return { ...data, openCases, announcements, attendees, totals: { ...data.totals, checkedIn: data.totals.checkedIn + extraIn, openHelp: openCases.length } };
  }, [data, doneCases, endedAnn, manualIn]);

  async function markDone(id: number) {
    setDoneCases((s) => new Set(s).add(id));
    if (source === "sample") return;
    const res = await fetch(`/api/help/${id}/done`, { method: "POST" }).catch(() => null);
    const ok = res?.ok && (await res.json().catch(() => ({}))).ok !== false;
    if (!ok) setDoneCases((s) => { const n = new Set(s); n.delete(id); return n; });
  }

  async function endAnnouncement(id: number) {
    setEndedAnn((s) => new Set(s).add(id));
    if (source === "sample") return;
    const res = await fetch(`/api/announcements/${id}/end`, { method: "POST" }).catch(() => null);
    if (!res?.ok) setEndedAnn((s) => { const n = new Set(s); n.delete(id); return n; });
  }

  async function checkIn(a: Attendee): Promise<string | null> {
    const stamp = new Date().toISOString();
    setManualIn((m) => ({ ...m, [a.code]: stamp }));
    if (source === "sample" || sampleFields.includes("attendees")) return null;
    const res = await fetch("/api/checkin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: a.code, point: "entrance", method: "staff" }),
    }).catch(() => null);
    const body = res ? await res.json().catch(() => ({})) : {};
    if (!res?.ok || !["checked_in", "already"].includes(body.outcome)) {
      setManualIn((m) => { const n = { ...m }; delete n[a.code]; return n; });
      return body.error || body.outcome || "Check-in failed";
    }
    return null;
  }

  if (!view) {
    return (
      <div className="min-h-screen bg-paper">
        <Header event="Loading…" status="Connecting" tone="idle" />
        <p className="p-6 text-slate">Loading the dashboard…</p>
      </div>
    );
  }

  const secs = lastOk ? Math.max(0, Math.round((now - lastOk) / 1000)) : 0;
  const status =
    source === "offline" ? `Offline · showing data from ${lastOk ? clock(new Date(lastOk).toISOString()) : "earlier"}`
    : source === "sample" ? (demo ? "Demo data" : "Sample data · backend not reachable")
    : `Live · updated ${secs} s ago`;

  const tabs: { id: Tab; label: string; badge?: number }[] = [
    { id: "live", label: "Live", badge: view.openCases.length },
    { id: "people", label: `Participants · ${view.attendees.length}` },
    { id: "analytics", label: "Analytics" },
  ];

  // Laptop and up: the page fits the screen and each pane scrolls inside. Phone: normal scrolling page.
  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink lg:h-dvh lg:overflow-hidden">
      <Header event={view.event.name} status={status} tone={source === "live" ? "live" : source === "offline" ? "down" : "idle"} />
      {source === "offline" && (
        <div role="status" className="border-b border-line bg-[color-mix(in_srgb,var(--signal)_22%,var(--card))] px-4 py-2 text-sm sm:px-6">
          Can&apos;t reach the server. The numbers below may be out of date; retrying every 2 seconds.
        </div>
      )}
      <main className="mx-auto flex w-full max-w-[1480px] flex-1 flex-col gap-3 px-4 py-3 sm:px-6 lg:min-h-0">
        <Tiles totals={view.totals} onHelp={() => setTab("live")} />
        <div role="tablist" aria-label="Dashboard views" className="flex gap-1 overflow-x-auto border-b border-line">
          {tabs.map((t) => (
            <button key={t.id} role="tab" id={`tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`panel-${t.id}`}
              onClick={() => setTab(t.id)}
              className={`-mb-px flex h-11 shrink-0 items-center gap-2 whitespace-nowrap border-b-[3px] px-3 sm:px-4 text-[15px] font-bold ${tab === t.id ? "border-cobalt text-ink" : "border-transparent text-slate hover:text-ink"}`}>
              {t.label}
              {!!t.badge && (
                <span className="grid h-5 min-w-5 place-items-center rounded-full bg-signal px-1.5 text-xs text-[#141821]" aria-label={`${t.badge} asking for help`}>{t.badge}</span>
              )}
            </button>
          ))}
        </div>
        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="flex flex-col gap-3 lg:min-h-0 lg:flex-1">
          {tab === "live" && (
            <div className="grid gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
              <div className="flex min-w-0 flex-col gap-3 lg:min-h-0">
                <Venue zones={view.zones ?? []} notYet={view.totals.registered - view.totals.checkedIn} sample={sampleFields.includes("zones")} />
                <LastScans scans={view.scans ?? []} sample={sampleFields.includes("scans")} fill />
              </div>
              <div className="flex min-w-0 flex-col gap-3 lg:min-h-0">
                <HelpRequests cases={view.openCases} onDone={markDone} now={now} />
                <Announcements
                  items={view.announcements}
                  onEnd={endAnnouncement}
                  onChanged={load}
                  sample={sampleFields.includes("announcements") || source === "sample"}
                />
              </div>
            </div>
          )}
          {tab === "people" && <Participants attendees={view.attendees} onCheckIn={checkIn} sample={sampleFields.includes("attendees")} />}
          {tab === "analytics" && <Analytics data={view} now={now} />}
        </div>
        <footer className="text-center font-mono text-xs text-slate lg:hidden">
          foyer · {view.byPoint.length} reception points · {ago(view.event.startsAt, now)} since doors opened
        </footer>
      </main>
    </div>
  );
}

type Tab = "live" | "people" | "analytics";

export { Pane };
