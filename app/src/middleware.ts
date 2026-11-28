import { NextRequest, NextResponse } from "next/server";

// Public demo shows only the organizer analytics. Kiosk, scanner and badge pages stay
// reachable on the laptop itself (localhost / LAN), not through the public tunnel.
// Device and data APIs (/api/*) are not affected.
const HIDDEN = [/^\/kiosk(\/|$)/, /^\/scan(\/|$)/, /^\/badges(\/|$)/];

function isLocal(host: string): boolean {
  const h = host.split(":")[0];
  return h === "localhost" || h === "127.0.0.1" || /^10\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h);
}

export function middleware(req: NextRequest) {
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || "";
  if (isLocal(host)) return NextResponse.next();
  const p = req.nextUrl.pathname;
  if (p === "/") return NextResponse.redirect(new URL("/dashboard", req.url));
  if (HIDDEN.some((r) => r.test(p))) return new NextResponse("Not found", { status: 404 });
  return NextResponse.next();
}

export const config = { matcher: ["/", "/kiosk/:path*", "/scan/:path*", "/badges/:path*"] };
