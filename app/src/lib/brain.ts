import { getEvent, logInteraction } from "./db";
import { activeAnnouncements } from "./organizer";
import {
  TOOL_DEFS,
  TOOL_TOPIC,
  runTool,
  getDirections,
  getSchedule,
  searchEventInfo,
  verifyAttendee,
  checkIn,
  createHelpRequest,
  faqByKeyword,
} from "./tools";

export type ChatMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[];
  tool_call_id?: string;
};

export type BrainReply = { text: string; topic: string; needsHuman: boolean; mode: "llm" | "rules" };

export function systemPrompt(brief = false): string {
  const e = getEvent();
  const now = new Date().toLocaleString("en-GB", { timeZone: "Asia/Kuala_Lumpur", weekday: "long", hour: "2-digit", minute: "2-digit" });
  return `You are Foyer, the front desk for "${e.name}". It is ${now} in Kuala Lumpur.
Voice: short and friendly. Answer first, in 1 to 3 sentences. Give directions as numbered steps.
Your words are spoken aloud, so no markdown, no lists with symbols, no emojis.
Facts: say times, rooms, directions and registration status ONLY from tool results. Never guess them.
When a tool result says verified, you may say "verified" or "confirmed".
If a tool finds nothing, say you don't have that information and offer to get a staff member (create_help_request).
If someone can't find their registration, has no QR code, or has an access problem: if they gave a full name or code, check it with verify_attendee. If they gave nothing, or it is not found, call create_help_request right away (do not ask permission first), then tell them staff are coming and to wait at this desk.
Never decide who may enter. Staff decide access.
Never read out lists of attendees or other people's details.
Reply in the language the attendee uses.${(() => { const a = activeAnnouncements(null); return a.length ? `\nLive announcements from organizers (mention when relevant): ${a.map((x) => x.text).join(" | ")}` : ""; })()}`;
}

const LLM_URL = (process.env.LLM_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "") + "/chat/completions";
const LLM_MODEL = process.env.LLM_MODEL || "gpt-4o-mini";

export function llmConfigured(): boolean {
  return !!process.env.LLM_API_KEY;
}

async function callLlm(messages: ChatMessage[]) {
  const res = await fetch(LLM_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.LLM_API_KEY}` },
    body: JSON.stringify({ model: LLM_MODEL, messages, tools: TOOL_DEFS, temperature: 0.3, max_tokens: 300 }),
  });
  if (!res.ok) throw new Error(`LLM ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  return data.choices[0].message as ChatMessage;
}

async function llmAnswer(history: ChatMessage[], pointId: string | null, brief = false): Promise<BrainReply> {
  const msgs: ChatMessage[] = [{ role: "system", content: systemPrompt(brief) }, ...history.filter((m) => m.role !== "system")];
  if (brief) msgs.push({ role: "system", content: "Answer in at most 2 short sentences, under 35 words total. Answer exactly what was asked. For directions, give the room and one key step (no full step lists); add a session time only if they asked about a session. For general questions (like the current time), just answer plainly." });
  let topic = "faq";
  let needsHuman = false;
  for (let round = 0; round < 4; round++) {
    const msg = await callLlm(msgs);
    if (!msg.tool_calls?.length) {
      return { text: (msg.content || "").trim(), topic, needsHuman, mode: "llm" };
    }
    msgs.push({ role: "assistant", content: msg.content ?? null, tool_calls: msg.tool_calls });
    for (const call of msg.tool_calls) {
      let args: Record<string, unknown> = {};
      try {
        args = JSON.parse(call.function.arguments || "{}");
      } catch {}
      const result = runTool(call.function.name, args, pointId);
      topic = TOOL_TOPIC[call.function.name] || topic;
      if (call.function.name === "create_help_request") needsHuman = true;
      msgs.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
    }
  }
  return { text: "Let me get a staff member to help you.", topic: "help", needsHuman: true, mode: "llm" };
}

// ---------- Rule-based fallback: works with no LLM key, uses the same tools. ----------

function steps(list: string[]): string {
  return "\n" + list.map((s) => s.replace(/^\d+\.\s*/, "")).map((s, i) => `${i + 1}. ${s}`).join("\n");
}

function rulesAnswer(text: string, pointId: string | null): BrainReply {
  const t = text.toLowerCase();
  const code = text.match(/\bFY[-\s]?\d{4}\b/i)?.[0];

  if (/(check ?(me )?in|sign (me )?in|i'?m here|arrived|register me)/.test(t) && code) {
    const r = checkIn(code, pointId) as Record<string, unknown>;
    if (!r.ok) {
      createHelpRequest("registration", `Voice check-in failed for code ${code}`, pointId);
      return { text: `I couldn't find code ${code.toUpperCase()}. I've asked a staff member to help. Please wait here.`, topic: "registration", needsHuman: true, mode: "rules" };
    }
    if (r.already) return { text: `You're already checked in, ${r.first_name}, since ${r.checked_in_at}. Enjoy the event!`, topic: "registration", needsHuman: false, mode: "rules" };
    return { text: `Verified. You're checked in, ${r.first_name}. Welcome!`, topic: "registration", needsHuman: false, mode: "rules" };
  }

  if (/(can'?t find|cannot find|no qr|lost (my )?(qr|badge|ticket)|not registered|missing|don'?t have (a|my) (qr|ticket|badge))/.test(t)) {
    if (code) {
      const v = verifyAttendee(code) as Record<string, unknown>;
      if (v.registered) return { text: `Good news, ${v.first_name}: you're registered (verified). Say "check me in" with your code and I'll do it.`, topic: "registration", needsHuman: false, mode: "rules" };
    }
    createHelpRequest("registration", text, pointId);
    return { text: "I can't confirm your registration from here, so I've asked a staff member to check. Please wait at this desk; it usually takes a few minutes.", topic: "registration", needsHuman: true, mode: "rules" };
  }

  if (/(am i registered|registered\?|my registration|check my (name|registration))/.test(t)) {
    const name = text.match(/(?:name is|i am|i'm)\s+([a-z][a-z' -]+)/i)?.[1]?.trim();
    const v = verifyAttendee(code || name || "") as Record<string, unknown>;
    if (v.registered) return { text: `Yes, ${v.first_name}, you're registered (verified)${v.checked_in ? ` and checked in since ${v.checked_in_at}` : ". Show your QR to the camera to check in"}.`, topic: "registration", needsHuman: false, mode: "rules" };
    return { text: "Tell me your full name or your FY code and I'll check. If you don't have them, I can get a staff member.", topic: "registration", needsHuman: false, mode: "rules" };
  }

  if (/(announcement|any news|any updates?|what'?s new|anything changed|changes)/.test(t)) {
    const a = activeAnnouncements(pointId);
    return { text: a.length ? `From the organizers: ${a.map((x) => x.text).join(" Also: ")}` : "There are no announcements right now.", topic: "faq", needsHuman: false, mode: "rules" };
  }

  if (/(help|organi[sz]er|staff|human|lost|emergency|medical|wheelchair)/.test(t) && !/where/.test(t)) {
    createHelpRequest(/lost/.test(t) ? "lost_item" : /wheelchair|accessib/.test(t) ? "accessibility" : "other", text, pointId);
    return { text: "I've asked a staff member to come to you. Please wait at this reception point.", topic: "help", needsHuman: true, mode: "rules" };
  }

  // Directions and schedule can both be asked in one breath: "where is X and when does it start?"
  const parts: string[] = [];
  let topic = "";
  let placeWords: string[] = [];
  if (/(where|how do i get|find|located|direction|way to)/.test(t)) {
    const d = getDirections(text) as Record<string, unknown>;
    if (d.found) {
      parts.push(`${d.session ? `${d.session} is in ${d.place}` : d.place}:${steps(d.steps as string[])}`);
      topic = "directions";
      placeWords = String(d.place).toLowerCase().replace(/[()]/g, " ").split(/\s+/);
    }
  }
  if (/(when|what time|start|schedule|agenda|next|now|deadline|ends?|happening)/.test(t)) {
    const s = getSchedule(text) as Record<string, unknown>;
    if (s.found) {
      const ss = s.sessions as { title: string; place: string; starts: string; ends: string; status: string }[];
      const withPlace = !topic;
      parts.push(
        ss
          .slice(0, 2)
          .map((x) => `${x.title} is at ${x.starts}${withPlace && x.place ? ` in ${x.place}` : ""}${x.status === "happening now" ? " (happening now)" : x.status === "finished" ? " (already finished)" : ""}`)
          .join(". ") + ".",
      );
      topic = topic || "schedule";
    }
  }
  if (parts.length) {
    // Answer first: the time, then the route. Then any extra FAQ the person also asked.
    let text2 = parts.length === 2 ? `${parts[1]}\n${parts[0]}` : parts[0];
    const extra = faqByKeyword(text, placeWords).slice(0, 1);
    if (extra.length) text2 += `\n\n${extra[0].answer}`;
    return { text: text2, topic, needsHuman: false, mode: "rules" };
  }

  const info = searchEventInfo(text) as Record<string, unknown>;
  if (info.found) {
    const e = (info.entries as { answer: string }[])[0];
    return { text: e.answer, topic: "faq", needsHuman: false, mode: "rules" };
  }
  const d = getDirections(text) as Record<string, unknown>;
  if (d.found) return { text: `${d.session ? `${d.session} is in ${d.place}` : d.place}:${steps(d.steps as string[])}`, topic: "directions", needsHuman: false, mode: "rules" };

  return { text: "I don't have that information. Would you like me to get a staff member?", topic: "faq", needsHuman: false, mode: "rules" };
}

export async function answer(history: ChatMessage[], pointId: string | null, opts: { brief?: boolean } = {}): Promise<BrainReply> {
  const users = history.filter((m) => m.role === "user").map((m) => m.content || "");
  let lastUser = users[users.length - 1] || "";
  // Short follow-ups ("get there?", "and when?") lean on the previous question in rules mode.
  if (!llmConfigured() && users.length > 1 && lastUser.split(/\s+/).length <= 4) lastUser = `${users[users.length - 2]} ${lastUser}`;
  let reply: BrainReply;
  if (llmConfigured()) {
    try {
      reply = await llmAnswer(history, pointId, !!opts.brief);
    } catch (e) {
      console.error("[brain] LLM failed, using rules:", (e as Error).message);
      reply = rulesAnswer(lastUser, pointId);
    }
  } else {
    reply = rulesAnswer(lastUser, pointId);
  }
  if (reply.topic !== "help") {
    logInteraction(pointId, reply.topic, lastUser, reply.needsHuman ? "needs_human" : /don't have that/.test(reply.text) ? "not_found" : "answered");
  }
  return reply;
}
