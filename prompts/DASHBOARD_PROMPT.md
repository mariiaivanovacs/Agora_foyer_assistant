# Prompt: build the Foyer organizer dashboard

Paste everything below the line into a new Claude Code session opened in `~/Desktop/other_work/hackathons/foyer`.

---

You are building the **organizer web dashboard** for **Foyer**, an AI event reception product for the Physical AI Hackathon Malaysia (Agora). Time budget: about 2 hours. Another session is building the backend in the same app at the same time, so stay strictly inside your file boundary (see "Rules").

## Read first (do not skip)
1. `ARCHITECTURE.md`: sections 0.1 (roles), 0.2 group E (dashboard requirements FR-E1–E9) and group D (help requests), 3 (data model) and 7 (brand and UI).
2. Brand book: `../foyer_brand/brandbook.html`. Section "Colour", section "Type", and section **"In use"** (section 07), which has the dashboard mockup: number tiles and open cases with a yellow left border. This mockup is the visual reference. Match it.
3. Logo: `../foyer_brand/logo/foyer_mark.svg` and `foyer_mark_on_dark.svg`. Write the word "foyer" as text in Bricolage Grotesque, don't use the lockup SVGs.

## What to build
A page at `/dashboard` (Next.js App Router, TypeScript, Tailwind) that an organizer keeps open on a laptop during the event:

1. **Header bar** (Cobalt): mark + "foyer", event name, live dot "Updated 2 s ago".
2. **Number tiles:** Registered · Checked in · % arrived · Open help requests · Questions answered without staff (%).
3. **Arrivals over time:** check-ins per 10 minutes, line or area chart (Recharts).
4. **Check-ins by reception point:** small bar list (e.g. "Main entrance 31 · Hall B 12").
5. **Top questions:** grouped by topic (schedule, directions, registration, FAQ, help) with counts.
6. **Open cases:** help requests with category, description, reception point and age ("4 min ago") in JetBrains Mono, **yellow left border** (Signal `#FFC23D`), and a "Mark done" button.
7. **Live feed:** last 20 interactions (time, point, kind, short text, outcome badge: checked in = green, needs a human = amber).
8. Polls `GET /api/dashboard` every 2 s. No full page reload.
9. Organizer login: a simple password page (password from `.env` `ORGANIZER_PASSWORD`) that sets a cookie. Staff can see the same page.
10. Works at laptop width first, still readable on a phone. Light and dark mode via tokens.

### Data contract (agree with the backend session; mock it until it exists)
```ts
// GET /api/dashboard
type Dashboard = {
  event: { name: string; startsAt: string; endsAt: string };
  totals: { registered: number; checkedIn: number; openHelp: number; answeredWithoutStaffPct: number };
  arrivals: { bucketStart: string; count: number }[];          // 10-min buckets
  byPoint: { pointId: number; name: string; count: number }[];
  topTopics: { topic: "schedule"|"directions"|"registration"|"faq"|"help"; count: number }[];
  openCases: { id: number; category: string; description: string; point: string; createdAt: string }[];
  feed: { id: number; at: string; point: string; kind: "question"|"checkin"|"direction"|"help"; text: string; outcome: "ok"|"checked_in"|"needs_human"|"not_found" }[];
};
// POST /api/help/:id/done  -> { ok: true }
```
Put the mock in `src/lib/dashboard-mock.ts` with realistic data (about 50 attendees, 2 points, a morning arrival curve, 3 open cases). Use it when `/api/dashboard` returns 404, so the page always renders.

## Design tokens (from the brand book, put them in CSS variables)
- Light: Cobalt `#2443D6`, Signal `#FFC23D` (dot and "needs a human" only, never text on light), Ink `#141821`, Paper `#F5F6F2` (bg), Card `#FFFFFF`, Slate `#5A6372`, Line `#DCE0E6`.
- Dark: bg `#10131A`, card `#181C25`, text `#EEF0F4`, slate `#A3ABB9`, line `#2A303C`, cobalt `#6D86FF`.
- Status: checked in `#1F8A5B` (dark `#4CC38A`), needs a human `#B7791F` (dark `#E0A84A`).
- Fonts via `next/font/google`: Bricolage Grotesque 700/800 (headings, big numbers), Atkinson Hyperlegible 400/700 (UI), JetBrains Mono (times, IDs, codes).
- No AI sparkles, no gradients, yellow is never body text.

## Use these skills, in this order
1. **`/plan-design-review`** on this plan before writing code: check hierarchy, what the organizer looks at first, empty and error states. Apply its fixes to the plan.
2. **`/design-shotgun`**: generate 3 variants of the dashboard layout using the brand tokens and the brand book "In use" mockup. Show them, pick one with Maria, then build it. Keep this step to about 15 minutes.
3. **`/dataviz`** before writing the chart and tiles.
4. Build.
5. **`/design-review`** (or `/design-review --build`) on the running page: spacing, alignment, contrast in light and dark, phone width.
6. **`/qa-only`** in a real browser: load the page, watch it update, mark a case done, check the empty state (0 check-ins) and the "API down" state.

## Rules
- **File boundary:** only create or edit `src/app/dashboard/**`, `src/app/login/**`, `src/components/dashboard/**`, `src/lib/dashboard-mock.ts`, `src/lib/dashboard-types.ts`. Need a change elsewhere (layout, globals.css, package.json, API routes)? Write it down and ask. Don't edit it. The backend session owns those files.
- Install packages only after asking (Recharts may already be installed).
- Don't read `.env` files. Secrets go through `.env` names only.
- Verify through the real interface: open `/dashboard` in the browser, read it as an organizer would, take a screenshot in light and dark. Tests alone don't count.
- Short replies to Maria, plain words.

## Done when
- `/dashboard` renders from mock data with all 7 blocks, matches the brand book look, light + dark.
- Switching to the real `/api/dashboard` needs no code change beyond the mock fallback.
- "Mark done" removes the case (optimistic UI, calls the POST).
- Screenshots of light, dark and phone width sent to Maria.
