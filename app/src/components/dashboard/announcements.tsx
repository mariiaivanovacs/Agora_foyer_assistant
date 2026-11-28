"use client";

import { useEffect, useRef, useState } from "react";
import type { Announcement } from "@/lib/dashboard-types";
import { IconHorn, IconSend } from "./icons";
import { Pane, SampleTag, clock } from "./parts";

type Msg = { role: "user" | "assistant"; content: string };

const HINTS = [
  "Announce: judging starts in 10 minutes in Hall A",
  "Lunch is moved to 13:15",
  "Judging is now in Room 204",
  "Add info: Parking - free after 18:00",
  "list announcements",
];

export function Announcements({ items, onEnd, onChanged, sample }: {
  items: Announcement[]; onEnd: (id: number) => void; onChanged: () => void; sample: boolean;
}) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => { logRef.current?.scrollTo({ top: logRef.current.scrollHeight }); }, [msgs, busy]);

  async function send(content: string) {
    const c = content.trim();
    if (!c || busy) return;
    const next = [...msgs, { role: "user" as const, content: c }];
    setMsgs(next);
    setText("");
    setBusy(true);
    try {
      const res = await fetch("/api/organizer/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.slice(-10) }),
      });
      if (res.status === 401) throw new Error("Your login expired. Reload the page and log in again.");
      if (!res.ok) throw new Error("The server didn't answer. Nothing was changed.");
      const body = (await res.json()) as { text: string; changed: boolean };
      setMsgs((m) => [...m, { role: "assistant", content: body.text }]);
      if (body.changed) onChanged();
    } catch (e) {
      setMsgs((m) => [...m, { role: "assistant", content: e instanceof Error ? e.message : "Something went wrong. Nothing was changed." }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Pane title="Announcements" fill icon={<IconHorn size={20} />} right={<>{sample && <SampleTag />}<span className="text-[13px] text-slate">Foyer answers visitors with these</span></>}>
      {items.length === 0 ? (
        <p className="border-b border-line px-4 py-3 text-sm text-slate">No live announcements. Type one below.</p>
      ) : (
        <ul className="max-h-40 overflow-auto border-b border-line">
          {items.map((a) => (
            <li key={a.id} className="flex items-center gap-3 border-b border-line px-4 py-2.5 text-sm last:border-0">
              <span className="h-2.5 w-2.5 flex-none rounded-full bg-signal" aria-hidden />
              <span className="min-w-0 flex-1">
                {a.text}
                <span className="block font-mono text-xs text-slate">
                  #{a.id} · {a.point ? `only ${a.point}` : "all points"} · since {clock(a.createdAt)}{a.expiresAt ? ` · until ${clock(a.expiresAt)}` : ""}
                </span>
              </span>
              <button onClick={() => onEnd(a.id)} className="h-9 rounded-lg border border-line px-3 text-[13px] font-bold">End</button>
            </li>
          ))}
        </ul>
      )}
      <div ref={logRef} className="flex max-h-[260px] flex-col gap-2 overflow-auto px-4 py-3 lg:max-h-none lg:min-h-0 lg:flex-1" aria-live="polite">
        {msgs.length === 0 && (
          <div className="flex flex-wrap gap-1.5">
            {HINTS.map((h) => (
              <button key={h} onClick={() => send(h)} className="rounded-full border border-line px-3 py-1.5 text-left text-xs text-slate hover:border-cobalt hover:text-ink">{h}</button>
            ))}
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`max-w-[88%] whitespace-pre-line rounded-xl px-3 py-2 text-sm ${m.role === "user" ? "self-end bg-cobalt text-[var(--on-cobalt)]" : "self-start bg-paper"}`}>
            {m.content}
          </div>
        ))}
        {busy && <div className="self-start rounded-xl bg-paper px-3 py-2 text-sm text-slate">Working on it…</div>}
      </div>
      <form className="flex gap-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <label className="sr-only" htmlFor="org-chat">Message to Foyer</label>
        <input id="org-chat" value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Lunch is moved to 13:15"
          className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-paper px-3 text-[15px] outline-none focus:border-cobalt" />
        <button disabled={busy || !text.trim()} className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-cobalt px-4 text-sm font-bold text-[var(--on-cobalt)] disabled:opacity-50">
          <IconSend size={16} />Send
        </button>
      </form>
    </Pane>
  );
}
