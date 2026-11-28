import crypto from "node:crypto";
import type { NextRequest } from "next/server";

// Organizer session cookie: HMAC of the organizer password. Same check in middleware-free routes.
export const ORG_COOKIE = "foyer_org";

export function orgCookieValue(): string | null {
  const pw = process.env.ORGANIZER_PASSWORD;
  if (!pw) return null;
  return crypto.createHmac("sha256", pw).update("foyer-organizer").digest("base64url");
}

export function isOrganizer(req: NextRequest): boolean {
  const expected = orgCookieValue();
  if (!expected) return true; // no password set (local dev): open
  return req.cookies.get(ORG_COOKIE)?.value === expected;
}

export function deviceAllowed(req: NextRequest): boolean {
  const key = process.env.DEVICE_KEY;
  if (!key) return true;
  return req.headers.get("x-device-key") === key || req.nextUrl.searchParams.get("key") === key;
}
