# Foyer MVP scorecard (supervisor)

**Demo:** about 15:10 Kuala Lumpur time (2 hours from 13:12, 2026-11-28).
**Code freeze:** 14:40. After that: bug fixes only, then rehearsal 14:40–15:00, buffer 15:00–15:10.
**Supervisor:** session "Relay MVP product brief (fork)". Watches the sessions, doesn't edit their files.

## Who owns what

| Session | Owns | Must not touch |
|---|---|---|
| App testing ("Relay MVP product brief") | backend (`src/lib`, `src/app/api`), kiosk, scanner, voice, tunnel, demo data | `src/app/dashboard/**`, `src/app/login/**`, `src/components/dashboard/**` |
| Dashboard ("Build Foyer organizer dashboard") | `src/app/dashboard/**`, `src/app/login/**`, `src/components/dashboard/**`, `src/lib/dashboard-*.ts` | everything else (ask the backend first) |
| Device ("ESP Mosaico device exploration") | `other_work/esp_mosaico/foyer.lua` on the device | server code |

## Demo steps

Status: ⬜ not started · 🟨 built · ✅ tested through the real interface · ❌ blocked

| # | Step | Status | Evidence / gap | Owner |
|---|---|---|---|---|
| 1 | Welcome → scan QR on the Mosaico (green / amber / no double check-in) | ✅ | Device reads badges at 20–30 cm and the server answers. Bigger text is live. Preview orientation confirmed right by Maria (13:23). Earlier HTTP 500s happened while the announcement table was missing; not seen since. | Device |
| 2 | Ask the assistant: text + voice, two-part question, "I don't have that" | ✅ | Text ✅ in the browser. Voice confirmed by Maria by ear (13:20, LLM brain). The button stays on "Connecting…" until the agent joins, so start talking only after the greeting. Text ✅ in LLM mode. | App testing |
| 3 | Need human help → case on dashboard → staff resolve | ✅ | Help request in LLM mode opens a case (checked 13:25). "Asking for help" pane is live. Mark done works in the UI (per the dashboard session, 13:26). | Dashboard |
| 4 | Organizer live dashboard (tiles, arrivals, points, topics, cases, feed) | ✅ | All blocks render from real data. Venue now shows the 2 real points, and scans show ✓/⚠ with no QR images (supervisor checked in the browser, 13:28). | Dashboard |
| 5 | Organizer chat: announce + update schedule/room | ✅ | In the dashboard UI, a messy message ("lunch is running late... moved to 13:45") gave 12:30 → 13:45, and the kiosk now answers 13:45 (13:24, LLM mode). | Dashboard |
| 6 | Two reception points (entrance + level2) | ✅ | Both kiosks load over the tunnel, chat answers on both, and the feed shows each point (per the backend session, 13:14). Repeat in rehearsal. | App testing |
| 7 | Privacy slide | ⬜ | One slide. Text is in the ARCHITECTURE.md demo map. | Maria / pitch |

## Added by Maria (13:35)
- **Voice on the Mosaico itself** (in scope): device records a clip → POST /api/device/voice → speech-to-text → brain → text-to-speech → device plays the answer and shows the text. Device session = Lua recording/playback; backend session = endpoint. The QR flow must keep working.

## Must-haves outside the steps
- [x] Public URL for the demo: keep the quick tunnel (https://catch-strengths-vat-truly.trycloudflare.com). Maria confirmed at 13:23. Don't restart cloudflared; if it restarts, reopen the kiosk on the new URL.
- [x] Demo data reset right before the demo (reseed keeps the same QR codes). **Command** (laptop, server running):
  ```bash
  curl -s -X POST http://localhost:3100/api/setup/reseed
  ```
  Answer `{"ok":true}`. It clears check-ins since the seed, help cases, announcements, schedule changes, scans and the feed, then reloads the demo event (23/48 checked in). Badge QR codes stay the same. The device shows the idle screen within 2 s. If ORGANIZER_PASSWORD is set, log in on /login first in the same browser, or the call returns 401.
- [x] Printed or on-phone badges for 2 attendees, plus 1 fake QR for the amber case: `demo/badge_FY-2111.png` (Rachel Yap), `demo/badge_FY-1889.png` (Sarah Goh), `demo/fake_qr_amber.png`. Both are not checked in after a reset.
- [x] Rehearsal (backend, 13:20, through the tunnel, API-level; 26 s scripted):
  1. QR: Rachel → green "Welcome, Rachel!", count +1; same QR again → ignored; fake QR → amber. ✅ (real Mosaico camera checked by Maria earlier)
  2. Assistant: combined workshop question, Wi-Fi, "swimming pool" → "I don't have information…". ✅
  3. Help: say it in one line WITH a name: "I registered but my QR is missing, my name is Jason Tan" → help case opened, "staff notified". ✅ (Without a name, Foyer first asks for the name. That's fine, but it adds one turn.)
  4. Dashboard: totals, byPoint, open case visible. ✅
  5. Organizer chat: announcement shows on kiosk API and device screen line; "Lunch is moved to 13:00" → attendee gets the new time. ✅
  6. Two points: both kiosks + dashboard load (200) on the tunnel. ✅
  7. Privacy: slide only.
  Not rehearsed by a person end to end through the screens yet; Maria should click through once.
  Run the reset command after rehearsing (Rachel is now checked in).

## Demo lines to say (exact wording that is known to work)
- Step 2: "Where is the AI workshop and when does it start?" Then an unknown one: "Is there a swimming pool here?"
- Step 3: "I registered but my QR is missing, my name is Jason Tan." Give a name that's NOT on the list, so it opens the case in one turn.
- Step 5 (dashboard chat): "Announce: judging starts in 10 minutes in Hall A", then "Lunch is moved to 13:45", then ask the kiosk "When is lunch?"
- Voice: wait for Foyer's greeting before speaking.

## Drift rules (supervisor steps in when a session…)
1. builds something not in the 7 steps (setup screen, more languages, lost and found, extra charts, new pages);
2. polishes a step before steps 1–5 each work once end to end;
3. spends more than 30 minutes on one problem without a fallback;
4. edits files another session owns;
5. calls something done without trying it through the real page or device;
6. changes the API contract without telling the other session;
7. keeps working past the 14:40 freeze on anything but a bug.

## Check log
- 13:12: Dashboard on track (building announcements + chat, step 5). App testing on plan, but voice is a time sink: 30-minute box set. Device loop works. Found that reseeds used to change QR codes; already fixed (stable codes, checked).
- 13:13: health / dashboard / kiosk all 200. Both sessions briefed. App testing is now adding an OpenAI key and fixing the scan camera turned 90°. Watch: with the key the brain switches from rules to LLM, so the demo questions from steps 2 and 5 must be re-tested after it's added.
- 13:15: Backend report: voice working (quality rough), the frame 500s are gone (about 1,500 clean lines since), two points ✅, tunnel recommended for the demo. Next: Maria hears voice and confirms; OpenAI key → re-test the demo questions.
- 13:25: OpenAI key is live (brain = llm). Re-tested the demo questions in LLM mode: two-part ✅, unknown → "I don't have" ✅, help request → case ✅, Wi-Fi ✅. Answers are a bit long for voice. Dashboard drift: fake "Venue" occupancy panel + QR images shown; correction sent.
- 13:26: Dashboard session confirms steps 3–5 in the browser, including Mark done. Its reply came before my drift note (fake hall zones, QR images); that note is queued, so waiting for the fix.
- 13:28: Dashboard drift fixed and checked by the supervisor. Dashboard told: features frozen, bug fixes only. Remaining: voice by ear, tunnel decision (Maria, 14:00), badges, rehearsal at 14:40.
- 13:17 (loop): health/dashboard 200, brain=llm. Dashboard: overflow check OK at 1280/1024, frozen. Device: preview rotated 90°, waiting for Maria to look. App testing: busy editing (voice tuning). No drift.
- 13:20: Voice confirmed by Maria. Step 2 ✅. Dashboard allowed a one-line fix for the cut-off "QR not recog…" label. Open: tunnel decision, Mosaico preview orientation, badges.
- 13:22: Dashboard fixed the scan label wrap (one class in venue.tsx) and is frozen.
- 13:23: Maria confirmed the tunnel stays and the Mosaico preview is right. Steps 1–6 ✅. Left: demo reset command, badges, privacy slide, rehearsal at 14:40.
- 13:30: Reset command + badges (demo/) done and checked. The backend rehearsal was API-level only: the real-interface rehearsal (Mosaico + kiosk + dashboard, by Maria) is still needed at 14:40. Device session is enlarging the preview / simplifying the idle screen at Maria's request (in scope). Reset right before the demo: Rachel is already checked in.
- 13:35: Maria put voice on the Mosaico in scope. I retracted my "don't build" note to the device session and briefed both device and backend.
- 13:40: Device voice server side built and tested by the backend (3.9 s clip heard exactly, about 6 s reply, chunked download for the 16 KB cap). Waiting on the device session for mic recording and playback. Kiosk voice and QR unchanged.
