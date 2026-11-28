"use client";

import { useMemo, useState } from "react";
import type { Attendee } from "@/lib/dashboard-types";
import { IconFind, IconPeople } from "./icons";
import { Chip, Pane, SampleTag, clock } from "./parts";

type Filter = "all" | "in" | "not_yet" | "failed";

export function Participants({ attendees, onCheckIn, sample }: {
  attendees: Attendee[]; onCheckIn: (a: Attendee) => Promise<string | null>; sample: boolean;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const counts = useMemo(() => ({
    all: attendees.length,
    in: attendees.filter((a) => a.status === "in").length,
    not_yet: attendees.filter((a) => a.status === "not_yet").length,
    failed: attendees.filter((a) => a.status === "failed").length,
  }), [attendees]);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    const order = { failed: 0, not_yet: 1, in: 2 } as const;
    return attendees
      .filter((a) => filter === "all" || a.status === filter)
      .filter((a) => !term || `${a.name} ${a.team ?? ""} ${a.code}`.toLowerCase().includes(term))
      .sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name));
  }, [attendees, filter, q]);

  async function go(a: Attendee) {
    setBusy(a.code);
    setError(null);
    const err = await onCheckIn(a);
    if (err) setError(`${a.name}: ${err}`);
    setBusy(null);
  }

  const hasTeam = attendees.some((a) => a.team);
  const tabs: [Filter, string][] = [["all", "All"], ["in", "In venue"], ["not_yet", "Not yet"], ["failed", "Failed"]];

  return (
    <Pane title="Participants" fill icon={<IconPeople size={20} />} right={sample ? <SampleTag /> : undefined}>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Filter participants">
          {tabs.map(([k, label]) => (
            <button key={k} role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}
              className={`h-9 rounded-md px-3 text-[13px] font-bold ${filter === k ? "bg-ink text-paper" : "text-slate hover:bg-paper"}`}>
              {label} <span className="font-mono font-normal">{counts[k]}</span>
            </button>
          ))}
        </div>
        <label className="relative ml-auto w-full sm:w-60">
          <span className="sr-only">Search participants</span>
          <IconFind size={16} className="pointer-events-none absolute left-3 top-3 text-slate" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={hasTeam ? "Search name, team, code" : "Search name or code"}
            className="h-10 w-full rounded-lg border border-line bg-paper pl-9 pr-3 text-[15px] outline-none focus:border-cobalt" />
        </label>
      </div>
      {error && <p role="alert" className="border-b border-line px-4 py-2 text-sm" style={{ color: "var(--fail)" }}>{error}</p>}
      <div className="max-h-[420px] overflow-auto lg:max-h-none lg:min-h-0 lg:flex-1">
        {rows.length === 0 ? (
          <p className="p-4 text-sm text-slate">{attendees.length === 0 ? "No one registered yet." : "No one matches this filter."}</p>
        ) : (
          <>
          <ul className="sm:hidden">
            {rows.map((a) => (
              <li key={a.code} className="flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-0">
                <div className="min-w-0 flex-1">
                  <b className="block truncate">{a.name}</b>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                    {a.status === "in" ? <Chip tone="ok">In · {a.checkedInAt ? clock(a.checkedInAt) : ""}</Chip>
                      : a.status === "failed" ? <Chip tone="fail">Failed</Chip>
                      : <Chip tone="muted">Not yet</Chip>}
                    <span className="font-mono text-xs text-slate">{a.point ?? a.code}</span>
                  </div>
                </div>
                {a.status !== "in" && (
                  <button onClick={() => go(a)} disabled={busy === a.code}
                    className="h-11 shrink-0 rounded-lg bg-cobalt px-3 text-[13px] font-bold text-[var(--on-cobalt)] disabled:opacity-60">
                    {busy === a.code ? "…" : "Check in"}
                  </button>
                )}
              </li>
            ))}
          </ul>
          <table className="hidden w-full text-left text-sm sm:table">
            <thead className="sticky top-0 bg-card text-xs uppercase tracking-wide text-slate">
              <tr className="border-b border-line">
                <th className="px-4 py-2 font-bold">Name</th>{hasTeam && <th className="px-2 py-2 font-bold">Team</th>}
                <th className="px-2 py-2 font-bold">Status</th><th className="px-2 py-2 font-bold">Point</th><th className="px-4 py-2"><span className="sr-only">Action</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.code} className="border-b border-line last:border-0">
                  <td className="px-4 py-2"><b>{a.name}</b><div className="font-mono text-xs text-slate">{a.code}</div></td>
                  {hasTeam && <td className="px-2 py-2 font-mono text-xs text-slate">{a.team ?? "–"}</td>}
                  <td className="px-2 py-2">
                    {a.status === "in" ? <Chip tone="ok">In · {a.checkedInAt ? clock(a.checkedInAt) : ""}</Chip>
                      : a.status === "failed" ? <Chip tone="fail">Failed · {a.failReason ?? "scan error"}</Chip>
                      : <Chip tone="muted">Not yet</Chip>}
                  </td>
                  <td className="px-2 py-2 text-slate">{a.point ?? "–"}</td>
                  <td className="px-4 py-2 text-right">
                    {a.status !== "in" && (
                      <button onClick={() => go(a)} disabled={busy === a.code}
                        className="h-9 rounded-lg bg-cobalt px-3 text-[13px] font-bold text-[var(--on-cobalt)] disabled:opacity-60">
                        {busy === a.code ? "Checking…" : "Check in"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </>
        )}
      </div>
    </Pane>
  );
}
