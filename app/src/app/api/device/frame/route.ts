import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import jsQR from "jsqr";
import { pointExists } from "@/lib/db";
import { checkInByToken } from "@/lib/tools";
import { currentScreen, screenFor, setScreen } from "@/lib/screen";
import { deviceAllowed } from "@/lib/auth";
import { attachPhotoToLatestScan } from "@/lib/scan-photos";

export const runtime = "nodejs";

// Same QR seen again within this window is ignored (the badge stays in front of the camera).
const recent = new Map<string, number>();
const COOLDOWN_MS = 8000;

async function decode(buf: Buffer): Promise<string | null> {
  // Try full size, then downscaled (helps with big frames and noise).
  for (const width of [undefined, 800]) {
    const img = sharp(buf).rotate();
    const { data, info } = await (width ? img.resize({ width }) : img).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const r = jsQR(new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength), info.width, info.height, {
      inversionAttempts: "attemptBoth",
    });
    if (r?.data) return r.data.trim();
  }
  return null;
}

// POST /api/device/frame?point=entrance   body: JPEG bytes (or base64 text)
export async function POST(req: NextRequest) {
  if (!deviceAllowed(req)) return NextResponse.json({ error: "bad device key" }, { status: 401 });
  const point = req.nextUrl.searchParams.get("point") || "entrance";
  if (!pointExists(point)) return NextResponse.json({ error: "unknown point" }, { status: 404 });

  let buf = Buffer.from(await req.arrayBuffer());
  if (buf.length && buf[0] !== 0xff && /^[A-Za-z0-9+/=\s]+$/.test(buf.subarray(0, 64).toString())) {
    buf = Buffer.from(buf.toString(), "base64");
  }
  if (buf.length < 100) return NextResponse.json({ error: "empty frame" }, { status: 400 });

  let code: string | null = null;
  try {
    code = await decode(buf);
  } catch (e) {
    return NextResponse.json({ error: "not an image", detail: (e as Error).message }, { status: 400 });
  }
  console.log(`[frame] ${point} ${buf.length}B qr=${code ? "yes" : "no"}`);
  if (!code) return NextResponse.json({ qr: false, screen: currentScreen(point) });

  const key = `${point}:${code}`;
  const last = recent.get(key);
  if (last && Date.now() - last < COOLDOWN_MS) return NextResponse.json({ qr: true, repeat: true, screen: currentScreen(point) });
  recent.set(key, Date.now());

  const outcome = checkInByToken(code, point, "qr");
  await attachPhotoToLatestScan(point, buf); // proof photo for the dashboard (memory only, 10 min)
  const screen = screenFor(outcome, point);
  setScreen(point, screen);
  return NextResponse.json({ qr: true, outcome: outcome.status, screen });
}
