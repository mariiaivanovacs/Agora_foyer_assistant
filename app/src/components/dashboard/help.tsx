"use client";

import { useState } from "react";
import type { Dashboard } from "@/lib/dashboard-types";
import { IconDone, IconHelp } from "./icons";
import { Chip, Pane, ago } from "./parts";

export function HelpRequests({ cases, onDone, now }: { cases: Dashboard["openCases"]; onDone: (id: number) => void; now: number }) {
  // "I'm on it" is local to this browser for now (no claim endpoint yet).
  const [claimed, setClaimed] = useState<Set<number>>(new Set());
  const sorted = [...cases].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return (
    <Pane title={`Asking for help · ${cases.length}`} icon={<IconHelp size={20} />} iconTone="--warn" className="lg:max-h-[48%] lg:min-h-0">
      {sorted.length === 0 ? (
        <p className="flex items-center gap-2 p-4 text-sm"><IconDone size={18} className="text-ok" /> All clear. No one is waiting for staff.</p>
      ) : (
        <ul className="lg:min-h-0 lg:overflow-auto">
          {sorted.map((c) => (
            <li key={c.id} className="flex flex-col gap-3 border-b border-l-4 border-b-line border-l-signal px-4 py-3 last:border-b-0 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <b className="text-[15px]">{c.description}</b>
                  <Chip tone="warn">{c.category.replace(/_/g, " ")}</Chip>
                </div>
                <div className="mt-0.5 font-mono text-xs text-slate">
                  #{c.id} · {c.point} · {ago(c.createdAt, now)} ago · {claimed.has(c.id) ? <span className="text-cobalt">you&apos;re on it</span> : "unclaimed"}
                </div>
              </div>
              {claimed.has(c.id) ? (
                <button onClick={() => onDone(c.id)} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-ok px-3 text-[13px] font-bold text-[var(--on-cobalt)]">
                  <IconDone size={16} />Mark done
                </button>
              ) : (
                <div className="flex gap-2">
                  <button onClick={() => setClaimed((s) => new Set(s).add(c.id))} className="h-9 rounded-lg bg-cobalt px-3 text-[13px] font-bold text-[var(--on-cobalt)]">I&apos;m on it</button>
                  <button onClick={() => onDone(c.id)} className="h-9 rounded-lg border border-line px-3 text-[13px] font-bold">Mark done</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Pane>
  );
}
