<div align="left">
    <img alt="Foyer mark: a cobalt arch with a yellow dot" src="app/public/foyer_mark.svg" width="72">

<h1>Foyer: a portable AI front desk for events</h1>

</div>

Organizers often run events in different venues, and they can't do a full, heavy setup at every one. Their resources are limited, so they can't assist every attendee.

Foyer is a small reception point you can put at any door. An ESP-Mosaico device scans QR badges and answers questions by voice. A kiosk page gives the same help as text or voice, and organizers watch arrivals, help requests and announcements live on one dashboard. Built at the Physical AI Hackathon Malaysia (Agora).

**▶ [Demo video on YouTube](https://www.youtube.com/watch?v=OnyEaMsyxZo)** · **[Presentation (PDF)](slides/Foyer_PandaBear.pdf)** · Team PandaBear

## Screens

![Foyer screens: device flow, kiosk and organizer dashboard](docs/screens/screens.png)

Device: Home → **QR** (camera, result) or **Ask** (listening, thinking, spoken answer), with Back on every screen. Kiosk: voice through Agora Conversational AI plus text chat. Dashboard: Live, Participants and Analytics. The image is drawn from [`docs/screens/screens.html`](docs/screens/screens.html); flow details are in [`DEVICE_SCREENS.md`](DEVICE_SCREENS.md).

## Requirements

- Node.js with npm (the app ships a `package-lock.json`)
- Optional, for voice: an Agora project (App ID and certificate) and a public HTTPS address for the server
- Optional, for smarter answers and device speech: an OpenAI-compatible API key
- Optional: an ESP-Mosaico board on the same network as the laptop

Without any keys, text chat, QR check-in and the dashboard all work on a rule-based brain.

## Installation

```bash
cd app
npm install
cp .env.example .env.local
```

## Configuration

Every variable is optional for local testing. Names come from `app/.env.example`:

| Variable | Used for |
| --- | --- |
| `ORGANIZER_PASSWORD` | Password for `/dashboard`. Unset means the dashboard is open (local dev only) |
| `DEVICE_KEY` | Shared key the device sends to the device APIs |
| `AGORA_APP_ID`, `AGORA_APP_CERTIFICATE` | Agora Conversational AI voice agent |
| `PUBLIC_BASE_URL` | Public HTTPS URL, so Agora can call `/api/llm/chat/completions` |
| `FOYER_LLM_KEY` | Bearer key Agora must send to that endpoint |
| `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL` | OpenAI-compatible model that picks tools. The same key powers device speech-to-text and text-to-speech |

## Quick start

```bash
cd app
npm run dev -- -p 3100
```

Open http://localhost:3100/dashboard. The SQLite database (`app/data/foyer.db`) creates itself with a demo event on first start. To reset the demo data, call `POST /api/setup/reseed`.

| Page | What it is |
| --- | --- |
| `/dashboard` | Organizer dashboard: Live, Participants and Analytics tabs |
| `/kiosk/entrance`, `/kiosk/level2` | Attendee front desk: voice button, text chat, quick chips |
| `/scan/entrance` | Browser camera as the QR reader (needs HTTPS or localhost) |
| `/badges` | Test QR badges for the demo attendees |

Through a public tunnel, `/` redirects to the dashboard and the kiosk, scanner and badge pages return 404 (`app/src/middleware.ts`). They stay reachable on localhost and the local network.

## How it works

```mermaid
flowchart LR
  DEV["ESP-Mosaico"] -- "JPEG frame / voice" --> API
  KIOSK["Kiosk page"] -- "chat" --> API
  AGORA["Agora voice agent"] -- "LLM calls" --> API
  API["Next.js API"] --> BRAIN["Brain + tools"]
  BRAIN --> DB[("SQLite")]
  BRAIN -. "optional" .-> LLM["OpenAI-compatible LLM"]
  API -- "every 2 s" --> DASH["Dashboard"]
  API -- "screen to show" --> DEV
```

Every surface talks to one Next.js server. The model only picks tools; times, rooms and registration status always come from the database, so answers can't be invented.

### A QR check-in

```mermaid
sequenceDiagram
  participant D as Device
  participant S as Server
  participant DB as SQLite
  participant O as Dashboard
  D->>S: POST /api/device/frame
  S->>DB: QR decoded, check-in saved
  S-->>D: "Welcome, Aina!"
  O->>S: poll /api/dashboard
  S-->>O: new totals and scan
```

The same badge seen again within 8 seconds is ignored, so a badge held in front of the camera checks in once. On the dashboard the number rolls up, the card edge flashes yellow, and the scan photo appears in *Last scans*.

### A voice question on the device

```mermaid
sequenceDiagram
  participant D as Device
  participant S as Server
  participant AI as OpenAI
  D->>S: POST /api/device/voice
  S->>AI: speech-to-text
  S->>AI: answer to speech
  S-->>D: text + audio chunks
```

The device records push-to-talk audio and uploads it in small base64 parts. The brain answers with its tools, and the answer comes back as text plus speech that the device downloads chunk by chunk from `/api/device/voice/audio`.

## Technical features

- **Tool-using brain** (`app/src/lib/brain.ts`, `tools.ts`): search event info, schedule, directions, verify attendee, check in, create help request, organizer contact. Falls back to rules when no LLM key is set.
- **One OpenAI-compatible endpoint for Agora** (`/api/llm/chat/completions`): Agora's voice agent uses Foyer's own brain as its "custom LLM", streamed as SSE.
- **Organizer chat** (`/api/organizer/chat`): "Lunch is moved to 13:15" changes the schedule, and an announcement goes live on every kiosk and the device screen.
- **Live dashboard**: polls every 2 seconds, with optimistic *Mark done*, *End* and manual check-in, a server-down banner, light and dark themes, and a phone layout with a bottom tab bar.
- **Scan photos**: the last scans show the camera frame for 10 minutes. Kept in server memory only, never on disk, and served to organizers only.
- **Multi-point**: each reception point (`entrance`, `level2`) has its own device screen, kiosk and counts.

## Problems we hit and how we solved them

- **No cable for the device.** The ESP-Mosaico arrived without the cable we needed to connect it, so we went out and bought one before any device work could start.
- **Agora's ESP32 voice client didn't fit our board.** It targets ESP32-S3 on ESP-IDF 5.2, while the Mosaico is an ESP32-S31 on ESP-IDF 6.1. Instead of reflashing, the device records push-to-talk audio and the server does speech-to-text and text-to-speech over plain HTTP.
- **Sound took a long time to connect.** Getting the device to play answers was the slowest part. It now works by downloading the reply audio in small PCM chunks (`app/src/lib/ptt.ts`) and playing them in order.
- **The camera gave strange colours.** Frames from the device camera came out in odd colours. QR decoding on the server tries each frame at full size and downscaled, and also with inverted colours, so badges still read.
- **Frame uploads failed at first.** Early device uploads returned server errors. The frame endpoint now accepts raw JPEG or base64 text, and rejects empty frames.
- **Voice needs public HTTPS.** Agora must reach the brain from the internet, so the laptop is exposed through a Cloudflare tunnel. The tunnel shows only the dashboard; staff tools stay on the local network.

## Where this can go

- **A network of doors**: many Foyer points sharing one event memory, so a lost bag reported at one door can be claimed at another.
- **Real room presence**: today the venue view counts check-ins per reception point. Check-in points at hall doors would show who is in which hall right now.
- **Staff workflow**: claim a help request on the server (today *I'm on it* lives in one browser), add notes, and measure time to resolve.
- **Agora on the device itself**: today the Mosaico's own mic goes through server-side speech-to-text and text-to-speech. Next is running the Agora voice agent directly on the board.
- **Hardened privacy**: an opt-out for scan photos, and a shorter photo lifetime for public events.
- **Setup in minutes**: import attendees and the schedule from a CSV or an event platform instead of the seed data.

## Checks

```bash
cd app
npm run lint
```

There is no automated test suite yet.

## More documentation

- [`ARCHITECTURE.md`](ARCHITECTURE.md): requirements, data model, flows and brand rules
- [`app/README.md`](app/README.md): API routes and device notes
- [`DEVICE_SCREENS.md`](DEVICE_SCREENS.md): the device's screen flow
- [`device/foyer.lua`](device/foyer.lua): the ESP-Mosaico program (Lua on ESP-Claw firmware). Runs on the device as `/nand/foyer_v2.lua`, job `foyer`; set the server address in `SERVERS` at the top
