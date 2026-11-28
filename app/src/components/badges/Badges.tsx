"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Mark } from "@/components/kiosk/Mark";

type Row = { code: string; name: string; checkedInAt: string | null; point: string | null };

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kuala_Lumpur" });

// Organizer page to get test badges: show a QR big on screen (to hold up to the Mosaico) or download it.
// Refreshes every 2 s so a badge flips to "checked in" right after the scan.
export default function Badges() {
  const [rows, setRows] = useState<Row[]>([]);
  const [q, setQ] = useState("");
  const [big, setBig] = useState<{ code: string; name: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await fetch("/api/badges", { cache: "no-store" });
        if (r.status === 401) {
          window.location.href = "/login?next=/badges";
          return;
        }
        const d = await r.json();
        if (alive) {
          setRows(d.attendees);
          setErr(null);
        }
      } catch {
        if (alive) setErr("Can't reach the server.");
      }
    };
    load();
    const t = setInterval(load, 2000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? rows.filter((r) => r.name.toLowerCase().includes(s) || r.code.toLowerCase().includes(s)) : rows;
  }, [rows, q]);
  const notIn = rows.filter((r) => !r.checkedInAt).length;
  const bigRow = big && rows.find((r) => r.code === big.code);

  return (
    <main className="mx-auto max-w-5xl px-5 py-6">
      <header className="mb-5 flex flex-wrap items-center gap-4">
        <Link href="/" className="flex items-center gap-2">
          <Mark size={36} color="var(--cobalt)" />
          <span className="font-display text-3xl font-extrabold tracking-tight">foyer</span>
        </Link>
        <div className="flex-1">
          <h1 className="font-display text-2xl font-extrabold">Test badges</h1>
          <p className="text-slate">
            Show a QR big and hold the Mosaico camera 20–30 cm away, or download it to your phone. {notIn} of {rows.length} not checked in yet.
          </p>
        </div>
        <button
          onClick={() => setBig({ code: "FAKE", name: "Unknown QR (test)" })}
          className="rounded-xl border-2 px-4 py-2 font-bold"
          style={{ borderColor: "var(--warn)", color: "var(--warn)" }}
        >
          Fake QR (amber test)
        </button>
      </header>

      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search name or code…"
        aria-label="Search attendees"
        className="mb-4 w-full rounded-xl border border-line bg-card px-4 py-3 text-lg outline-none focus:border-cobalt"
      />
      {err && <p className="mb-3 text-warn">{err}</p>}

      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((r) => (
          <li key={r.code} className="flex items-center gap-3 rounded-2xl border border-line bg-card p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/badge/${r.code}`} alt={`QR for ${r.code}`} width={72} height={72} className="rounded" />
            <div className="min-w-0 flex-1">
              <div className="truncate font-bold">{r.name}</div>
              <div className="font-mono text-sm text-slate">{r.code}</div>
              <div className="text-sm font-bold" style={{ color: r.checkedInAt ? "var(--ok)" : "var(--slate)" }}>
                {r.checkedInAt ? `checked in ${time(r.checkedInAt)}${r.point ? ` · ${r.point}` : ""}` : "not checked in"}
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <button onClick={() => setBig({ code: r.code, name: r.name })} className="rounded-lg bg-cobalt px-3 py-1 text-sm font-bold text-[var(--on-cobalt)]">
                Show
              </button>
              <a href={`/api/badge/${r.code}?label=1&download=1`} className="rounded-lg border border-line px-3 py-1 text-center text-sm font-bold text-cobalt">
                Download
              </a>
            </div>
          </li>
        ))}
      </ul>

      {big && (
        <div
          role="dialog"
          aria-label={`Badge ${big.code}`}
          onClick={() => setBig(null)}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-white p-6 text-[#141821]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/badge/${big.code}`} alt={`QR for ${big.code}`} className="aspect-square w-[min(80vw,70vh)]" />
          <div className="font-display text-4xl font-extrabold" style={{ color: big.code === "FAKE" ? "#B7791F" : "#2443D6" }}>
            {big.name}
          </div>
          <div className="font-mono text-xl text-[#5A6372]">
            {big.code === "FAKE" ? "matches nobody" : big.code}
            {bigRow?.checkedInAt ? ` · checked in ${time(bigRow.checkedInAt)}` : ""}
          </div>
          <div className="flex gap-3">
            <a
              href={`/api/badge/${big.code}?label=1&download=1`}
              onClick={(e) => e.stopPropagation()}
              className="rounded-xl bg-[#2443D6] px-5 py-3 font-bold text-white"
            >
              Download
            </a>
            <button className="rounded-xl border-2 border-[#2443D6] px-5 py-3 font-bold text-[#2443D6]">Close</button>
          </div>
        </div>
      )}
    </main>
  );
}
