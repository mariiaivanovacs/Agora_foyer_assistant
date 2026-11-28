import { NextRequest, NextResponse } from "next/server";
import { isOrganizer } from "@/lib/auth";
import { getPhoto } from "@/lib/scan-photos";

export const runtime = "nodejs";

// GET /api/scans/:id/photo -> the camera photo of that scan (organizers only, gone after 10 min).
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!isOrganizer(req)) return NextResponse.json({ error: "login required" }, { status: 401 });
  const { id } = await params;
  const jpeg = getPhoto(Number(id));
  if (!jpeg) return NextResponse.json({ error: "no photo (expired after 10 min)" }, { status: 404 });
  return new NextResponse(new Uint8Array(jpeg), {
    headers: { "content-type": "image/jpeg", "cache-control": "private, no-store" },
  });
}
