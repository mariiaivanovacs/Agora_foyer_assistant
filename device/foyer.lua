-- Foyer reception kiosk v2 for ESP-Mosaico: Home (QR | Ask) -> QR check-in or push-to-talk, Back everywhere.
-- Screens per hackathons/foyer/DEVICE_SCREENS.md.
-- Camera preview + on-device QR detection. When a QR is in view, the frame is
-- sent (JPEG, base64) to POST /api/device/frame; the server decides the result.
-- The screen state comes from the server response. With no QR seen on the device a frame is
-- still sent every FALLBACK_S (server decodes too). Long-press the screen to exit.
--
-- Args (all optional): server, point, key
local camera = require("camera")
local lvgl = require("lvgl")
local image = require("image")
local qrcode = require("qrcode_detect")
local json = require("json")
local capability = require("capability")
local system = require("system")
local delay = require("delay")

local A = type(args) == "table" and args or {}
local SERVERS = { A.server or "http://172.20.10.5:3100", A.tunnel or "https://catch-strengths-vat-truly.trycloudflare.com" }
local server_i = 1
local SERVER = SERVERS[1]
local function switch_server(why)
  server_i = server_i % #SERVERS + 1
  SERVER = SERVERS[server_i]
  print("[foyer] switching server (" .. why .. ") -> " .. SERVER)
end
local POINT = A.point or "entrance"
local KEY = A.key -- device key, only if the server sets DEVICE_KEY

local FALLBACK_S = 3      -- with no QR seen on the device, still send a frame this often (server decodes; also refreshes the screen)
local RESEND_S = 2        -- don't resend the same QR more often than this (server has its own 8 s cooldown)

-- ---------- helpers ----------
local B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
local B64T = {}
for i = 1, 64 do B64T[i - 1] = B64:sub(i, i) end
local function base64(s)
  local out, n = {}, #s
  for i = 1, n - 2, 3 do
    local a, b, c = s:byte(i, i + 2)
    local v = a * 65536 + b * 256 + c
    out[#out + 1] = B64T[v // 262144] .. B64T[(v // 4096) % 64] .. B64T[(v // 64) % 64] .. B64T[v % 64]
  end
  local r = n % 3
  if r == 1 then
    local v = s:byte(n) * 65536
    out[#out + 1] = B64T[v // 262144] .. B64T[(v // 4096) % 64] .. "=="
  elseif r == 2 then
    local a, b = s:byte(n - 1, n)
    local v = a * 65536 + b * 256
    out[#out + 1] = B64T[v // 262144] .. B64T[(v // 4096) % 64] .. B64T[(v // 64) % 64] .. "="
  end
  return table.concat(out)
end

local function ascii(s)
  -- built-in font is printable ASCII only
  return (tostring(s or ""):gsub("[^\32-\126]", "?"))
end

local function hexcolor(h, fallback)
  if type(h) == "string" and h:match("^#%x%x%x%x%x%x$") then return h end
  return fallback
end

local function url(path)
  local u = SERVER .. path .. (path:find("?", 1, true) and "&" or "?") .. "point=" .. POINT
  if KEY then u = u .. "&key=" .. KEY end
  return u
end

-- returns status(number|nil), body(string|nil)
local function http(req, cap)
  local ok, out, err = capability.call("http_request", req, { max_output_bytes = cap or 16384 })
  if not ok or type(out) ~= "string" then return nil, tostring(err or out) end
  if out:find("^HTTP %d+ %(body truncated%)") then return nil, "body truncated" end
  local status, body = out:match("^HTTP (%d+)\r?\n?(.*)$")
  return tonumber(status), body
end

-- ---------- state ----------
local screen_state = {
  state = "idle", title = "Show your QR code", subtitle = "", color = "#2443D6",
  checkedIn = 0, registered = 0,
}
local online = true

local function apply_text_screen(body)
  -- STATE|TITLE|SUBTITLE|COLOR|SOUND|CHECKEDIN|REGISTERED
  local p = {}
  for field in (body .. "|"):gmatch("([^|]*)|") do p[#p + 1] = field end
  if #p >= 7 then
    screen_state = { state = p[1], title = p[2], subtitle = p[3], color = p[4],
      checkedIn = tonumber(p[6]) or 0, registered = tonumber(p[7]) or 0 }
    return true
  end
  return false
end

local function poll_screen()
  local status, body = http({ url = url("/api/device/screen?format=text"), method = "GET", timeout_ms = 3000 })
  online = status == 200 and body ~= nil and apply_text_screen(body)
end

-- ---------- sound / haptics ----------
local audio_ok, audio = pcall(require, "audio")
local out = audio_ok and select(2, pcall(audio.open_output, { volume = 100 })) or nil
if type(out) ~= "userdata" and type(out) ~= "table" then out = nil end
if out then pcall(out.set_volume, out, A.volume or 100) end -- Maria asked for "130": 100% here + GAIN 1.3 on the server

local function vibrate(ms)
  pcall(capability.call, "system_control", { operation = "vibrate", duration_ms = ms })
end
local function beep(freq, ms)
  if out then pcall(out.play_tone, out, freq, ms) end
end
local function feedback(sound)
  if sound == "ok" then
    vibrate(120); beep(1320, 120)
  elseif sound == "warn" then
    vibrate(250); beep(440, 140); delay.delay_ms(220); beep(440, 140)
  end
end

-- ---------- UI (LVGL) ----------
lvgl.init({ buffer_lines = 40, tick_ms = 5, task_period_ms = 10 })
local W, H = 480, 480
local COBALT, SIGNAL, INK, PAPER, GREEN, AMBER = "#2443D6", "#FFC23D", "#141821", "#F5F6F2", "#1F8A5B", "#B7791F"
local F = {}
local function font(size)
  if not F[size] then F[size] = lvgl.font_load({ size = size, cache_size = 256 }) end
  return F[size]
end
local function now_s() return system.millis() / 1000 end
local function show(o, on) if on then o:clear_flag("HIDDEN") else o:add_flag("HIDDEN") end end
local function noclick(o) pcall(o.clear_flag, o, "CLICKABLE"); pcall(o.clear_flag, o, "SCROLLABLE") end
local function panel(bg)
  local p = lvgl.container(scr_root, { x = 0, y = 0, w = W, h = H, bg_color = bg, bg_opa = 255, radius = 0, border_width = 0 })
  pcall(p.clear_flag, p, "SCROLLABLE")
  return p
end
local function label(parent, text, size, color, x, y, w, h, center)
  local l = lvgl.label(parent, { text = text, text_color = color })
  l:set_style({ font = font(size) })
  if w then l:set_size(w, h or size + 12) end
  if x then l:set_pos(x, y) end
  if center then pcall(l.set_style, l, { text_align = "center" }) end
  noclick(l)
  return l
end

-- centred text: one auto-sized label per line inside a flex column (LVGL here has no text_align)
local function wrap_lines(text, size, maxw)
  local per = math.max(4, math.floor(maxw / (size * 0.56)))
  local lines = {}
  for para in (tostring(text or "") .. "\n"):gmatch("(.-)\n") do
    local line = ""
    for word in para:gmatch("%S+") do
      local try = line == "" and word or (line .. " " .. word)
      if #try <= per then line = try else
        if line ~= "" then lines[#lines + 1] = line end
        line = word
      end
    end
    if line ~= "" then lines[#lines + 1] = line end
  end
  return lines
end
local GLYPH_MAP = {
  ["\u{00B7}"] = ",", ["\u{2022}"] = "-", ["\u{2014}"] = " - ", ["\u{2013}"] = "-", ["\u{2018}"] = "'", ["\u{2019}"] = "'",
  ["\u{201C}"] = '"', ["\u{201D}"] = '"', ["\u{2026}"] = "...", ["\u{00A0}"] = " ", ["\u{2192}"] = "->", ["\u{2190}"] = "<-",
}
local function displayable(t)
  t = tostring(t or "")
  for k, v in pairs(GLYPH_MAP) do t = t:gsub(k, v) end
  -- drop remaining symbols/emoji (3- and 4-byte UTF-8: U+0800 and up); keep ASCII and accented Latin
  t = t:gsub("[\xE0-\xEF][\x80-\xBF][\x80-\xBF]", ""):gsub("[\xF0-\xF7][\x80-\xBF][\x80-\xBF][\x80-\xBF]", "")
  t = t:gsub(" ,", ","):gsub("  +", " ")
  return t
end
local function ctext(parent, size, color, y, maxw, max_lines)
  local o = { size = size, color = color, maxw = maxw or (W - 40), max_lines = max_lines or 6, y = y }
  o.cont = lvgl.container(parent, { x = 0, y = y, w = W, h = size + 20, bg_opa = 0, border_width = 0, radius = 0, pad = 0 })
  pcall(o.cont.clear_flag, o.cont, "CLICKABLE"); pcall(o.cont.clear_flag, o.cont, "SCROLLABLE")
  o.cont:set_flex({ flow = "column", main = "start", cross = "center", track = "center" })
  pcall(o.cont.set_style, o.cont, { pad_row = math.floor(size * 0.15) })
  function o:set(text)
    if self.text == text then return end
    self.text = text
    self.cont:clean()
    local lines = wrap_lines(displayable(text), self.size, self.maxw)
    while #lines > self.max_lines do table.remove(lines) end
    for _, ln in ipairs(lines) do
      local l = lvgl.label(self.cont, { text = ln, text_color = self.color })
      l:set_style({ font = font(self.size) })
      pcall(l.clear_flag, l, "CLICKABLE")
    end
    self.cont:set_size(W, math.max(1, #lines) * math.floor(self.size * 1.45) + 10)
  end
  function o:set_color(c) self.color = c; local t = self.text; self.text = nil; self:set(t or "") end
  return o
end

scr_root = lvgl.create_screen()
scr_root:set_style({ bg_color = COBALT })
pcall(scr_root.set_scroll, scr_root, { dir = "none" })

-- flags set by touch callbacks, consumed by the main loop
local ev = { back = false, go_qr = false, go_ask = false, send = false }

-- 1. HOME ---------------------------------------------------------------------------------------
local home = panel(COBALT)
local hdot = lvgl.container(home, { w = 18, h = 18, radius = 9, bg_color = SIGNAL, border_width = 0 }); hdot:set_pos(26, 30); noclick(hdot)
label(home, "foyer", 30, "#FFFFFF", 52, 18)
ctext(home, 32, "#FFFFFF", 74):set("How can I help?")
local function big_button(x, text)
  local b = lvgl.button(home, { w = 206, h = 250, radius = 28, bg_color = "#FFFFFF", border_width = 0 })
  b:set_pos(x, 150)
  return b
end
local bqr = big_button(24, "QR")
local bask = big_button(250, "Ask")
-- QR icon: 112x112 box on a 7x7 grid of 16 px cells, centred at the top of the button
local qicon = lvgl.container(bqr, { w = 112, h = 112, bg_opa = 0, border_width = 0, radius = 0, pad = 0 })
qicon:align("top_mid", 0, 34); noclick(qicon)
local function cell(cx, cy, cw, ch, filled)
  local o = lvgl.container(qicon, { w = cw * 16, h = ch * 16, radius = 3, bg_color = COBALT, bg_opa = filled and 255 or 0,
    border_color = COBALT, border_width = filled and 0 or 6 })
  o:set_pos(cx * 16, cy * 16); noclick(o)
end
for _, f in ipairs({ { 0, 0 }, { 4, 0 }, { 0, 4 } }) do
  cell(f[1], f[2], 3, 3, false)            -- finder ring
  cell(f[1] + 1, f[2] + 1, 1, 1, true)     -- finder centre
end
for _, m in ipairs({ { 4, 4 }, { 6, 4 }, { 5, 5 }, { 4, 6 }, { 6, 6 }, { 3, 2 }, { 2, 3 } }) do cell(m[1], m[2], 1, 1, true) end
local bqr_l = lvgl.label(bqr, { text = "QR", text_color = COBALT }); bqr_l:set_style({ font = font(44) }); bqr_l:align("bottom_mid", 0, -22); noclick(bqr_l)
-- mic icon: capsule + cup + stand
local micon = lvgl.container(bask, { w = 112, h = 112, bg_opa = 0, border_width = 0, radius = 0, pad = 0 })
micon:align("top_mid", 0, 34); noclick(micon)
local function mpart(x, y, w, h, r, filled)
  local o = lvgl.container(micon, { w = w, h = h, radius = r, bg_color = filled and COBALT or "#FFFFFF", bg_opa = 255,
    border_color = COBALT, border_width = 0 })
  o:set_pos(x, y); noclick(o); return o
end
local cupo = lvgl.container(micon, { w = 76, h = 62, radius = 31, bg_opa = 0, border_color = COBALT, border_width = 7 }); cupo:set_pos(18, 24); noclick(cupo)
mpart(10, 14, 92, 34, 0, false)       -- hide the top half of the ring -> U-shaped cup
mpart(36, 0, 40, 70, 20, true)        -- capsule
mpart(53, 84, 7, 18, 0, true)         -- stem
mpart(34, 100, 44, 8, 4, true)        -- base
local bask_l = lvgl.label(bask, { text = "Ask", text_color = COBALT }); bask_l:set_style({ font = font(44) }); bask_l:align("bottom_mid", 0, -22); noclick(bask_l)
bqr:on("clicked", function() ev.go_qr = true end)
bask:on("clicked", function() ev.go_ask = true end)

-- 2. QR (camera) + 3. QR result ----------------------------------------------------------------
local qrp = panel(COBALT)
local PV = { w = 320, h = 240, cx = 240, cy = 84 + 160 } -- drawn unrotated, LVGL rotates CCW -> shows 240 x 320
local pv_bg = lvgl.container(qrp, { bg_color = "#000000", bg_opa = 120, radius = 14, border_width = 0 })
pv_bg:set_pos(PV.cx - PV.h // 2 - 5, PV.cy - PV.w // 2 - 5); pv_bg:set_size(PV.h + 10, PV.w + 10); noclick(pv_bg)
local pv = lvgl.image(qrp, {}); noclick(pv)
pv:set_pos(PV.cx - PV.w // 2, PV.cy - PV.h // 2)
-- aiming frame: four yellow corner brackets
do
  local fx, fy, fs, t, L = PV.cx - 85, PV.cy - 85, 170, 6, 34
  for _, c in ipairs({ { 0, 0 }, { 1, 0 }, { 0, 1 }, { 1, 1 } }) do
    local x, y = fx + c[1] * (fs - L), fy + c[2] * (fs - t)
    local hbar = lvgl.container(qrp, { w = L, h = t, radius = 2, bg_color = SIGNAL, border_width = 0 }); hbar:set_pos(x, y); noclick(hbar)
    local vx, vy = fx + c[1] * (fs - t), fy + c[2] * (fs - L)
    local vbar = lvgl.container(qrp, { w = t, h = L, radius = 2, bg_color = SIGNAL, border_width = 0 }); vbar:set_pos(vx, vy); noclick(vbar)
  end
end
local qrbox = lvgl.container(qrp, { bg_opa = 0, border_color = "#4CFF8A", border_width = 4, radius = 4 }); noclick(qrbox)
ctext(qrp, 34, "#FFFFFF", 412):set("Show your QR code")

local resp = panel(GREEN)
local res_title = ctext(resp, 48, "#FFFFFF", 140, W - 40, 3)
local res_sub = ctext(resp, 30, "#FFFFFF", 330, W - 40, 3)

-- 4. LISTENING ----------------------------------------------------------------------------------
local lisp = panel(COBALT)
local lmic = lvgl.container(lisp, { w = 130, h = 130, radius = 65, bg_color = SIGNAL, border_width = 0, pad = 0 }); lmic:set_pos(175, 88); noclick(lmic)
local lcap = lvgl.container(lmic, { w = 30, h = 52, radius = 15, bg_color = INK, border_width = 0 }); lcap:set_pos(50, 24); noclick(lcap)
local lstem = lvgl.container(lmic, { w = 6, h = 20, radius = 0, bg_color = INK, border_width = 0 }); lstem:set_pos(62, 80); noclick(lstem)
local lbase = lvgl.container(lmic, { w = 34, h = 6, radius = 3, bg_color = INK, border_width = 0 }); lbase:set_pos(48, 98); noclick(lbase)
ctext(lisp, 48, "#FFFFFF", 232):set("Listening...")
local bars = {}
for i = 1, 9 do
  local b = lvgl.container(lisp, { w = 22, h = 10, radius = 6, bg_color = "#FFFFFF", border_width = 0 }); noclick(b)
  bars[i] = b
end
local function set_bars(lv)
  for i = 1, 9 do
    local shape = 1 - math.abs(i - 5) / 6
    local h = math.max(10, math.floor(lv / 100 * 70 * shape + (lv > 3 and math.random(0, 8) or 0)))
    bars[i]:set_size(22, h); bars[i]:set_pos(126 + (i - 1) * 26, 345 - h // 2)
  end
end
set_bars(0)
ctext(lisp, 30, "#FFFFFF", 404):set("Tap to send")
pcall(lisp.add_flag, lisp, "CLICKABLE")
lisp:on("pressed", function() ev.send = true end)

-- 5. THINKING -----------------------------------------------------------------------------------
local thp = panel(COBALT)
local thdot = lvgl.container(thp, { w = 30, h = 30, radius = 15, bg_color = SIGNAL, border_width = 0 }); thdot:set_pos(225, 150); noclick(thdot)
local th_l = ctext(thp, 48, "#FFFFFF", 206)
local th_sub = ctext(thp, 26, "#DCE3FF", 290, W - 40, 3)

-- 6. ANSWER -------------------------------------------------------------------------------------
local ansp = panel(INK) -- dark answer screen, white text (easier to see on camera)
local ans_q = ctext(ansp, 24, "#B8C0D6", 86, W - 40, 2)
local ans_t = ctext(ansp, 34, "#FFFFFF", 160, W - 40, 6)
local spk = lvgl.container(ansp, { w = 150, h = 40, radius = 20, bg_color = COBALT, border_width = 0, pad = 0 }); spk:set_pos(165, 420); noclick(spk)
local spk_l = lvgl.label(spk, { text = "Speaking", text_color = "#FFFFFF", align = "center" }); spk_l:set_style({ font = font(24) }); noclick(spk_l)

-- BACK (on top of every panel except Home) ----------------------------------------------------
local back = lvgl.button(scr_root, { w = 168, h = 62, radius = 31, bg_color = "#FFFFFF", border_width = 0 })
back:set_pos(14, 12)
local back_l = lvgl.label(back, { text = "< Back", text_color = COBALT, align = "center" })
back_l:set_style({ font = font(30) }); noclick(back_l)
back:on("clicked", function() ev.back = true end)

local panels = { home = home, qr = qrp, result = resp, listen = lisp, think = thp, answer = ansp }
local screen = nil
local function go(name)
  screen = name
  for k, p in pairs(panels) do show(p, k == name) end
  show(back, name ~= "home")
  local light = false -- every screen is dark now, so Back is always the white pill
  back:set_style({ bg_color = light and COBALT or "#FFFFFF" })
  back_l:set_style({ text_color = light and "#FFFFFF" or COBALT })
  ev.back, ev.go_qr, ev.go_ask, ev.send = false, false, false, false
end
go("home")
scr_root:load()

-- pump LVGL events; returns true if Back was pressed
local function pump(ms)
  lvgl.process_events(ms or 0)
  return ev.back
end

-- ---------- camera / QR ----------
local cam_open = false
local function camera_on()
  if cam_open then return true end
  local ok_c, e = pcall(camera.open, camera.list_devices()[1].path, { width = 640, height = 480, nearest = true })
  if not ok_c then print("[foyer] camera open failed: " .. tostring(e)); return false end
  cam_open = true
  pv:set_pivot(PV.w // 2, PV.h // 2); pv:set_rotation(2700)
  return true
end
local function camera_off()
  if cam_open then pcall(camera.close); cam_open = false end
end

local KEEP = { i = 1 } -- keep the last two preview buffers alive
local last_post, last_sent_code, last_sent_t = -100, nil, -100
local result_until = 0

local function post_frame(f, why)
  local src = f
  if why == "fallback" then
    local ok_rs, half = pcall(image.resize, f, { width = 320, height = 240, format = image.RGB565 })
    if ok_rs and half then src = half end
  end
  local jpeg <close> = image.convert(src, image.JPEG)
  if src ~= f then src:release() end
  local status, body = http({
    url = url("/api/device/frame"), method = "POST", timeout_ms = online and 4000 or 1500,
    headers = { ["Content-Type"] = "text/plain" }, body = base64(jpeg:data()),
  })
  last_post = now_s()
  if status ~= 200 or not body then
    online = false
    print("[foyer] frame POST failed: " .. tostring(status) .. " " .. tostring(body))
    switch_server("frame POST failed")
    return
  end
  online = true
  local dok, res = pcall(json.decode, body)
  if not (dok and type(res) == "table" and type(res.screen) == "table") then return end
  screen_state = res.screen
  if res.outcome and not res["repeat"] then
    print("[foyer] check-in (" .. why .. "): " .. tostring(res.outcome))
    feedback(res.screen.sound)
    local ok_in = res.outcome == "checked_in" or res.outcome == "already"
    resp:set_style({ bg_color = ok_in and GREEN or AMBER })
    res_title:set(ok_in and tostring(res.screen.title or "Welcome!") or "QR not recognised")
    res_sub:set(ok_in and tostring(res.screen.subtitle or "") or "Ask or see staff")
    camera_off()
    go("result")
    result_until = now_s() + 5
  end
end

local frame_i, last_qr_frame, prev_qr = 0, -100, nil
local function qr_step()
  if not camera_on() then return end
  local f <close> = camera.get_frame(3000)
  frame_i = frame_i + 1
  local ok_rs, small = pcall(image.resize, f, { width = PV.w, height = PV.h, format = image.RGB565 })
  if ok_rs and small then
    local px = small:data()
    KEEP.i = 3 - KEEP.i
    if KEEP[KEEP.i] then pcall(KEEP[KEEP.i].release, KEEP[KEEP.i]) end
    KEEP[KEEP.i] = small
    pv:set_raw_rgb565(PV.w, PV.h, px)
  end
  if prev_qr then
    local k = PV.w / 640
    local ox, oy = PV.cx - PV.h // 2, PV.cy - PV.w // 2
    local l, t, r, b = prev_qr.left * k, prev_qr.top * k, prev_qr.right * k, prev_qr.bottom * k
    qrbox:set_pos(math.floor(ox + t) - 3, math.floor(oy + PV.w - r) - 3)
    qrbox:set_size(math.floor(b - t) + 6, math.floor(r - l) + 6)
    show(qrbox, true)
  else
    show(qrbox, false)
  end
  local qr = nil
  if frame_i - last_qr_frame <= 3 or frame_i % 3 == 0 then
    local g <close> = image.resize(f, { width = 320, height = 240, format = image.GRAY8 })
    local qrs = qrcode.detect(g)
    if qrs and qrs.count and qrs.count > 0 then
      local q = qrs[1]
      qr = { payload = q.payload, left = q.left * 2, top = q.top * 2, right = q.right * 2, bottom = q.bottom * 2 }
      last_qr_frame = frame_i
    end
  end
  prev_qr = qr
  local now = now_s()
  if qr and (qr.payload ~= last_sent_code or now - last_sent_t >= RESEND_S) then
    last_sent_code, last_sent_t = qr.payload, now
    post_frame(f, "device")
  elseif now - last_post >= FALLBACK_S then
    post_frame(f, "fallback")
  end
end

-- ---------- voice ----------
local MIC_RATE = 16000
local VOICE_MAX_S = 10
local voice = {}
local B64D = {}
for i = 1, 64 do B64D[B64:byte(i)] = i - 1 end
local function unbase64(s)
  s = s:gsub("[^%w%+/]", "")
  local out, n = {}, #s
  for i = 1, n - 3, 4 do
    local a, b, c, d = s:byte(i, i + 3)
    local v = B64D[a] * 262144 + B64D[b] * 4096 + B64D[c] * 64 + B64D[d]
    out[#out + 1] = string.char(v // 65536, (v // 256) % 256, v % 256)
  end
  local r = n % 4
  if r >= 2 then
    local a, b, c = s:byte(n - r + 1, n)
    local v = B64D[a] * 262144 + B64D[b] * 4096 + (c and B64D[c] * 64 or 0)
    out[#out + 1] = string.char(v // 65536)
    if r == 3 then out[#out + 1] = string.char((v // 256) % 256) end
  end
  return table.concat(out)
end

local inp = nil
local audio_ok2, audio_mod = pcall(require, "audio")
local function open_mic()
  if inp then return true end
  local ok_a, audio_m = pcall(require, "audio")
  if not ok_a then return false end
  local i, e = audio_m.open_input({ sample_rate = MIC_RATE, channels = 1, bits = 16 })
  if not i then print("[foyer] mic open failed: " .. tostring(e)); return false end
  local inf = i:info()
  print(string.format("[foyer] mic %dHz %dch %dbit", inf.sample_rate or 0, inf.channels or 0, inf.bits or 0))
  if inf.bits ~= 16 then i:close(); print("[foyer] mic not 16-bit"); return false end
  MIC_RATE = inf.sample_rate or MIC_RATE
  voice.mic_ch = inf.channels or 1
  inp = i
  return true
end

-- keep the left channel if the mic gives stereo
local function to_mono(pcm)
  if voice.mic_ch == 1 then return pcm end
  local outp, step = {}, 2 * voice.mic_ch
  for i = 1, #pcm - step + 1, step do outp[#outp + 1] = pcm:sub(i, i + 1) end
  return table.concat(outp)
end

local function level(pcm)
  local peak = 0
  for i = 1, #pcm - 1, 32 do
    local lo, hi = pcm:byte(i, i + 1)
    local v = lo + hi * 256
    if v >= 32768 then v = 65536 - v end
    if v > peak then peak = v end
  end
  return math.min(100, peak * 100 // 12000)
end

local function vurl(extra)
  return url("/api/device/voice?" .. extra)
end


local function vurl(extra) return url("/api/device/voice?" .. extra) end

-- returns when done or when Back was pressed (Back stops recording / ignores the reply / stops audio)
local function run_ask()
  go("listen")
  if not open_mic() then
    go("think"); th_l:set("Voice unavailable"); th_sub:set("Please use the kiosk")
    local t = now_s(); while now_s() - t < 3 and not pump(50) do end
    return
  end
  vibrate(60)
  local chunks, t0 = {}, now_s()
  local cancelled = false
  while now_s() - t0 < VOICE_MAX_S do
    local pcm = inp:read(MIC_RATE * 2 * voice.mic_ch // 10) -- 100 ms
    if pcm then pcm = to_mono(pcm); chunks[#chunks + 1] = pcm; set_bars(level(pcm)) end
    if pump(0) then cancelled = true; break end
    if ev.send and now_s() - t0 > 0.6 then break end
    ev.send = false
  end
  pcall(inp.close, inp); inp = nil -- close the mic between turns
  if cancelled then print("[foyer] ask cancelled while listening"); return end
  local raw = table.concat(chunks); chunks = nil
  local secs = #raw / (MIC_RATE * 2)
  print(string.format("[foyer] recorded %.1f s", secs))

  go("think"); th_l:set("Thinking..."); th_sub:set("")
  local sid = string.format("m%d", system.millis())
  local RAW_PART, part = 72000, 0
  for i = 1, #raw, RAW_PART do
    th_l:set("Thinking" .. string.rep(".", part % 3 + 1)); show(thdot, part % 2 == 0)
    if pump(0) then return end
    local st = http({ url = vurl(string.format("rate=%d&sid=%s&part=%d", MIC_RATE, sid, part)), method = "POST",
      timeout_ms = 10000, headers = { ["Content-Type"] = "text/plain" }, body = base64(raw:sub(i, i + RAW_PART - 1)) })
    if st ~= 200 then print("[foyer] voice part failed " .. tostring(st)); raw = nil; break end
    part = part + 1
  end
  if pump(0) then return end
  local res = nil
  if raw then
    raw = nil; collectgarbage()
    local st, body = http({ url = vurl(string.format("rate=%d&sid=%s&part=%d&done=1", MIC_RATE, sid, part)), method = "POST",
      timeout_ms = 30000, headers = { ["Content-Type"] = "text/plain" }, body = "" })
    if st == 200 and body then local dk, r = pcall(json.decode, body); if dk then res = r end end
  end
  if pump(0) then return end -- Back while thinking: ignore the reply
  if type(res) ~= "table" then
    th_l:set("Sorry"); th_sub:set("I couldn't reach Foyer. Please use the kiosk.")
    local t = now_s(); while now_s() - t < 3.5 and not pump(50) do end
    return
  end
  print(string.format("[foyer] heard=%s bytes=%s", tostring(res.heard), tostring(res.bytes)))

  -- ANSWER first: show the text as soon as the server replies
  local heard = type(res.heard) == "string" and res.heard or ""
  ans_q:set(heard ~= "" and ("You asked: " .. heard) or "")
  ans_t:set(type(res.text) == "string" and res.text or "")
  go("answer")
  local total = tonumber(res.bytes) or 0
  show(spk, out ~= nil and total > 0)
  pump(0)

  -- then fetch the whole reply audio (48 KB pieces: the HTTP client caps bodies at 65535).
  -- Pieces download slower than they play, so playing piece by piece would leave gaps; play after.
  local DL, parts, got, play_end = 48000, {}, 0, 0
  local rate = (out and (out:info() or {}).sample_rate) or 16000
  local n = (tonumber(res.chunks) or 0) > 0 and math.ceil(total / DL) or 0
  local t_ans = now_s()
  for k = 0, n - 1 do
    if pump(0) then print("[foyer] audio stopped by Back"); return end
    local st, body = http({ url = SERVER .. string.format("/api/device/voice/audio?sid=%s&i=%d&size=%d&gain=1.3", sid, k, DL),
      method = "GET", timeout_ms = 10000, max_body_bytes = 65535 }, 131072)
    if st ~= 200 or not body then print("[foyer] audio piece " .. k .. " failed " .. tostring(st)); break end
    local pcm = unbase64(body); body = nil
    parts[#parts + 1] = pcm; got = got + #pcm
  end
  print(string.format("[foyer] reply audio %d of %d bytes in %.2f s", got, total, now_s() - t_ans))
  if out and #parts > 0 then
    local SLICE = 8192
    play_end = now_s() + got / (2 * rate)
    for _, pcm in ipairs(parts) do
      local pos = 1
      while pos <= #pcm do
        local piece = pcm:sub(pos, pos + SLICE - 1)
        local wok, wn = pcall(out.write, out, piece)
        wn = (wok and tonumber(wn)) or 0
        pos = pos + (wn > 0 and wn or #piece)
        if pump(0) then print("[foyer] audio stopped by Back"); return end
      end
    end
  end
  parts = nil
  -- the speaker may still be playing from its buffer
  while now_s() < play_end + 0.3 do if pump(50) then return end end
  collectgarbage()
  show(spk, false)
  local t = now_s()
  while now_s() - t < 4 do if pump(50) then return end end
end

-- ---------- main loop ----------
local function step()
  pump(0)
  if ev.back then
    camera_off(); if inp then pcall(inp.close, inp); inp = nil end
    go("home"); return
  end
  if screen == "home" then
    if ev.go_qr then
      prev_qr = nil; last_post = now_s() - FALLBACK_S + 1
      go("qr")
    elseif ev.go_ask then
      local ok_a, e = pcall(run_ask)
      if not ok_a then print("[foyer] ask error: " .. tostring(e)) end
      if inp then pcall(inp.close, inp); inp = nil end
      collectgarbage()
      go("home")
    else
      lvgl.process_events(40)
    end
  elseif screen == "qr" then
    qr_step()
  elseif screen == "result" then
    if now_s() >= result_until then go("home") else lvgl.process_events(50) end
  else
    go("home")
  end
end

while true do
  local sok, serr = pcall(step)
  if not sok then
    print("[foyer] loop error (recovered): " .. tostring(serr))
    camera_off(); collectgarbage(); delay.delay_ms(200)
  end
end
