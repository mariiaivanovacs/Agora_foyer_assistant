"use client";
import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Mark } from "./Mark";

type Screen = { state: string; title: string; subtitle: string; color: string; checkedIn: number; registered: number; announcement?: string | null; reply?: { question: string; text: string } | null };

// Backup for the ESP-Mosaico: any phone/laptop camera becomes the QR reader.
// Also works as a big "device screen" for the demo.
function snapshot(c: HTMLCanvasElement): string | undefined {
  try {
    const w = Math.min(480, c.width), h = Math.round((c.height * w) / c.width);
    const small = document.createElement("canvas");
    small.width = w;
    small.height = h;
    small.getContext("2d")!.drawImage(c, 0, 0, w, h);
    return small.toDataURL("image/jpeg", 0.7);
  } catch {
    return undefined;
  }
}

export default function Scanner({ point }: { point: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [screen, setScreen] = useState<Screen | null>(null);
  const [camError, setCamError] = useState<string | null>(null);
  const lastCode = useRef<{ code: string; at: number }>({ code: "", at: 0 });

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: 1280, height: 720 } });
        if (!video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        const loop = async () => {
          if (stopped) return;
          const v = video.current, c = canvas.current;
          if (v && c && v.videoWidth) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            const ctx = c.getContext("2d", { willReadFrequently: true })!;
            ctx.drawImage(v, 0, 0);
            const img = ctx.getImageData(0, 0, c.width, c.height);
            const qr = jsQR(img.data, img.width, img.height);
            const now = Date.now();
            if (qr?.data && !(qr.data === lastCode.current.code && now - lastCode.current.at < 8000)) {
              lastCode.current = { code: qr.data, at: now };
              const r = await fetch("/api/checkin", {
                method: "POST",
                headers: { "content-type": "application/json" },
                // Camera photo as proof for the organizer dashboard (server keeps it 10 min, in memory).
                body: JSON.stringify({ code: qr.data, point, photo: snapshot(c) }),
              });
              const data = await r.json();
              if (data.screen) setScreen(data.screen);
            }
          }
          raf = window.setTimeout(loop, 250) as unknown as number;
        };
        loop();
      } catch (e) {
        setCamError((e as Error).message);
      }
    })();
    return () => {
      stopped = true;
      clearTimeout(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [point]);

  // Idle state + live counts from the server.
  useEffect(() => {
    const tick = async () => {
      const r = await fetch(`/api/device/screen?point=${point}`, { cache: "no-store" }).catch(() => null);
      if (r?.ok) setScreen(await r.json());
    };
    tick();
    const t = setInterval(tick, 2000);
    return () => clearInterval(t);
  }, [point]);

  const color = screen?.state === "not_found" ? "var(--warn)" : screen?.state === "idle" || !screen ? "var(--cobalt)" : "var(--ok)";

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-paper p-6">
      <div className="flex w-full max-w-[480px] flex-col items-center gap-4 rounded-3xl border-4 bg-card p-8 text-center" style={{ borderColor: color }}>
        <Mark size={56} color="var(--ink)" />
        {screen?.state === "idle" && screen.reply ? (
          // Last voice answer (directions, times), shown for 15 s, then back to "Show your QR code".
          <div className="flex w-full flex-col gap-2 text-left">
            {screen.reply.question && <div className="text-lg text-slate">&ldquo;{screen.reply.question}&rdquo;</div>}
            <div className="whitespace-pre-line text-2xl font-bold leading-snug">{screen.reply.text}</div>
          </div>
        ) : (
          <>
            <div className="font-display text-4xl font-extrabold" style={{ color }}>
              {screen?.title ?? "Show your QR code"}
            </div>
            <div className="text-xl text-slate">{screen?.subtitle}</div>
          </>
        )}
        {screen?.announcement && (
          <div className="flex items-start gap-2 rounded-xl border border-line px-4 py-2 text-left text-lg">
            <span className="mt-2 inline-block h-3 w-3 shrink-0 rounded-full" style={{ background: "var(--signal)" }} aria-hidden="true" />
            {screen.announcement}
          </div>
        )}
        {screen && (
          <div className="font-mono text-lg">
            {screen.checkedIn}/{screen.registered} checked in
          </div>
        )}
      </div>
      <video ref={video} muted playsInline className="w-full max-w-[480px] rounded-2xl border border-line" />
      <canvas ref={canvas} className="hidden" />
      {camError && <p className="text-warn">Camera not available: {camError}</p>}
    </main>
  );
}
