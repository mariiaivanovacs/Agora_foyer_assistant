"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Dashboard, FeedKind, Outcome } from "@/lib/dashboard-types";
import { IconAsk, IconDoor, IconFail, IconHelp, IconSign, IconUpdate } from "./icons";
import { Chip, Pane, clock } from "./parts";

const TOPIC_LABEL: Record<string, string> = { schedule: "Schedule", directions: "Directions", registration: "Registration", faq: "FAQ", help: "Help" };

function KindIcon({ kind, outcome }: { kind: FeedKind; outcome: Outcome }) {
  if (outcome === "not_found") return <IconFail size={18} style={{ color: "var(--fail)" }} />;
  if (kind === "checkin") return <IconDoor size={18} className="text-ok" />;
  if (kind === "help") return <IconHelp size={18} className="text-warn" />;
  if (kind === "direction") return <IconSign size={18} className="text-cobalt" />;
  if (kind === "update") return <IconUpdate size={18} className="text-cobalt" />;
  return <IconAsk size={18} className="text-cobalt" />;
}

function OutcomeChip({ kind, outcome }: { kind: FeedKind; outcome: Outcome }) {
  if (kind === "update") return <Chip tone="muted">update</Chip>;
  if (outcome === "checked_in") return <Chip tone="ok">checked in</Chip>;
  if (outcome === "needs_human") return <Chip tone="warn">needs a human</Chip>;
  if (outcome === "not_found") return <Chip tone="fail">not found</Chip>;
  return <Chip tone="muted">answered</Chip>;
}

export function Analytics({ data, now }: { data: Dashboard; now: number }) {
  // Show buckets up to now only (the backend returns the whole day).
  const series = data.arrivals.filter((b) => new Date(b.bucketStart).getTime() <= now).map((b) => ({ t: clock(b.bucketStart), n: b.count }));
  const total = series.reduce((s, b) => s + b.n, 0);
  const peak = series.reduce((p, b) => (b.n > p.n ? b : p), { t: "", n: 0 });
  const topMax = Math.max(1, ...data.topTopics.map((t) => t.count));
  const pointMax = Math.max(1, ...data.byPoint.map((p) => p.count));

  return (
      <div className="grid gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <Pane title="Arrivals per 10 min" fill right={peak.n > 0 ? <span className="font-mono text-xs text-slate">peak {peak.t} · {peak.n}</span> : undefined}>
          {total === 0 ? (
            <p className="p-4 text-sm text-slate">No arrivals yet. The curve starts with the first check-in.</p>
          ) : (
            <div className="h-[240px] px-2 pb-2 pt-3 lg:h-auto lg:min-h-[200px] lg:flex-1" role="img" aria-label={`Arrivals per 10 minutes, ${total} total, peak ${peak.n} at ${peak.t}`}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={series} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--line)" />
                  <XAxis dataKey="t" tick={{ fill: "var(--slate)", fontSize: 11, fontFamily: "var(--font-jetbrains)" }} tickLine={false} axisLine={{ stroke: "var(--line)" }} interval="preserveStartEnd" minTickGap={24} />
                  <YAxis allowDecimals={false} tick={{ fill: "var(--slate)", fontSize: 11, fontFamily: "var(--font-jetbrains)" }} tickLine={false} axisLine={false} width={40} />
                  <Tooltip
                    cursor={{ stroke: "var(--slate)", strokeDasharray: "3 3" }}
                    contentStyle={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 8, color: "var(--ink)", fontSize: 13 }}
                    labelStyle={{ color: "var(--slate)", fontFamily: "var(--font-jetbrains)" }}
                    formatter={(v) => [`${v} check-ins`, ""]} separator=""
                  />
                  <Area type="monotone" dataKey="n" stroke="var(--cobalt)" strokeWidth={2} fill="var(--cobalt)" fillOpacity={0.12}
                    dot={false} activeDot={{ r: 5, stroke: "var(--card)", strokeWidth: 2, fill: "var(--cobalt)" }} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Pane>

        <Pane title="What people ask" fill>
          <div className="flex flex-col gap-3 p-4 text-sm">
            {data.topTopics.length === 0 && <p className="text-slate">No questions yet.</p>}
            {data.topTopics.map((t) => (
              <div key={t.topic}>
                <div className="flex justify-between"><span>{TOPIC_LABEL[t.topic] ?? t.topic}</span><span className="font-mono text-slate">{t.count}</span></div>
                <div className="mt-1 h-2 rounded bg-paper"><div className="h-2 rounded" style={{ width: `${(t.count / topMax) * 100}%`, background: t.topic === "help" ? "var(--warn)" : "var(--cobalt)" }} /></div>
              </div>
            ))}
            <div className="mt-1 border-t border-line pt-3">
              <span className="font-display text-2xl font-extrabold">{data.totals.answeredWithoutStaffPct}%</span>
              <span className="ml-2 text-slate">answered without staff</span>
            </div>
            <div className="border-t border-line pt-3">
              <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate">Check-ins by point</div>
              {data.byPoint.map((p) => (
                <div key={p.pointId} className="mb-2">
                  <div className="flex justify-between"><span>{p.name}</span><span className="font-mono text-slate">{p.count}</span></div>
                  <div className="mt-1 h-2 rounded bg-paper"><div className="h-2 rounded bg-cobalt" style={{ width: `${(p.count / pointMax) * 100}%` }} /></div>
                </div>
              ))}
            </div>
          </div>
        </Pane>

        <Pane title="Live feed" fill right={<span className="text-[13px] text-slate">last 20</span>}>
          {data.feed.length === 0 ? (
            <p className="p-4 text-sm text-slate">Waiting for the first visitor.</p>
          ) : (
            <ul className="max-h-[420px] overflow-auto lg:max-h-none">
              {data.feed.slice(0, 20).map((f) => (
                <li key={f.id} className="flex items-center gap-2.5 border-b border-line px-4 py-2 text-sm last:border-0">
                  <span className="font-mono text-xs text-slate">{clock(f.at)}</span>
                  <KindIcon kind={f.kind} outcome={f.outcome} />
                  <span className="min-w-0 flex-1 truncate">{f.text} <span className="text-slate">· {f.point}</span></span>
                  <OutcomeChip kind={f.kind} outcome={f.outcome} />
                </li>
              ))}
            </ul>
          )}
        </Pane>
      </div>
  );
}
