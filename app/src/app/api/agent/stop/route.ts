import { NextRequest, NextResponse } from "next/server";
import { sessions } from "@/lib/agent-sessions";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const { agentId } = await req.json().catch(() => ({}));
  const s = agentId ? sessions.get(agentId) : undefined;
  if (s) {
    try {
      await s.stop();
    } catch (e) {
      console.error("[agent/stop]", (e as Error).message);
    }
    sessions.delete(agentId);
  }
  return NextResponse.json({ ok: true });
}
