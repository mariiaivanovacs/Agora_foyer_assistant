import { NextRequest, NextResponse } from "next/server";
import { ORG_COOKIE, orgCookieValue } from "@/lib/auth";

export const runtime = "nodejs";

// POST { password } -> sets the organizer cookie. DELETE -> logs out.
export async function POST(req: NextRequest) {
  const { password } = await req.json().catch(() => ({}));
  const expected = orgCookieValue();
  if (!expected) return NextResponse.json({ ok: true, note: "no password set" });
  if (password !== process.env.ORGANIZER_PASSWORD) return NextResponse.json({ ok: false }, { status: 401 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ORG_COOKIE, expected, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(ORG_COOKIE);
  return res;
}
