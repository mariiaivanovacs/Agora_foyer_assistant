"use client";
import { useEffect, useRef, useState } from "react";
import { Mark } from "./Mark";
import { useVoice } from "./useVoice";

type Msg = { role: "user" | "assistant"; content: string; needsHuman?: boolean };

const CHIPS = [
  { label: "Schedule", text: "What's happening next?" },
  { label: "Find a room", text: "Where is the AI workshop?" },
  { label: "Get help", text: "I can't find my registration, I need help." },
];

const GREETING: Msg = { role: "assistant", content: "Hi, I'm Foyer, your front desk. Ask me about the schedule, rooms, or your registration." };

export default function Kiosk({ point }: { point: string }) {
  const [msgs, setMsgs] = useState<Msg[]>([GREETING]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkin, setCheckin] = useState<{ title: string; subtitle: string; state: string } | null>(null);
  const [news, setNews] = useState<{ id: number; text: string }[]>([]);
  const voice = useVoice(point);
  const voiceOnRef = useRef(false);

  // Live announcements from the organizer chat.
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await fetch(`/api/announcements?point=${point}`, { cache: "no-store" });
        if (r.ok && alive) setNews(await r.json());
      } catch {}
    };
    load();
    const t = setInterval(load, 3000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [point]);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, busy]);

  // Show the latest check-in from this reception point's camera.
  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const r = await fetch(`/api/device/screen?point=${point}`, { cache: "no-store" });
        if (r.ok && alive) {
          const s = await r.json();
          if (s.state !== "idle") setCheckin(s);
          else setCheckin((c) => (c && c.state !== "idle" ? c : null));
        }
      } catch {}
    };
    tick();
    const t = setInterval(tick, 1500);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [point]);

  // Live captions: while voice is on, show what Agora heard and what Foyer said.
  useEffect(() => {
    const on = voice.state === "listening" || voice.state === "speaking";
    voiceOnRef.current = on;
    if (!on) return;
    let after = -1;
    let alive = true;
    const tick = async () => {
      try {
        const r = await fetch(`/api/voice/log?point=${point}&after=${after}`, { cache: "no-store" });
        const d = await r.json();
        if (!alive) return;
        if (after >= 0 && d.turns.length) {
          setMsgs((m) => [...m, ...d.turns.map((t: { role: "user" | "assistant"; text: string }) => ({ role: t.role, content: t.text }))]);
        }
        after = d.last;
      } catch {}
    };
    tick();
    const t = setInterval(tick, 800);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [voice.state, point]);

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    const next = [...msgs, { role: "user" as const, content: q }];
    setMsgs(next);
    setInput("");
    setBusy(true);
    try {
      const r = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ point, messages: next.filter((m) => m !== GREETING).map(({ role, content }) => ({ role, content })) }),
      });
      const data = await r.json();
      setMsgs((m) => [...m, { role: "assistant", content: data.text || "Sorry, something went wrong. Please ask a staff member.", needsHuman: data.needsHuman }]);
    } catch {
      setMsgs((m) => [...m, { role: "assistant", content: "I'm offline right now. Please go to the help desk at the main entrance.", needsHuman: true }]);
    } finally {
      setBusy(false);
    }
  }

  const voiceOn = voice.state === "listening" || voice.state === "speaking" || voice.state === "starting";

  return (
    <main className="mx-auto flex h-dvh max-w-3xl flex-col bg-paper text-[20px] leading-relaxed">
      <header className="flex items-center gap-3 bg-cobalt px-5 py-4 text-[var(--on-cobalt)]">
        <Mark size={36} color="var(--on-cobalt)" />
        <div className="flex-1">
          <div className="font-display text-3xl font-extrabold leading-none tracking-tight">foyer</div>
          <div className="text-base opacity-90">Front desk · {point === "level2" ? "Level 2 lobby" : "Main entrance"}</div>
        </div>
      </header>

      {news.map((n) => (
        <div key={n.id} role="alert" className="flex items-start gap-3 border-b border-line bg-card px-5 py-3">
          <span className="mt-2 inline-block h-3 w-3 shrink-0 rounded-full" style={{ background: "var(--signal)" }} aria-hidden="true" />
          <div>
            <div className="text-base font-bold text-slate">From the organizers</div>
            <div>{n.text}</div>
          </div>
        </div>
      ))}

      {checkin && (
        <div
          role="status"
          className="flex items-center gap-3 border-b border-line bg-card px-5 py-3"
          style={{ borderLeft: `6px solid ${checkin.state === "not_found" ? "var(--warn)" : "var(--ok)"}` }}
        >
          <span className="font-bold" style={{ color: checkin.state === "not_found" ? "var(--warn)" : "var(--ok)" }}>
            {checkin.state === "not_found" ? "needs a human" : "verified"}
          </span>
          <span>
            {checkin.title} <span className="font-mono text-base text-slate">{checkin.subtitle}</span>
          </span>
        </div>
      )}

      <section className="flex-1 space-y-4 overflow-y-auto px-5 py-5" aria-live="polite">
        {msgs.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
            <div
              className={
                m.role === "user"
                  ? "max-w-[85%] rounded-2xl rounded-br-md bg-cobalt px-4 py-3 text-[var(--on-cobalt)]"
                  : "max-w-[85%] whitespace-pre-line rounded-2xl rounded-bl-md border border-line bg-card px-4 py-3"
              }
              style={m.needsHuman ? { borderLeft: "6px solid var(--signal)" } : undefined}
            >
              {m.content}
              {m.needsHuman && <div className="mt-2 text-base font-bold text-warn">Staff notified</div>}
            </div>
          </div>
        ))}
        {busy && <div className="text-slate">Foyer is checking…</div>}
        <div ref={endRef} />
      </section>

      <div className="flex flex-wrap gap-2 px-5 pb-3">
        {CHIPS.map((c) => (
          <button
            key={c.label}
            onClick={() => send(c.text)}
            className="rounded-full border border-line bg-card px-4 py-2 text-lg font-bold text-cobalt hover:border-cobalt"
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="border-t border-line bg-card px-5 py-4">
        <button
          onClick={() => (voiceOn ? voice.stop() : voice.start())}
          className="mb-3 flex w-full items-center justify-center gap-3 rounded-2xl bg-cobalt px-5 py-4 font-display text-2xl font-extrabold text-[var(--on-cobalt)]"
        >
          <span
            className={`inline-block h-4 w-4 rounded-full ${voice.state === "speaking" || voice.state === "listening" ? "animate-pulse" : ""}`}
            style={{ background: "var(--signal)" }}
          />
          {voice.state === "off" || voice.state === "error"
            ? "Talk to Foyer"
            : voice.state === "starting"
              ? "Connecting…"
              : voice.state === "speaking"
                ? "Foyer is speaking · tap to end"
                : "Listening · tap to end"}
        </button>
        {voiceOn && voice.state !== "starting" && (
          <div className="mb-3 flex items-center gap-3 text-base text-slate" aria-label="Microphone level">
            <span>Mic</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-line">
              <div className="h-full rounded-full bg-ok transition-[width] duration-150" style={{ width: `${Math.min(100, Math.round(voice.micLevel * 160))}%` }} />
            </div>
            <span className="w-28 text-right">{voice.micLevel > 0.05 ? "hearing you" : "quiet"}</span>
          </div>
        )}
        {voice.error && <p className="mb-3 text-base text-warn">{voice.error}</p>}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="flex gap-2"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Type a question…"
            aria-label="Your question"
            className="min-w-0 flex-1 rounded-xl border border-line bg-paper px-4 py-3 outline-none focus:border-cobalt"
          />
          <button disabled={busy || !input.trim()} className="rounded-xl border-2 border-cobalt px-5 font-bold text-cobalt disabled:opacity-40">
            Ask
          </button>
        </form>
      </div>
    </main>
  );
}
