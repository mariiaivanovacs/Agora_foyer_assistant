# Foyer: tech stack and architecture

**Event:** Physical AI Hackathon Malaysia, "Conversational AI meets Physical AI" (Agora).
**Product:** Foyer, a portable AI reception point for events. Tagline: "Set up a front desk anywhere." (Renamed from Relay on 2026-11-28. Brand rules in section 7.)
**Written:** 2026-11-28. Plan only. Nothing is built yet.

---

## 0. In one paragraph

A small ESP-Mosaico device stands at the event entrance. Its camera reads the attendee's QR code, the server checks the person in, and the screen says "Welcome, Aisha. You're checked in." Next to it, a voice agent (Agora Conversational AI) answers questions about the event: "Where is the AI workshop?", "When does judging start?". The agent's "brain" is our own server, so every answer comes from the event data and every action (check in, help request) is done by code, not invented by the model. Organizers watch a live web dashboard: arrivals over time, top questions, open help requests.

---

## 0.1 Roles

### People

| Role | Who | Uses | Can | Can't |
|---|---|---|---|---|
| **Attendee** | Registered participant | Mosaico device (QR), kiosk (voice/text), own phone (kiosk link) | Check in with QR or code, ask questions, get directions, ask for help, see own status | See other attendees, change any data |
| **Walk-in / unknown visitor** | Not on the list, lost QR, typo in name | Same as attendee | Ask questions, ask for help | Be checked in by the AI (only staff can) |
| **Staff / volunteer** | Helper at the desk | Dashboard (staff view) on phone | See and close help requests, check someone in by hand, add a walk-in | Edit event setup, see settings |
| **Organizer (admin)** | Event owner | Setup + full dashboard | Create the event, upload attendees/FAQ/schedule/rooms, register devices and points, print QR badges, see analytics, everything staff can | — |

### System actors

| Actor | What it is | Job |
|---|---|---|
| **Reception device** | ESP-Mosaico + Lua script | Takes pictures, shows the server's reply on screen, beeps/vibrates |
| **Kiosk** | Browser page on tablet/phone/laptop | Voice + text chat with the agent, live captions |
| **Voice agent** | Agora Conversational AI Engine | Speech → text → our brain → speech |
| **Foyer brain** | Our `/api/llm` endpoint + tools | Decides what to say, calls tools, never invents facts |
| **Foyer server** | Next.js API + SQLite | Single source of truth, checks every action |

### Access rules

| Action | Attendee | Visitor | Staff | Organizer | Device | Agent (via tools) |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Ask FAQ / schedule / directions | ✓ | ✓ | ✓ | ✓ | – | ✓ |
| Check in self by QR | ✓ | – | – | – | ✓ (sends frame) | – |
| Check in by spoken code | ✓ | – | – | – | – | ✓ (code must match) |
| Check in someone by hand | – | – | ✓ | ✓ | – | – |
| Create help request | ✓ | ✓ | ✓ | ✓ | – | ✓ |
| Close help request | – | – | ✓ | ✓ | – | – |
| See attendee list | – | – | ✓ (search only) | ✓ | – | – (yes/no + first name only) |
| See analytics | – | – | ✓ | ✓ | – | – |
| Edit event, upload data, add devices | – | – | – | ✓ | – | – |

Auth for the hackathon: organizer password and staff PIN in `.env` (session cookie). Device: `X-Device-Key` per reception point. Agora → `/api/llm`: Bearer key.

---

## 0.2 Functional requirements

`M` = must for demo, `S` = should, `C` = could (stretch).

### A. Event setup (organizer)
| ID | Requirement | P |
|---|---|:-:|
| FR-A1 | Organizer creates one event: name, description, start/end, organizer contact | M |
| FR-A2 | Upload attendees from CSV (name, email, optional ticket code). System gives each a random `ticket_token` | M |
| FR-A3 | Add FAQ, rules and facilities as text entries | M |
| FR-A4 | Add schedule items: title, room, start, end | M |
| FR-A5 | Add rooms/places with written directions ("2nd floor, left after the lift, Room 204") | M |
| FR-A6 | Generate and print QR badges (QR holds only the token) | M |
| FR-A7 | Register reception points (name, location) and get a device key for each | S |
| FR-A8 | Load a demo seed event with one click | S |

### B. Check-in
| ID | Requirement | P |
|---|---|:-:|
| FR-B1 | Device sends a camera frame; server finds a QR in it | M |
| FR-B2 | Valid token, not checked in → record check-in with time and reception point; device shows green "Welcome, <first name>" | M |
| FR-B3 | Same token again → no new record; device shows "Already checked in at 09:42" | M |
| FR-B4 | Unknown token → amber "Not found, ask Foyer or staff"; interaction logged | M |
| FR-B5 | No QR in frame → device keeps idle screen (event name, "Show your QR", live count) | M |
| FR-B6 | Same QR held in front of the camera for several seconds counts once (cooldown per token) | M |
| FR-B7 | Voice check-in: attendee says their code, agent calls `check_in`, same rules as B2–B4 | S |
| FR-B8 | Staff checks someone in by hand from the dashboard (method = staff) | S |

### C. Voice and text assistant
| ID | Requirement | P |
|---|---|:-:|
| FR-C1 | Kiosk page starts an Agora voice session with one tap; stops on tap or after silence timeout | M |
| FR-C2 | Text box fallback on the same page, same brain | M |
| FR-C3 | Answers FAQ, rules and facilities only from stored entries | M |
| FR-C4 | Answers schedule questions ("what's next", "when is judging") from the schedule and current time | M |
| FR-C5 | Gives stored directions to a room/service; if none stored, says so and offers staff | M |
| FR-C6 | "Am I registered?" → checks by name or code, replies yes/no with first name only | M |
| FR-C7 | If it doesn't know → says "I don't have that", offers a help request. Never guesses times, rooms or status | M |
| FR-C8 | Live captions of both sides on the kiosk | S |
| FR-C9 | Replies short enough to speak (1–3 sentences) | M |
| FR-C10 | Replies in the language the attendee uses (English/Malay at least) | C |

### D. Help requests
| ID | Requirement | P |
|---|---|:-:|
| FR-D1 | Agent or kiosk creates a help request: category (registration, access, lost item, other), description, reception point | M |
| FR-D2 | Attendee is told the request was created and where to wait | M |
| FR-D3 | Request appears on the dashboard within 2 s, marked open | M |
| FR-D4 | Staff marks it done; time to resolve is stored | S |

### E. Organizer dashboard (analytics)
| ID | Requirement | P |
|---|---|:-:|
| FR-E1 | Registered, checked in, % arrived (big numbers) | M |
| FR-E2 | Arrivals over time (check-ins per 10 min), line chart | M |
| FR-E3 | Check-ins per reception point | S |
| FR-E4 | Top questions by topic (FAQ, schedule, directions, registration, help) | M |
| FR-E5 | Open help requests list with "Done" button | M |
| FR-E6 | Live feed of last 20 interactions | M |
| FR-E7 | Share of questions answered without staff (resolved vs help created) | S |
| FR-E8 | Average check-in time (QR seen → reply shown) | C |
| FR-E9 | Updates by itself every 2 s, no reload | M |

### F. Reception device (ESP-Mosaico)
| ID | Requirement | P |
|---|---|:-:|
| FR-F1 | Starts the Lua loop on boot and reconnects Wi-Fi by itself | S |
| FR-F2 | Shows idle, success, warning and error screens with big readable text | M |
| FR-F3 | Beep or vibrate on result | S |
| FR-F4 | If the server can't be reached, shows "Offline, please see staff" | M |
| FR-F5 | Shows the agent's last answer from the paired kiosk | C |

### G. Portability
| ID | Requirement | P |
|---|---|:-:|
| FR-G1 | Kiosk works in a normal mobile and desktop browser, no install | M |
| FR-G2 | Each reception point has its own URL `/kiosk/<point>`; all share one event | M |
| FR-G3 | Two points working at the same time, both visible on the dashboard | M |

### H. Privacy and safety
| ID | Requirement | P |
|---|---|:-:|
| FR-H1 | QR has a random token only, no name or email | M |
| FR-H2 | Attendee list never exposed on public pages or through the agent | M |
| FR-H3 | Every action the agent asks for is checked by the server, not trusted | M |
| FR-H4 | No audio recordings stored; only text of interactions | M |
| FR-H5 | Camera frames are never written to disk. The last scan photo is kept in memory only, for 10 minutes, visible only to logged-in organizers as check-in proof, then deleted | M |
| FR-H6 | No face recognition, no biometric data | M |

### I. Organizer chat (announcements and live updates)
Organizers and staff type in plain words on the dashboard; Foyer changes the event data and tells every reception point.

| ID | Requirement | P |
|---|---|:-:|
| FR-I1 | Chat panel on the dashboard, organizer/staff login only | M |
| FR-I2 | "Announce: judging starts in 10 minutes in Hall A" → announcement goes live on every kiosk (banner) and on the Mosaico idle screen | M |
| FR-I3 | Announcement can target one reception point ("only at Level 2") and expires (default 30 min) | S |
| FR-I4 | "Lunch is moved to 13:00" / "Judging is now in Room 204" → schedule item updated; attendees asking after that get the new time/place | M |
| FR-I5 | "Add info: parking is free after 18:00" → new FAQ entry the assistant can use | S |
| FR-I6 | Foyer replies with exactly what it changed (old → new). If it can't match the item, it asks which one instead of guessing | M |
| FR-I7 | Every change is logged in the live feed as an "update" | M |
| FR-I8 | List and end active announcements | S |
| FR-I9 | The voice agent mentions an active announcement when relevant ("Note: judging starts in 10 minutes") | C |

### Non-functional (targets)
- QR shown → green screen in **≤ 2 s** on venue Wi-Fi.
- Voice answer starts in **≤ 2 s** after the attendee stops talking.
- Dashboard lag **≤ 2 s**.
- Works over HTTPS on a public domain (Agora must reach `/api/llm`).
- Survives a server restart (SQLite file on disk).

---

## 1. The hardware we have: ESP-Mosaico

Facts from the device session (exploring the board over USB, 2026-11-28):

| | |
|---|---|
| Board | Espressif **ESP-Mosaico**, chip **ESP32-S31** |
| Firmware on it | **ESP-Claw** (Espressif's on-device AI agent framework) |
| Screen | 480×480 square touchscreen, swipe-down drawer |
| Camera | Works. 1280×720 JPEG frames, fetched over Wi-Fi |
| Audio | Speaker output with amplifier. **Microphone: not confirmed yet, check with `hwmap`** |
| Other | vibration motor, IMU, LED strip skill, free GPIO pins |
| Scripting | **Lua** (`lua --run --path /nand/x.lua`), 24 built-in skills incl. HTTP requests, camera, display |
| Network | Wi-Fi **2.4 GHz only** (iPhone hotspot needs "Maximize Compatibility") |
| Proven so far | Lua script draws text on screen; device serves its camera frame over HTTP |
| Custom firmware | Needs ESP-IDF 6.1+. Arduino and MicroPython don't support this chip yet |

### What this means for the stack

- **Agora's ready-made ESP32 voice client** (`AgoraIO-Conversational-AI/esp32-client`) targets **ESP32-S3** boards with **ESP-IDF 5.2** and ESP-ADF. Our chip is **ESP32-S31** on **ESP-IDF 6.1** with ESP-Claw firmware. Porting it means reflashing the board and rebuilding the audio pipeline. **Too risky to be the core of a hackathon demo.** Keep it as a stretch goal.
- **Lua + HTTP on the device already works.** So the device talks to our server over plain HTTP: it sends camera frames, the server answers with what to show. This is the safe path.
- **The voice agent runs in a browser** (tablet, phone or laptop beside the device), through Agora's Web SDK. This is exactly what Agora's Next.js template does, so it is low risk.

> The device is the **eyes and the face** (camera, screen, sound).
> The browser is the **ears and the mouth** (Agora voice).
> Our server is the **brain** (event data, rules, check-in, the dashboard).

---

## 2. Stack decision (validated)

| Layer | Choice | Why |
|---|---|---|
| Web app + API | **Next.js (TypeScript)** from `agora init foyer --template nextjs` | It's the official hackathon quickstart. One codebase for kiosk page, dashboard, API, Agora token and agent start |
| Agora agent control | **`agora-agents`** (Node/TS SDK) | Starts and stops the Conversational AI agent from our API routes. Same language as the app |
| Voice in the browser | **`agora-rtc-sdk-ng`** (+ `agora-rtm-sdk` for live captions) | Comes with the template |
| Agent brain | **Our own "custom LLM" endpoint**: `POST /api/llm/chat/completions` | Agora calls an OpenAI-compatible URL with SSE streaming. We put our tools (check-in, FAQ, directions, help) behind it, so the agent can't invent facts |
| LLM behind that endpoint | OpenAI-compatible model, set in `.env` (whatever key/credits the hackathon gives) | Swappable |
| Database | **SQLite** + **Drizzle ORM** (`better-sqlite3`) | One file, no extra service, survives restarts. Enough for one event |
| QR decoding | **On the server**: `sharp` (JPEG → pixels) + `jsQR` | Device only takes pictures. No QR code on the chip, no firmware work |
| QR generation | `qrcode` npm | Attendee badges/tickets for the demo |
| Device code | **Lua scripts** on ESP-Claw | Already proven to draw on screen and serve camera frames |
| Live dashboard | Polling every 2 s (or Server-Sent Events) + **Recharts** | Simple and reliable on stage |
| Hosting | **Our VPS** (173.208.162.243) behind **Caddy** with HTTPS, Node process under systemd or Docker | **Agora's cloud must reach our `/api/llm` URL over public HTTPS**, so localhost is not enough. The VPS already runs Caddy + sslip.io subdomains |

**Rejected, and why:**
- **Python/FastAPI backend** (from the brief): a second service and a second language next to the Next.js template. One TS app is faster to build and deploy in a hackathon.
- **Agora voice directly on the ESP32-S31**: no supported path for this chip yet (see above). Stretch only.
- **QR decoding on the device**: needs firmware work; the server can do it in milliseconds.
- **Postgres / Firebase**: more setup, no benefit for a single event.

---

## 3. Architecture

```mermaid
flowchart LR
    subgraph Entrance["Reception point (at the door)"]
        DEV["ESP-Mosaico<br/>camera + screen + speaker<br/>Lua script"]
        KIOSK["Kiosk browser<br/>tablet / phone / laptop<br/>Agora voice + text chat"]
    end

    subgraph VPS["Foyer server (VPS, HTTPS via Caddy)"]
        API["Next.js API routes"]
        LLM["/api/llm/chat/completions<br/>our 'brain' + tools"]
        DB[("SQLite<br/>events, attendees,<br/>check-ins, interactions,<br/>help requests")]
        DASH["Organizer dashboard<br/>+ event setup"]
    end

    subgraph Agora["Agora cloud"]
        RTC["RTC channel"]
        CAI["Conversational AI Engine<br/>ASR → LLM → TTS"]
    end

    MODEL["LLM provider<br/>(OpenAI-compatible)"]

    DEV -- "POST JPEG frame every ~1 s" --> API
    API -- "{text, color, sound} to show" --> DEV
    KIOSK -- "start agent, get token" --> API
    API -- "agora-agents: start agent" --> CAI
    KIOSK <-- "voice audio" --> RTC
    RTC <--> CAI
    CAI -- "OpenAI-format request (SSE)" --> LLM
    LLM -- "tool calls" --> DB
    LLM --> MODEL
    API --> DB
    DASH --> API
```

### The three parts

**1. Device loop (Lua on ESP-Mosaico)**
```
every ~1 s:
  frame = take_picture()
  reply = HTTP POST https://foyer.<domain>/api/device/frame  (header X-Device-Key, body = JPEG)
  show reply.text on screen with reply.color (green = checked in, amber = help, red = not found)
  if reply.sound: play beep / vibrate
  idle screen: event name + "Show your QR code" + live checked-in count
```
The device never decides anything. It shows what the server says.

**2. Server (Next.js)**
- `/api/device/frame`: decode QR → look up attendee token → check in (or "already checked in") → log interaction → return screen text.
- `/api/llm/chat/completions`: receives the conversation from Agora, runs the model with our tools, streams the answer back in OpenAI SSE format.
- `/api/agent/start`, `/api/agent/stop`: start/stop the Agora agent for a kiosk session (wraps `agora-agents`).
- `/api/event/*`: event setup (upload CSV of attendees, FAQ, schedule, venue rooms).
- `/api/dashboard`: numbers for the dashboard.

**3. Web pages**
- `/kiosk/[pointId]`: big "Talk to Foyer" button, live captions, text box fallback, last check-in shown.
- `/dashboard`: organizer view (login with one organizer password from `.env`).
- `/setup`: create the event, upload attendee CSV, FAQ, schedule, rooms; print QR badges.

### Agent tools (behind `/api/llm`)

| Tool | Does | Backend checks |
|---|---|---|
| `search_event_info(query)` | FAQ + rules + facilities | returns only stored text, or "not found" |
| `get_schedule(time_or_topic)` | sessions, times, rooms | from schedule table |
| `get_directions(place)` | stored directions to a room/service | if no route stored → "I don't know, let me get an organizer" |
| `verify_attendee(name_or_code)` | is this person registered | returns yes/no + first name only, never the list |
| `check_in(code)` | voice check-in by registration code | refuses duplicates, logs reception point |
| `create_help_request(category, description)` | opens a case for organizers | always allowed |
| `get_organizer_contact()` | who to ask, where | from event config |

Rule: **the model talks, the code decides.** Registration status, times, rooms and check-ins come only from tool results.

### Data model (SQLite, Drizzle)

```
event            id, name, description, starts_at, ends_at, organizer_contact
attendee         id, event_id, name, email, ticket_token (random, goes into the QR), status
check_in         id, attendee_id (unique), reception_point_id, method (qr|voice|staff), created_at
reception_point  id, event_id, name, location, device_key
knowledge        id, event_id, kind (faq|rule|facility|room), title, body, directions
schedule_item    id, event_id, title, room, starts_at, ends_at
interaction      id, event_id, reception_point_id, kind (question|checkin|direction|help), text, outcome, created_at
help_request     id, event_id, reception_point_id, category, description, status (open|done), created_at, resolved_at
announcement     id, event_id, reception_point_id (null = all points), text, created_at, expires_at, ended_at
```
```mermaid
erDiagram
    EVENT ||--o{ ATTENDEE : has
    EVENT ||--o{ RECEPTION_POINT : has
    EVENT ||--o{ KNOWLEDGE : has
    EVENT ||--o{ SCHEDULE_ITEM : has
    EVENT ||--o{ INTERACTION : logs
    EVENT ||--o{ HELP_REQUEST : gets
    ATTENDEE ||--o| CHECK_IN : "checks in once"
    RECEPTION_POINT ||--o{ CHECK_IN : records
    RECEPTION_POINT ||--o{ INTERACTION : records
    RECEPTION_POINT ||--o{ HELP_REQUEST : opens
    EVENT {
        int id PK
        string name
        string description
        datetime starts_at
        datetime ends_at
        string organizer_contact
    }
    ATTENDEE {
        int id PK
        int event_id FK
        string name
        string email
        string ticket_token UK
        string status
    }
    CHECK_IN {
        int id PK
        int attendee_id FK,UK
        int reception_point_id FK
        string method
        datetime created_at
    }
    RECEPTION_POINT {
        int id PK
        int event_id FK
        string name
        string location
        string device_key
    }
    KNOWLEDGE {
        int id PK
        int event_id FK
        string kind
        string title
        string body
        string directions
    }
    SCHEDULE_ITEM {
        int id PK
        int event_id FK
        string title
        string room
        datetime starts_at
        datetime ends_at
    }
    INTERACTION {
        int id PK
        int event_id FK
        int reception_point_id FK
        string kind
        string text
        string outcome
        datetime created_at
    }
    HELP_REQUEST {
        int id PK
        int event_id FK
        int reception_point_id FK
        string category
        string description
        string status
        datetime created_at
        datetime resolved_at
    }
```

`check_in.attendee_id` is unique, so double check-in is impossible at database level.

### Flow: QR check-in

```mermaid
sequenceDiagram
    actor A as Attendee
    participant D as ESP-Mosaico
    participant S as Foyer server
    participant DB as SQLite
    participant O as Dashboard
    A->>D: holds QR badge to camera
    D->>S: POST /api/device/frame (JPEG, device key)
    S->>S: decode QR → ticket_token
    S->>DB: find attendee by token
    alt not found
        S-->>D: amber "Not found, ask Foyer or staff"
    else already checked in
        S-->>D: "Already checked in at 09:42"
    else first time
        S->>DB: insert check_in (unique)
        S-->>D: green "Welcome, Aisha"
    end
    S->>DB: insert interaction
    O->>S: poll every 2 s
    S-->>O: new counts + feed
```

### Flow: voice question

```mermaid
sequenceDiagram
    actor A as Attendee
    participant K as Kiosk browser
    participant S as Foyer server
    participant AG as Agora ConvoAI
    participant B as /api/llm (brain)
    participant M as LLM model
    participant DB as SQLite
    A->>K: taps "Talk to Foyer"
    K->>S: POST /api/agent/start
    S->>AG: start agent (agora-agents), LLM url = /api/llm
    K<<->>AG: voice over RTC channel
    A->>AG: "Where is the AI workshop?"
    AG->>B: chat/completions (transcript)
    B->>M: messages + tools
    M-->>B: call get_directions("AI workshop")
    B->>DB: read room + directions
    B->>M: tool result
    M-->>B: short answer
    B-->>AG: SSE stream
    AG-->>A: spoken answer + caption
    B->>DB: log interaction
```
The QR holds only `ticket_token`, never a name or email.

### Dashboard (what organizers see)

- Registered / checked in / percentage, big numbers.
- **Arrivals over time** (check-ins per 10 min), line chart.
- Arrivals per reception point (proves portability).
- Top questions asked (grouped by tool used + text).
- Open help requests, with a "Done" button.
- Live feed of the last 20 interactions.

---

## 4. Build order (vertical slices)

Verify each slice right after building it, through the real device and the real browser.

| # | Slice | Done when |
|---|---|---|
| 1 | `agora init foyer --template nextjs`, run locally, talk to the default agent | You hear the agent answer in the browser |
| 2 | SQLite + seed event (fake attendees, FAQ, schedule, rooms) + `/setup` CSV upload | Seed data visible in `/setup` |
| 3 | `/api/device/frame` + QR decode + check-in. Test with a phone photo of a QR | Same QR twice → "already checked in", count = 1 |
| 4 | **Lua loop on the Mosaico** posting frames, screen shows the reply | Show printed QR to device → green "Welcome, Aisha" on its screen |
| 5 | `/api/llm/chat/completions` with tools, plug into the Agora agent as custom LLM | Ask "Where is the AI workshop?" by voice → stored directions, not invented |
| 6 | Dashboard with numbers, chart, help requests, live feed | Dashboard changes within 2 s of a check-in or a question |
| 7 | Deploy to VPS with HTTPS, point Agora at the public `/api/llm` URL | Everything works with the laptop off the local network |
| 8 | Second reception point (second browser/device) | Dashboard shows check-ins split by point |

**Demo-critical:** slices 1–7. Slice 8 proves portability.

### Stretch (only if 1–8 are solid)
- Device speaks a short chime/greeting through its speaker on check-in.
- Device screen shows the agent's last answer (kiosk posts it, device polls it).
- Voice directly on the Mosaico (port Agora's ESP32 client to ESP32-S31). Only if the mic exists and the IDF 6.1 build works.

### Not building
Facial recognition, indoor positioning, lost-and-found, multi-event SaaS, mobile app install, billing. Lost-and-found and a network of reception points are the **future vision slide**, nothing more.

---

## 5. Risks to check early (day 1, first hour)

| Risk | Check | Plan B |
|---|---|---|
| Venue Wi-Fi isolates devices / is 5 GHz | Device only needs to reach the **public** server, not the laptop. Test on venue Wi-Fi | Phone hotspot with "Maximize Compatibility" |
| Device can't POST a binary JPEG from Lua | Try with ESP-Claw HTTP skill on day 1 | Device serves its frame (already works), server pulls it (`GET http://device/api/lua/p/`), needs same network or a tunnel |
| QR too small/blurry at 1280×720 | Test at 20–40 cm with a printed badge | Bigger QR on the badge; attendee shows it on their phone screen full brightness |
| Agora custom LLM format mismatch (tool calls, SSE) | Follow Agora's `recipe-agent-custom-llm` / tool-calling recipe exactly | Use Agora's built-in LLM with a big system prompt of event data (lose tools, keep demo) |
| Public HTTPS needed for Agora → our `/api/llm` | Deploy slice 7 early, not last | Cloudflare tunnel from the laptop |
| Device has no microphone | `hwmap` on the device | Voice stays in the kiosk browser (already the main plan) |

---

## 6. Demo map (presentation structure)

Each step: what we show, then its build status. Status is updated as we build.

**1. Welcome → scan QR** (FR-B1–B6)
- Mosaico camera captures the QR → server validates it.
- Green: "Welcome, Rachel!" and the check-in count goes up.
- Amber: unknown QR.
- Same QR again: no second check-in.
- Status: API tested with camera-like frames; real Mosaico camera not tested yet.

**2. Ask the event assistant** (FR-C1–C9)
- Ask by voice or text: Wi-Fi, schedule, directions.
- Show a combined question answered from event data: "Where is the AI workshop and when does it start?"
- Unknown question → "I don't have that information."
- Status: text tested; Agora voice pending (needs Agora keys + public HTTPS).

**3. Need human help?** (FR-D1–D4)
- "I can't find my registration."
- The request appears on the organizer dashboard; staff resolve it.
- Status: request logic and data ready; dashboard UI pending.

**4. Organizer live dashboard** (FR-E1–E9)
- Check-ins and arrival percentage.
- Arrivals over time; reception-point split.
- Top questions, open cases, live feed.
- Status: data ready; dashboard UI in progress (separate session).

**5. Organizer chat: announce and update** (FR-I1–I9)
- Organizer types "Announce: judging starts in 10 minutes in Hall A" → banner appears on both kiosks and on the Mosaico screen.
- Organizer types "Lunch is moved to 13:00" → an attendee asks "When is lunch?" and gets 13:00.
- Foyer replies with exactly what changed (old → new); the change shows in the live feed.
- If a change makes a live announcement out of date, Foyer warns the organizer.
- Status: API tested (works without an LLM key); kiosk banner tested in the browser; chat panel goes into the dashboard UI (separate session).

**6. Two reception points** (FR-G1–G3)
- Entrance and Level 2 kiosks.
- One dashboard, separate counts.
- Status: API routes tested.

**7. Privacy (one final slide)** (FR-H1–H6)
- QR contains a random code, not a name.
- Server validates every action.
- Camera photos are never saved to disk: photos are kept 10 minutes in memory for staff only, as proof of check-in, then deleted.

**Vision slide (after the demo):** a network of reception points, lost-and-found across points. Clearly marked "next".

**Numbers we can honestly show:** check-in time (QR to green screen), questions answered without a human, help requests created, devices connected. Don't claim it catches everyone who fails to enter.

---

## 7. Brand and UI (Foyer)

Source of truth: brand book [`../foyer_brand/brandbook.html`](../foyer_brand/brandbook.html) (private artifact: https://claude.ai/artifact/He8MRW21W3yKRyRAiKwYjq). Logo files in [`../foyer_brand/logo/`](../foyer_brand/logo/).

**Name:** "Foyer" in sentences, UI, README and pitch. The logo word is lowercase "foyer".

**Mark:** 64×64 viewBox, `fill-rule="evenodd"`, path `M8 60V30A24 24 0 0 1 56 30V50L62 60Z M20 60V32A12 12 0 0 1 44 32V60Z` plus `circle cx=32 cy=41 r=5` in Signal yellow. Yellow is only ever the dot. Don't flip the mark. No AI sparkles.
For the app, use `foyer_mark.svg` / `foyer_mark_on_dark.svg` and write the word as text in Bricolage Grotesque (the lockup SVGs depend on a web font). Favicon: `foyer_favicon_32.png`; app icon: `foyer_app_icon_512.png`.

**Colour tokens**

| Token | Light | Dark | Use |
|---|---|---|---|
| Cobalt | `#2443D6` | `#6D86FF` | brand, buttons, header bar |
| Signal | `#FFC23D` | `#FFC23D` | the dot, "needs a human" highlights. Never text on light |
| Ink / text | `#141821` | `#EEF0F4` | main text |
| Paper / bg | `#F5F6F2` | `#10131A` | page background |
| Card | `#FFFFFF` | `#181C25` | cards |
| Slate | `#5A6372` | `#A3ABB9` | secondary text |
| Line | `#DCE0E6` | `#2A303C` | borders |
| Verified / checked in | `#1F8A5B` | `#4CC38A` | success states |
| Needs a human | `#B7791F` | `#E0A84A` | help, not found, open cases |

**Fonts (Google Fonts):** Bricolage Grotesque 700/800 for headings, Atkinson Hyperlegible 400/700 for body and UI, JetBrains Mono for codes, IDs and times. Kiosk body text at least 20px.

**Where it applies**
- **Kiosk / attendee chat:** blue Cobalt header with the mark; "verified · checked in 09:41" line; quick chips "Schedule", "Find a room", "Get help" (brand book section 07).
- **QR table sign:** printable sign that opens the kiosk link (section 07).
- **Organizer dashboard:** number tiles + open cases list with a yellow left border (section 07).
- **ESP-Mosaico screen (480×480):** Paper or dark background, mark at top, big Bricolage text. Green `#1F8A5B` for checked in, `#B7791F` for not found / see staff. Device can't load web fonts, so use its built-in font and keep the colours.

**Assistant voice (goes into the system prompt of `/api/llm`)**
- Short. Answer first. Directions as numbered steps.
- Times, rooms and registration status only from event data (tool results). Mark verified facts (e.g. "verified").
- When unsure, say so and open an assistance request.
- Never decide on access. Staff decide.

---

## Sources

- Device facts: ESP Mosaico exploration session, 2026-11-28; [ESP-Mosaico user guide](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s31/esp-mosaico/user_guide.html); [ESP-Mosaico camera module](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s31/esp-mosaico/user_guide_camera.html)
- [Agora CLI](https://docs.agora.io/en/introduction/agora-cli), [Voice agent quickstart](https://docs.agora.io/en/ai/get-started/quickstart), [Build backend and client](https://docs.agora.io/en/ai/build/custom-model-integration/build-server-client)
- [Agora: connect your own LLM](https://docs.agora.io/en/conversational-ai/develop/custom-llm), [Tool calling recipe](https://recipes.agora.io/recipes/tool-calling), [Custom LLM recipe](https://recipes.agora.io/recipes/custom-llm)
- [Agora ESP32 client (ESP32-S3, via Seeed wiki)](https://wiki.seeedstudio.com/respeaker_xvf3800_agora_convo_client/)
