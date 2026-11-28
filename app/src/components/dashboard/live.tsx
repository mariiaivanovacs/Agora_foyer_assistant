"use client";

import { useEffect, useRef, useState } from "react";

const BUMP_MS = 1250;

/** True for ~1.2 s after `value` goes UP (not on first render, not when it goes down). */
export function useBump(value: number): boolean {
  const prev = useRef<number | null>(null);
  const [bump, setBump] = useState(false);
  useEffect(() => {
    const before = prev.current;
    prev.current = value;
    if (before === null || value <= before) return;
    setBump(false);
    const start = requestAnimationFrame(() => setBump(true)); // restart the animation on back-to-back bumps
    const stop = setTimeout(() => setBump(false), BUMP_MS);
    return () => { cancelAnimationFrame(start); clearTimeout(stop); };
  }, [value]);
  return bump;
}

/** Yellow dashed edge that runs around a card while registration is live, plus the solid flash layer. */
export function LiveEdge({ radius = 12, delay = 0, slow = false }: { radius?: number; delay?: number; slow?: boolean }) {
  return (
    <svg className="fy-edge" aria-hidden>
      <rect className="fy-dash" x="0" y="0" width="100%" height="100%" rx={radius}
        style={{ animationDelay: `${-delay}s`, animationDuration: slow ? "12s" : undefined }} />
      <rect className="fy-solid" x="0" y="0" width="100%" height="100%" rx={radius} />
    </svg>
  );
}

/** A number that slides in from below when it changes upward. */
export function RollNumber({ value, bump, className = "" }: { value: number; bump: boolean; className?: string }) {
  return (
    <span className={`fy-num ${bump ? "fy-in" : ""} ${className}`}>
      <span key={value}>{value}</span>
    </span>
  );
}
