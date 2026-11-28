import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import sharp from "sharp";
import { db } from "@/lib/db";
import { isOrganizer } from "@/lib/auth";

export const runtime = "nodejs";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

// GET /api/badge/FY-1001            -> PNG QR (holds the random ticket token, never the name)
// GET /api/badge/FY-1001?label=1    -> printable badge PNG with name + code under the QR
// add &download=1 to get it as a file download
// GET /api/badge/FAKE               -> a QR that matches nobody (for the amber "not recognised" case)
export async function GET(req: NextRequest, ctx: { params: Promise<{ code: string }> }) {
  if (!isOrganizer(req)) return NextResponse.json({ error: "login required" }, { status: 401 });
  const { code } = await ctx.params;
  const q = req.nextUrl.searchParams;
  let payload: string;
  let name: string;
  if (code === "FAKE") {
    payload = "FAKE-NOT-REGISTERED-0000";
    name = "Unknown QR (test)";
  } else {
    const a = db().prepare("SELECT ticket_token, name FROM attendee WHERE short_code = ?").get(code) as
      | { ticket_token: string; name: string }
      | undefined;
    if (!a) return NextResponse.json({ error: "not found" }, { status: 404 });
    payload = a.ticket_token;
    name = a.name;
  }
  const qr = await QRCode.toBuffer(payload, { width: 600, margin: 3, errorCorrectionLevel: "M" });
  let png: Buffer = qr;
  if (q.get("label")) {
    const color = code === "FAKE" ? "#B7791F" : "#2443D6";
    const svg = Buffer.from(
      `<svg width="700" height="190" xmlns="http://www.w3.org/2000/svg"><rect width="700" height="190" fill="#fff"/>` +
        `<text x="350" y="78" font-family="Helvetica, Arial" font-size="50" font-weight="700" fill="${color}" text-anchor="middle">${esc(name)}</text>` +
        `<text x="350" y="140" font-family="Menlo, monospace" font-size="32" fill="#5A6372" text-anchor="middle">${esc(code === "FAKE" ? "matches nobody" : code)} · foyer</text></svg>`,
    );
    png = await sharp({ create: { width: 700, height: 840, channels: 3, background: "#ffffff" } })
      .composite([{ input: qr, left: 50, top: 20 }, { input: svg, left: 0, top: 640 }])
      .png()
      .toBuffer();
  }
  const headers: Record<string, string> = { "content-type": "image/png", "cache-control": "no-store" };
  if (q.get("download")) headers["content-disposition"] = `attachment; filename="foyer-badge-${code}.png"`;
  return new NextResponse(new Uint8Array(png), { headers });
}
