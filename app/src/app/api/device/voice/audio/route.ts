import { NextRequest, NextResponse } from "next/server";
import { ptt, CHUNK_BYTES } from "@/lib/ptt";

export const runtime = "nodejs";

// GET ?sid=X&i=k -> base64 of PCM16 bytes [k*CHUNK, (k+1)*CHUNK). Add &format=raw for binary.
export async function GET(req: NextRequest) {
  const sid = req.nextUrl.searchParams.get("sid") || "";
  const i = Number(req.nextUrl.searchParams.get("i") || "0");
  const s = ptt.get(sid);
  if (!s?.reply) return NextResponse.json({ error: "no audio" }, { status: 404 });
  const chunk = s.reply.subarray(i * CHUNK_BYTES, (i + 1) * CHUNK_BYTES);
  if (req.nextUrl.searchParams.get("format") === "raw") {
    return new NextResponse(new Uint8Array(chunk), { headers: { "content-type": "application/octet-stream" } });
  }
  return new NextResponse(chunk.toString("base64"), { headers: { "content-type": "text/plain" } });
}
