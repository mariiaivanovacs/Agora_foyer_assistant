"use client";

import { useState } from "react";
import type { Scan, Zone } from "@/lib/dashboard-types";
import { IconDone, IconFail, IconPoint, IconQr, Person } from "./icons";
import { Pane, SampleTag, clock, tint } from "./parts";
import { LiveEdge, RollNumber, useBump } from "./live";

const MAX_ICONS = 20;

/** Up to 20 person icons, then "+N", so a crowd reads at a glance. */
function Crowd({ n, color, hollow = false }: { n: number; color: string; hollow?: boolean }) {
  const shown = Math.min(n, MAX_ICONS);
  return (
    <div className="flex flex-wrap items-center gap-[3px]" aria-hidden>
      {Array.from({ length: shown }, (_, i) =>
        hollow ? (
          <svg key={i} width="14" height="14" viewBox="0 0 12 14"><circle cx="6" cy="3.2" r="2.2" fill="none" stroke={color} strokeWidth="1.2" /><path d="M1.6 13V10.7A3.4 3.4 0 0 1 5 7.3h2a3.4 3.4 0 0 1 3.4 3.4V13z" fill="none" stroke={color} strokeWidth="1.2" /></svg>
        ) : (
          <Person key={i} style={{ color }} />
        ),
      )}
      {n > MAX_ICONS && <span className="ml-1 font-mono text-xs font-bold" style={{ color }}>+{n - MAX_ICONS}</span>}
    </div>
  );
}

function ZoneBox({ z, className, live }: { z: Zone; className: string; live: boolean }) {
  const bump = useBump(z.count) && live;
  return (
    <div className={`relative flex min-w-0 flex-col justify-between gap-2 p-3 ${className}`}
      style={{ background: tint("--cobalt", z.count ? 10 : 3) }}
      aria-label={`${z.name}: ${z.count} people${z.openHelp ? `, ${z.openHelp} asking for help` : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <span className="font-mono text-[11px] uppercase tracking-wide text-slate">{z.name}</span>
        {z.openHelp > 0 && (
          <span className="grid h-6 min-w-6 place-items-center rounded-full bg-signal px-1.5 text-xs font-bold text-[#141821]" title="Asking for help">
            {z.openHelp}
          </span>
        )}
      </div>
      <Crowd n={z.count} color="var(--cobalt)" />
      <RollNumber value={z.count} bump={bump} className="font-display text-[32px] font-extrabold leading-none tabular-nums" />
    </div>
  );
}

export function Venue({ zones, notYet, sample, live = false }: { zones: Zone[]; notYet: number; sample: boolean; live?: boolean }) {
  const [lobby, hallA, hallB] = [zones[0], zones[1], zones[2]];
  const total = zones.reduce((n, z) => n + z.count, 0);
  const bump = useBump(total) && live;
  return (
    <Pane className={`${live ? "fy-live" : ""} ${bump ? "fy-bump" : ""}`} title="Venue" icon={<IconPoint size={20} />} right={<>
      {sample && <SampleTag />}
      <span className="flex items-center gap-1.5 text-[13px] text-slate"><span className="h-2.5 w-2.5 rounded-full bg-signal" />asking for help</span>
    </>}>
      {live && <LiveEdge slow />}
      <div className="flex flex-col gap-3 p-4">
        {zones.length === 0 ? (
          <p className="text-sm text-slate">No zones set up for this venue yet.</p>
        ) : (
          zones.length === 3 ? (
            <div className="grid grid-cols-1 overflow-hidden rounded-lg border-2 border-[color-mix(in_srgb,var(--ink)_22%,transparent)] sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
              {lobby && <ZoneBox live={live} z={lobby} className="sm:row-span-2 sm:border-r-2 border-[color-mix(in_srgb,var(--ink)_22%,transparent)]" />}
              {hallA && <ZoneBox live={live} z={hallA} className="border-t-2 border-[color-mix(in_srgb,var(--ink)_22%,transparent)] sm:border-t-0" />}
              {hallB && <ZoneBox live={live} z={hallB} className="border-t-2 border-[color-mix(in_srgb,var(--ink)_22%,transparent)]" />}
            </div>
          ) : (
            <div className="grid gap-[2px] overflow-hidden rounded-lg border-2 border-[color-mix(in_srgb,var(--ink)_22%,transparent)] bg-[color-mix(in_srgb,var(--ink)_22%,transparent)] sm:grid-cols-2">
              {zones.map((z) => <ZoneBox live={live} key={z.id} z={z} className="min-h-[120px] bg-card" />)}
            </div>
          )
        )}
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-line px-3 py-2.5">
          <Crowd n={notYet} color="var(--slate)" hollow />
          <span className="font-bold">{notYet === 0 ? "Everyone is here" : `${notYet} not here yet`}</span>
          <span className="ml-auto font-mono text-[11px] uppercase text-slate">outside</span>
        </div>
      </div>
    </Pane>
  );
}

export function LastScans({ scans, sample, fill = false }: { scans: Scan[]; sample: boolean; fill?: boolean }) {
  const list = scans.slice(0, 6);
  const okN = list.filter((s) => s.ok).length;
  const [big, setBig] = useState<Scan | null>(null);
  return (
    <Pane title="Last scans" fill={fill} icon={<IconQr size={18} />} right={<>
      {sample && <SampleTag />}
      {list.length > 0 && <span className="text-[13px] text-slate">{okN} ok · {list.length - okN} failed</span>}
    </>}>
      {list.length === 0 ? (
        <p className="p-4 text-sm text-slate">No QR scans yet. They show up here the moment someone scans at a reception point.</p>
      ) : (
        <ul className="grid grid-cols-3 gap-3 p-4 sm:grid-cols-5 xl:grid-cols-6">
          {list.map((s) => {
            const color = s.ok ? "var(--ok)" : "var(--fail)";
            const label = s.ok ? s.name ?? "Checked in" : s.reason ?? "Failed";
            const badge = (
              <span className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full text-white" style={{ background: color }}>
                {s.ok ? <IconDone size={14} /> : <IconFail size={14} />}
              </span>
            );
            return (
              <li key={s.id} className="flex min-w-0 flex-col gap-1.5">
                {s.imageUrl ? (
                  // Camera photo of the scan (server keeps it 10 min, in memory). Click to enlarge.
                  <button onClick={() => setBig(s)} aria-label={`Show scan photo: ${label}, ${clock(s.at)}`}
                    className="relative aspect-square overflow-hidden rounded-lg bg-[#2B2F38]" style={{ border: `2px solid ${color}` }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={s.imageUrl} alt="" className="h-full w-full object-cover" />
                    {badge}
                    <span className="absolute bottom-0 left-0 right-0 bg-black/55 px-1.5 py-0.5 text-left font-mono text-[10px] text-white">{clock(s.at)}</span>
                  </button>
                ) : (
                  <div className="relative grid aspect-square place-items-center rounded-lg" style={{ border: `2px solid ${color}`, background: `color-mix(in srgb, ${color} 10%, var(--card))` }}
                    title="No photo (voice or staff check-in, or older than 10 min)">
                    <span style={{ color }}>{s.ok ? <IconDone size={44} /> : <IconFail size={44} />}</span>
                    <span className="absolute bottom-1 left-1.5 font-mono text-[10px] text-slate">{clock(s.at)}</span>
                  </div>
                )}
                <div className="min-w-0 text-[13px] leading-tight">
                  <b className="block break-words" style={{ color: `color-mix(in srgb, ${color} 80%, var(--ink))` }}>{label}</b>
                  <span className="block truncate text-slate">{s.point}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {big?.imageUrl && (
        <div role="dialog" aria-modal="true" aria-label="Scan photo" onClick={() => setBig(null)} onKeyDown={(e) => e.key === "Escape" && setBig(null)}
          className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4">
          <figure className="flex max-w-[560px] flex-col gap-2 rounded-xl bg-card p-3" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={big.imageUrl} alt={`Scan at ${big.point}, ${clock(big.at)}`} className="max-h-[70vh] w-full rounded-lg object-contain" />
            <figcaption className="flex items-center gap-2 text-sm">
              <b style={{ color: big.ok ? "var(--ok)" : "var(--fail)" }}>{big.ok ? big.name ?? "Checked in" : big.reason ?? "Failed"}</b>
              <span className="font-mono text-slate">{clock(big.at)} · {big.point}</span>
              <button autoFocus onClick={() => setBig(null)} className="ml-auto h-9 rounded-lg border border-line px-3 font-bold">Close</button>
            </figcaption>
          </figure>
        </div>
      )}
    </Pane>
  );
}
