import { NextRequest, NextResponse } from "next/server";
import { activeAnnouncements } from "@/lib/organizer";
import { pointExists } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Public: live announcements for a reception point (or all). Kiosks poll this.
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams.get("point");
  return NextResponse.json(activeAnnouncements(pointExists(p) ? p : null));
}
