# Foyer device screens (draft, 2026-11-28)

Screen: ESP-Mosaico 480×480. Brand colours: Cobalt #2443D6, Signal #FFC23D (dot/accents only), Ink #141821, Paper #F5F6F2, green #1F8A5B, amber #B7791F.

Rule: on every screen except Home, a **Back** button sits top-left, big and easy to see (white pill with Cobalt text, or Cobalt on light screens, text at least 28 px on the device). Back always returns to Home and stops whatever is running (camera or mic/audio).

1. **Home**: small "foyer" + yellow dot at the top. Two equal buttons side by side:
   - left: QR icon, label **QR**
   - right: microphone icon, label **Ask**
   No camera on Home.
2. **QR**: camera preview (large) with the QR frame, text **"Show your QR code"** under it, Back on top.
3. **QR result**: green "Welcome, <name>!" + time, or amber "QR not recognised · Ask or see staff". Back on top. Returns to Home after 5 s.
4. **Ask: listening**: Cobalt background, yellow mic circle, **"Listening…"**, live level bars, "Tap to send". Back on top (cancels the recording).
5. **Thinking**: Cobalt, "Thinking…" with dots. Back on top (cancels, ignores the reply).
6. **Answer**: light screen, "You asked: …" small, the answer large, "Speaking" while audio plays. Back on top (stops the audio). Returns to Home after the audio + 4 s.

Server side needs no change: QR uses /api/device/frame, Ask uses /api/device/voice (same as now).
