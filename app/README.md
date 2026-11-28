# Foyer

Set up a front desk anywhere. Portable AI reception for events: QR check-in on an ESP-Mosaico (or any camera), a voice/text front desk (Agora Conversational AI), and a live organizer dashboard.

## Run

```bash
npm install
cp .env.example .env.local   # fill in what you have; everything is optional for local testing
npm run dev -- -p 3100
```

Open http://localhost:3100. The SQLite database (`data/foyer.db`) creates itself with a demo event on first start. To reset the demo: `POST /api/setup/reseed`.

| Page | What |
|---|---|
| `/kiosk/entrance`, `/kiosk/level2` | Attendee front desk: voice button, text chat, quick chips |
| `/scan/entrance` | Browser camera as the QR reader (needs HTTPS or localhost) |
| `/dashboard` | Organizer dashboard (built in a separate session) |

## What works without keys
- Text chat uses a rule-based brain over the same tools (FAQ, schedule, directions, registration, help requests).
- QR check-in from the device or browser, duplicate-safe.
- Dashboard data.

## What needs keys
- **Voice:** `AGORA_APP_ID`, `AGORA_APP_CERTIFICATE`, and `PUBLIC_BASE_URL` (public HTTPS, so Agora can call `/api/llm/chat/completions`).
- **Smarter answers:** `LLM_API_KEY` (OpenAI-compatible). The model only picks tools; facts come from the database.

## API

| Route | Use |
|---|---|
| `POST /api/device/frame?point=entrance` | Device sends a JPEG (or base64). Server reads the QR, checks in, returns `screen` |
| `GET /api/device/screen?point=entrance[&format=text]` | What the device should show now |
| `POST /api/checkin` `{code, point, method?}` | Check-in from browser scanner or staff |
| `POST /api/chat` `{messages, point}` | Kiosk text chat |
| `POST /api/llm/chat/completions?point=` | OpenAI-compatible brain that Agora calls (SSE) |
| `POST /api/agent/start` `{point}` / `POST /api/agent/stop` `{agentId}` | Start/stop the Agora voice agent |
| `GET /api/dashboard` | Organizer numbers, chart data, open cases, feed |
| `POST /api/help/:id/done` | Close a help request |
| `POST /api/login` `{password}` / `DELETE /api/login` | Organizer cookie |
| `GET /api/badge/FY-1001` | QR badge PNG (holds a random token only) |
| `GET /api/health` | Status: brain mode, voice configured |

Architecture and requirements: `../ARCHITECTURE.md`.

## Device (ESP-Mosaico)

- Program: `/nand/foyer_v2.lua` on the device, running as Lua job `foyer`. Source in `other_work/esp_mosaico/foyer_v2.lua`. The old `foyer_lv.lua` is kept for rollback.
- Screens: Home (QR / Ask) → QR camera → result, or Ask → Listening → Thinking → Answer. Back on every screen. Spec: `../DEVICE_SCREENS.md`.
- Server address: laptop LAN first, then the trycloudflare tunnel if the LAN fails.
- **If the device reboots,** start the jobs `up`, `rd` and `foyer` again (ask the device session, or run them from the device console).
