import { NextRequest, NextResponse } from "next/server";
import { pointExists } from "@/lib/db";
import { checkInByToken } from "@/lib/tools";
import { screenFor, setScreen } from "@/lib/screen";
import { isOrganizer } from "@/lib/auth";
import { attachPhotoToLatestScan, dataUrlToBuffer } from "@/lib/scan-photos";

export const runtime = "nodejs";

// POST { code, point, method?: "qr" | "staff", photo?: "data:image/jpeg;base64,..." }
// Used by the browser scanner (QR decoded in the browser) and by staff manual check-in.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const code = String(body.code || "").trim();
  const point = String(body.point || "entrance");
  const method = body.method === "staff" ? "staff" : "qr";
  if (!code) return NextResponse.json({ error: "code required" }, { status: 400 });
  if (method === "staff" && !isOrganizer(req)) return NextResponse.json({ error: "staff only" }, { status: 401 });
  const outcome = checkInByToken(code, pointExists(point) ? point : null, method);
  const photo = dataUrlToBuffer(body.photo);
  if (photo) await attachPhotoToLatestScan(pointExists(point) ? point : null, photo); // dashboard proof (memory only, 10 min)
  const screen = screenFor(outcome, point);
  if (pointExists(point)) setScreen(point, screen);
  return NextResponse.json({ outcome: outcome.status, screen });
}
