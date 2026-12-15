# RFID Card Swipe Check-in — Hardware Selection, Setup & Usage Guide

Applies to: **Badminton Court Management** (Spring Boot backend + React/MUI frontend) with the
RFID swipe check-in feature (Home page scan, `player.card_uid`, Card management page `/cards`).
Document version: 15 December 2026. Hardware prices are reference ranges collected in December
2026 — always confirm stock and price with the seller before ordering.

---

## Contents

1. [What the system expects](#1-what-the-system-expects)
2. [Choose the hardware](#2-choose-the-hardware)
3. [Where to buy in Vietnam](#3-where-to-buy-in-vietnam)
4. [Physical setup and counter PC configuration](#4-physical-setup-and-counter-pc-configuration)
5. [System integration and deployment](#5-system-integration-and-deployment)
6. [How to use it (staff guide)](#6-how-to-use-it-staff-guide)
7. [Acceptance test and troubleshooting](#7-acceptance-test-and-troubleshooting)
8. [Quick reference (API, SQL, settings)](#8-quick-reference-api-sql-settings)

---

## 1. What the system expects

The application listens for a **USB RFID reader in HID "keyboard-wedge" mode**:

- When a card is swiped/tapped, the reader behaves like a keyboard: it types the card's UID and
  then presses **Enter**.
- No driver or SDK is required — the OS sees a keyboard.
- The Home page captures that fast keystroke sequence on the browser window and sends the UID to
  `POST /court-mana/checkinByCard`.
- The backend finds the player linked to the UID (`player.card_uid`) and checks them into the
  current session (same effect as adding a player manually with **advance = 0**); the frontend
  then adds the `Tiền sân` service and plays a confirmation beep.

If the reader requires a proprietary driver, an SDK, a mobile app, Bluetooth pairing, or does not
send Enter after the UID, **do not buy it** — it will not work with the browser flow.

---

## 2. Choose the hardware

### 2.1 Reader requirements checklist

| Requirement | Must have? | Why / notes |
|---|---|---|
| USB port, appears as keyboard / HID (keyboard wedge) | Must | No driver, works in Chrome/Edge without installation |
| Outputs UID then `Enter` / newline | Must | The system triggers on `Enter` |
| Outputs UID as plain text (decimal 10 digits or HEX) | Must | Stored in `player.card_uid` as `VARCHAR(64)`, normalized to upper-case, trimmed |
| Reads 125 kHz EM4100 cards **or** 13.56 MHz Mifare cards | Must | Must match the cards you buy |
| Built-in buzzer + LED | Recommended | Physical confirmation that the card was read (independent of browser sound) |
| Plug-and-play, no button to press | Recommended | Faster at the counter, no focus loss |
| Cable 1.2–2 m, or use a USB extension | Recommended | Depends on counter layout |
| Waterproof / dust-resistant enclosure (IP54 or better) | Optional | Counter environment |

> Note on speed: the system accepts keys arriving within **80 ms** of each other (configurable in
> `useRfidScanner.js`). Standard USB readers type at 10–40 ms per character, so most models pass.
> Avoid readers configured with a long suffix/prefix or slow output; ask the seller for a live test.

### 2.2 Recommended options

| Option | Reader | Card | Feasibility | Cost (reference) | Notes |
|---|---|---|---|---|---|
| **A — 125 kHz EM4100 USB HID (recommended)** | USB 125 kHz RFID reader, keyboard-wedge, 10-digit output | 125 kHz EM4100 keyfob (ABS, water-resistant) or PVC card | Very high (9.5/10) | Reader ~105,000–240,000 VND; cards ~3,500–6,000 VND each | Cheapest and most robust; best for regulars/members. Buy spare cards. |
| B — 13.56 MHz Mifare USB HID | USB 13.56 MHz reader with barcode/keyboard output (must support keyboard mode) | 13.56 MHz Mifare 1K card/keyfob | High (8.5/10) | Reader ~150,000–300,000 VND; cards ~8,000–20,000 VND | More secure card standard; confirm HID keyboard output and Enter suffix before buying. |
| C — 2D QR/barcode desktop scanner | USB 2D barcode scanner (keyboard-wedge mode) | Printed QR/barcode, laminated | High, higher cost | Scanner ~790,000–2,350,000 VND; printing/laminating extra | Only if you prefer phone-QR or printed codes; printed labels may glare and wear out faster than keyfobs. |
| D — Phone-scans-a-poster-QR | No reader | Static QR poster | Medium (needs auth/anti-fraud work) | ~50,000–100,000 VND printing | Not implemented in the current system; out of scope for this guide. |

**Recommendation:** start with **Option A** (one USB 125 kHz EM4100 reader + a pack of keyfobs).
It is the lowest-cost, most reliable setup for counter staff and needs no software installation.
If most of your members already own 13.56 MHz Mifare cards (e.g., from another venue flow), use
Option B instead — the integration is identical.

### 2.3 Cards

- Buy **pre-programmed** cards/keyfobs (each has a unique UID). You can attach them to a key ring.
- Prefer **ABS keyfob / waterproof** versions over thin PVC cards for players who keep them in a
  pocket or bag.
- Buy **at least 20% spare** cards for new players and replacements.
- Record nothing on the card except its UID; the player link lives in the database.

### 2.4 Bill of materials (starter kit)

| Item | Qty | Unit price (reference) | Subtotal (reference) |
|---|---|---|---|
| USB 125 kHz RFID HID reader (with buzzer/LED) | 1 | 105,000–240,000 VND | 105,000–240,000 VND |
| EM4100 keyfobs / cards | 20–50 | 3,500–6,000 VND | 70,000–300,000 VND |
| USB extension cable 1–3 m (if reader is far from PC) | 1 | 20,000–50,000 VND | 20,000–50,000 VND |
| Optional: small USB speaker (if counter PC audio is weak) | 1 | 100,000–250,000 VND | 100,000–250,000 VND |
| **Total (typical, without optional speaker)** | | | **~200,000–600,000 VND** |

---

## 3. Where to buy in Vietnam

Prices and stock vary; call/Zalo the shop first and ask for the exact model, invoice, and return
policy.

### 3.1 Specialists (RFID readers & cards)

| Supplier | Website | Best for | Notes |
|---|---|---|---|
| Điện Tử Tuyết Nga (TP.HCM) | dientutuyetnga.com | USB RFID 125 kHz readers (e.g., JT308 class) | Reader ~100,000–130,000 VND; ask for "đầu đọc thẻ từ cổng USB, xuất dạng bàn phím (HID), có phím Enter" |
| Thế Giới IC | thegioiic.com | 125 kHz / 13.56 MHz USB readers & modules | ~115,000–150,000 VND depending on model |
| LinhkienX | linhkienx.com | 125 kHz / 13.56 MHz USB readers | Check HID mode before ordering |
| Tân Hưng Hà | tanhungha.com.vn | Wholesale blank RFID cards & ABS keyfobs | ~3,500–5,000 VND/card when buying in packs |

### 3.2 General electronics / barcode shops (also for Option C)

| Supplier | Website | Best for | Notes |
|---|---|---|---|
| META.vn | meta.vn | 2D desktop barcode scanners (Shangchen, Zebra, Honeywell) | Physical store in District 10, HCMC; good for hands-on test |
| Tân Phát | tanphat.com.vn | Barcode/RFID hardware, branded scanners (Zebra, Newland, iData) | Invoice + warranty |
| Thế Giới Mã Vạch | thegioimavach.com | Barcode scanners and accessories | Confirm keyboard-wedge output |
| Điện máy XANH | dienmayxanh.com | Handheld/desktop 2D scanners (~790,000–1,490,000 VND) | Easy exchange/return |
| Lazada / Shopee (official stores) | lazada.vn / shopee.vn | Cheapest 125 kHz USB readers | Check seller rating and return policy; model names vary |

### 3.3 What to ask the seller (copy this message)

> "Tôi cần **đầu đọc thẻ RFID cổng USB hoạt động như bàn phím (USB HID keyboard wedge)**, cắm là
> dùng không cần cài driver. Khi quẹt thẻ, đầu đọc tự gõ mã UID (dạng số thập phân 10 chữ số hoặc
> HEX) rồi tự gửi phím **Enter**. Tần số 125kHz (EM4100) hoặc 13.56MHz (Mifare) — báo giá cả đầu đọc
> và phôi thẻ/keyfob đi kèm. Có bảo hành và cho test quẹt vào Notepad trước khi mua không?"

### 3.4 Unboxing / delivery check

1. Reader has a USB-A (or USB-C) plug and no separate power supply.
2. Plug it in: the computer recognizes a keyboard (no driver prompt).
3. Open Notepad, swipe one card: you should see the UID characters followed by a new line.
4. All cards read consistently (test 3–5 cards).
5. Buzzer beeps and LED flashes on each read.

If any of these fail, return/exchange immediately.

---

## 4. Physical setup and counter PC configuration

### 4.1 Counter PC requirements

- Windows 10/11 (or macOS) with a modern browser: **Chrome or Edge** recommended.
- Network access to the backend API (`REACT_APP_API_BASE_URL` configured in the frontend build).
- Working speakers (the browser plays beeps for success / duplicate / error).
- Staff account with role **Coordinator**, **Administrator**, or **Root** (Home page access).
- Card management page `/cards` requires **Administrator** or **Root**.

### 4.2 Connect the reader

1. Plug the reader into a **USB port directly on the PC** (avoid unpowered hubs).
2. If the cable is too short, use a **USB extension cable**; avoid long passive extensions over 3 m.
3. Place the reader on the counter, away from metal plates and away from other RFID readers
   (metal and proximity can reduce read range).
4. Route the cable so players cannot trip on it; a small stand or double-sided tape helps.

### 4.3 Operating system settings

1. **Keyboard layout:** set the input language to **English (US)** for the counter PC. Reader
   keystrokes are interpreted through the keyboard layout.
2. **Turn off Vietnamese input method (Unikey / EVKey / Windows Vietnamese IME)** while scanning.
   In Vietnamese typing mode, letter combinations can change (e.g., `aw` → `ă`), corrupting the UID.
   If staff need Vietnamese typing elsewhere, switch input to ENG (or use the tray icon) before
   scanning.
3. **Disable sleep / screen saver** on the counter PC so the check-in page stays open.
4. Optional: set the browser to open the app URL in **kiosk/full-screen** mode
   (`chrome.exe --kiosk "https://<your-domain>/<base-path>"`), and disable browser auto-update
   prompts during opening hours.

### 4.4 Test the reader before opening the app

1. Open **Notepad**.
2. Swipe a card.
3. Expected result: the UID appears (e.g., `0008451290` or `A1B2C3D4`) followed by Enter/new line.
4. Swipe two different cards: the UIDs must differ.
5. If the output has a prefix/suffix or no Enter, configure the reader using its manual/config
   barcodes (usually included in the box) to keyboard-wedge mode with an Enter suffix.

### 4.5 Browser page placement

1. Open the app, log in, and stay on **Trang chủ** (Home page).
2. Make sure **no dialog is open** (Service dialog, Pay confirm, Rent dialog, etc.). Scanning is
   intentionally disabled while any dialog is open.
3. Do **not** leave the cursor inside a text box (e.g., "Tên người chơi"). The scanner ignores
   keystrokes typed into inputs/selects/textareas so normal typing is not disturbed. Click an empty
   area of the page after typing.
4. The player panel shows a status row: **"Quẹt thẻ RFID để check-in"** with a speaker icon to
   toggle sound. If it shows the last scan result instead, the scanner is still ready — the next
   swipe replaces it.

---

## 5. System integration and deployment

### 5.1 Backend release (database migration)

The feature adds `player.card_uid` via Liquibase changeset `040`
(`src/main/resources/db/changelog/player-card.sql`). Liquibase is enabled in all backend profiles
(`application-dev.properties`, `application-qa.properties`, `application-prod.properties`), so the
column is created automatically when the new backend build starts.

If you deploy a WAR to Tomcat, replace the WAR and restart Tomcat; watch the startup log for
Liquibase applying changeset `040`. Verify on the database:

```sql
SHOW COLUMNS FROM player LIKE 'card_uid';
-- Expected: card_uid | varchar(64) | YES | | NULL |

SHOW INDEX FROM player WHERE Key_name = 'uk_player_card_uid';
-- Expected: one row, Non_unique = 0, Column_name = card_uid
```

If a database already has the `card_uid` column (manual setup), Liquibase will report a checksum
or "column exists" error — in that case confirm the column/index exist and mark the changeset
accordingly, or apply the SQL below manually:

```sql
ALTER TABLE `player`
    ADD COLUMN `card_uid` VARCHAR(64) DEFAULT NULL,
    ADD UNIQUE INDEX `uk_player_card_uid` (`card_uid`);
```

No new environment variables or configuration keys are required.

### 5.2 How the integration works

```
[USB RFID reader]
   │  types UID + Enter (keydown events)
   ▼
[Browser — Home page]
   │  useRfidScanner: buffers keys with gap <= 80 ms, min length 4, ends on Enter
   │  ignores: input/textarea/select/contentEditable, modifiers, auto-repeat
   │  ignores the same UID again within 3 s (double tap)
   ▼
POST /court-mana/checkinByCard  { cardUid }
   │
   ▼
[Backend — CorePlayerCardService.checkInByCard]
   │  normalize UID (trim + upper-case)
   │  findByCardUid(uid)
   │  active session (create if none)
   │  check available_player(session, player, leave_time IS NULL)
   ▼
Response { success, data: { status, playerName, avaId, checkedInAt, message }, errorMessage }
   │
   ├─ CHECKED_IN ────────────► add player to panel + POST addServiceToPlayer "Tiền sân"
   │                           + success beep + green snackbar
   ├─ ALREADY_CHECKED_IN ────► warning beep + warning snackbar (no duplicate row)
   ├─ CARD_NOT_ASSIGNED ─────► error beep + "Gán thẻ RFID" dialog
   │                           → POST /court-mana/assignCard → retry check-in automatically
   └─ SESSION_ERROR / error ─► error beep + error popup
```

**Endpoints (backend controller `PlayerCardController`, base `/court-mana`)**

| Method & path | Body / params | Purpose |
|---|---|---|
| `POST /court-mana/checkinByCard` | `{ "cardUid": "A1B2C3D4" }` | Resolve card → player and check in to current session |
| `POST /court-mana/assignCard` | `{ "playerName": "An", "cardUid": "A1B2C3D4", "replaceExisting": false }` | Create/link a player with the card |
| `POST /court-mana/removeCard` | `{ "playerName": "An" }` | Unlink card from player (player record stays) |
| `GET /court-mana/getPlayerCards?keyword=` | — | List players with their card UIDs (search by name/UID) |

**Check-in statuses**

| `data.status` | HTTP | Meaning | UI behaviour |
|---|---|---|---|
| `CHECKED_IN` | 200 | Player was added to current session | Player appears in the left panel; `Tiền sân` service added; success beep + snackbar |
| `ALREADY_CHECKED_IN` | 200 | Player is still active in the session (waiting or on a court) | Warning beep + snackbar; nothing duplicated |
| `CARD_NOT_ASSIGNED` | 200 (`success=false`) | UID not linked to any player | Error beep + Assign Card dialog; after linking, check-in retries automatically |
| `SESSION_ERROR` | 200 (`success=false`) | No active session could be found/created | Error beep + popup message |

**Permissions**

- `/court-mana/**` (Home page check-in, assign/remove from the unknown-card dialog): `ROOT`,
  `ADMINISTRATOR`, `COORDINATOR`.
- Frontend route `/cards` ("Quản lý thẻ" in the **Admin** menu): `Root`, `Administrator`.

### 5.3 Data rules

- Card UID is normalized to **trimmed upper-case** on both frontend and backend; stored as
  `VARCHAR(64)`, unique across all players.
- One player can hold at most **one** card; one card belongs to **one** player.
- A player created implicitly by linking a card is a normal player in `player` — it appears in the
  Card page; the same name is reused when the player returns (player names are unique).
- "Gỡ thẻ" (remove card) only clears `card_uid`; the player and their session/billing history remain.
- Swipe check-in adds the player to the current session with **advance = 0** (no `Trả trước`
  dialog). Staff can add advance/services later from the player's Service dialog as usual.
- There is no separate check-in log table; the active `available_player` row (`leave_time IS NULL`)
  is the check-in state.

### 5.4 Sound & scanner behaviour (reference)

| Behaviour | Value | Where |
|---|---|---|
| Max gap between UID keys | 80 ms | `useRfidScanner` (`maxInterKeyMs`) |
| Minimum UID length | 4 characters | `useRfidScanner` (`minLength`) |
| Same-UID dedupe in browser | 3 seconds | `HomePage.js` |
| Scanner active | Only when no dialog is open on Home page | `HomePage.js` (`rfidEnabled`) |
| Ignored key sources | `input`, `textarea`, `select`, `contentEditable`, modifiers, auto-repeat | `useRfidScanner` |
| Mute preference storage | `localStorage["rfid_checkin_sound_muted"]` | `rfidSound.js` |
| Sounds | Web Audio beeps (success 2 high, duplicate 2 low, error 1 low) | `rfidSound.js` |

> The reader's own buzzer beeps **on every read**, before the browser knows the result. The browser
> beep communicates the business result (success / duplicate / error). Both are independent.

---

## 6. How to use it (staff guide)

### 6.1 First-time: link cards to players

**Administrator / Root only**

1. Open the **Admin → Quản lý thẻ** page (`/#/cards`).
2. Option 1 — new/existing player: click **"Thêm người chơi & gán thẻ"**. In the dialog, swipe
   the new card into the **"Mã thẻ RFID (UID)"** field (or type it), select an existing player or
   type a new name, then click **"Gán thẻ"**.
   - If you picked a player who already has a different card, tick **"Thay thế thẻ hiện tại"**
     before saving.
3. Option 2 — assign from the table: find the player with the search box, click **"Gán thẻ"** or
   **"Đổi thẻ"**, swipe the card (or type the UID), and save.
4. To unlink a card, click **"Gỡ thẻ"** and confirm.

Tip: while a dialog is open, the scanner fills the UID field automatically **as long as the cursor
is not inside another text field** — the "Tên người chơi" box can be focused for typing names; for
the UID, simply swipe while focus is outside inputs.

### 6.2 Daily check-in at the Home page

1. Staff keeps the **Trang chủ** (Home) page open. The player panel shows
   **"Quẹt thẻ RFID để check-in"**.
2. The player taps their card on the reader.
3. Outcomes:

| Outcome | What you see / hear | What to do |
|---|---|---|
| Check-in success | Player name added to the left panel with `Tiền sân` service; 2 high beeps; green snackbar **"Check-in: <name>"** | Continue — drag the player onto a court when ready |
| Already checked in | 2 low beeps; warning snackbar **"Người chơi <name> đã check-in trong phiên này."** | No action — the player is already in the session or playing on a court |
| Unknown card | 1 low beep; dialog **"Gán thẻ RFID"** opens with the UID | Enter/select the player name → **"Gán thẻ & Check-in"**; check-in completes automatically |
| Card owned by another player | Inline error in the dialog | Check the card; use "Đổi thẻ" on the Card page if the card changed hands |
| Network/server error | 1 low beep + error popup | Check PC network / backend; swipe again |

4. Players who aren't in the current session are not added again until they check out (pay/cancel)
   — after checkout, swiping the card the next session checks them in again.

### 6.3 Sound toggle

The speaker icon at the top of the player panel toggles browser beeps on/off. The choice is saved
in the browser (`localStorage`) and survives page reloads on that counter PC. Turning sound back on
plays a short test beep.

### 6.4 Common situations

| Situation | Action |
|---|---|
| Player lost their card | Card page → **"Gỡ thẻ"** on the old card → **"Gán thẻ"** with the new card |
| One card needs to go to another player | Card page → **"Gỡ thẻ"** on the current owner → assign the card to the new player (or tick "Thay thế thẻ hiện tại" if linking to a player who has an old card) |
| Player checked in by mistake | Open the player's Service dialog on Home page and cancel/delete them from the session as usual |
| Scanner accidentally adds a player twice from one tap | Browser dedupes the same UID for 3 s; if a second tap after 3 s happens, backend answers "already checked in" and nothing is duplicated |
| Staff wants to type names manually | Use the player panel input as before — the scanner ignores keys typed in input fields |

---

## 7. Acceptance test and troubleshooting

### 7.1 Acceptance checklist (run before go-live)

| # | Step | Expected |
|---|---|---|
| 1 | Plug reader into counter PC, open Notepad, swipe a card | UID + new line typed; PC sees reader as keyboard |
| 2 | Start backend with the new build; check DB | `player.card_uid` column + unique index exist |
| 3 | Login as Root/Admin → **Admin → Quản lý thẻ** → assign a card to a test player | Row shows the UID (monospace chip) |
| 4 | Open Home page, swipe the test card | Player appears in the left panel with `Tiền sân`; success beep + snackbar |
| 5 | Swipe the same card again | Warning beep + "đã check-in" message; no duplicate player |
| 6 | Assign that test player to a court, swipe again | Warning "đã check-in"; court assignment untouched |
| 7 | Swipe an unassigned card | Dialog opens with the UID; link to a new name → check-in completes |
| 8 | On Card page: change card (tick replace), then remove card | Old card becomes "unknown" on Home page; player row shows "Chưa gán" |
| 9 | Type a player name in the Home player-panel input | Normal typing works; no RFID action triggered |
| 10 | Open any dialog on Home page and swipe a card | Nothing happens (scanner paused) |
| 11 | Toggle speaker icon, reload the page | Mute state persists; success beep plays when unmuted |

### 7.2 Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Swipe does nothing in the browser (works in Notepad) | Cursor is inside a text input, or a dialog is open | Click empty area / close the dialog (press Esc) and swipe again |
| UID is corrupted or has unexpected Vietnamese characters | Vietnamese IME (Unikey/EVKey) active, or non-US keyboard layout | Switch input method to English (US) before scanning |
| Reader types only part of the UID | Keys arrive slower than 80 ms (busy USB hub, long cable) | Use a direct USB port/short cable; or raise `maxInterKeyMs` in `useRfidScanner.js` (e.g., 120–150) and rebuild the frontend |
| Reader beeps but nothing appears in Notepad | Reader in wrong mode (e.g., serial/CDC or proprietary) | Reconfigure using the included config barcodes/manual to HID keyboard mode with Enter suffix; otherwise return it |
| Message "Thẻ [...] chưa được gán cho người chơi nào." | UID not linked | Assign on `/cards` or in the dialog that opens |
| "Thẻ [...] đã gán cho người chơi X." | Card currently belongs to another player | Remove the card from X first on `/cards`, then assign |
| "Người chơi ... đã có thẻ [...]. Chọn \"Thay thế thẻ hiện tại\"..." | Player already has another card | Tick **"Thay thế thẻ hiện tại"** or remove the old card first |
| Error 401/403 | Session expired or account has role `PLAYER` | Log in again; use an account with Coordinator/Administrator/Root role |
| Backend error on startup: column `card_uid` already exists | Database was altered manually before Liquibase ran | Verify the column/index manually; reconcile the Liquibase checksum/changeSet `040` |
| No beep sound | Sound muted, counter PC speakers off, or browser tab never clicked (AudioContext suspended) | Click the speaker icon to unmute; click anywhere on the page once after opening; check system volume |
| Same card reads two different UID formats (decimal vs hex) | Reader configured in decimal on one PC and hex on another | Keep one reader/format per venue, or assign cards only from the format that matches the reader in use |

---

## 8. Quick reference (API, SQL, settings)

### 8.1 cURL examples

```bash
# Check in by card
curl -X POST "https://<host>/<context>/court-mana/checkinByCard" \
  -H "Authorization: Bearer <JWT>" -H "Content-Type: application/json" \
  -d '{"cardUid":"A1B2C3D4"}'

# Assign a new card to a player (creates the player if missing)
curl -X POST "https://<host>/<context>/court-mana/assignCard" \
  -H "Authorization: Bearer <JWT>" -H "Content-Type: application/json" \
  -d '{"playerName":"Nguyễn Văn An","cardUid":"A1B2C3D4","replaceExisting":false}'

# Remove a card from a player
curl -X POST "https://<host>/<context>/court-mana/removeCard" \
  -H "Authorization: Bearer <JWT>" -H "Content-Type: application/json" \
  -d '{"playerName":"Nguyễn Văn An"}'

# List players with cards (optional keyword filter)
curl "https://<host>/<context>/court-mana/getPlayerCards?keyword=an" \
  -H "Authorization: Bearer <JWT>"
```

### 8.2 Example responses

```json
// CHECKED_IN
{
  "success": true,
  "data": {
    "status": "CHECKED_IN",
    "cardUid": "A1B2C3D4",
    "playerId": 12,
    "playerName": "Nguyễn Văn An",
    "avaId": 88,
    "checkedInAt": "2026-12-15T05:30:00Z",
    "message": "Check-in thành công: Nguyễn Văn An"
  },
  "errorMessage": null,
  "errorCode": 0
}

// ALREADY_CHECKED_IN
{
  "success": true,
  "data": {
    "status": "ALREADY_CHECKED_IN",
    "cardUid": "A1B2C3D4",
    "playerId": 12,
    "playerName": "Nguyễn Văn An",
    "avaId": 88,
    "checkedInAt": "2026-12-15T05:31:00Z",
    "message": "Người chơi Nguyễn Văn An đã check-in trong phiên này."
  },
  "errorMessage": null,
  "errorCode": 0
}

// CARD_NOT_ASSIGNED (HTTP 200, success = false)
{
  "success": false,
  "data": {
    "status": "CARD_NOT_ASSIGNED",
    "cardUid": "ZZZZ9999",
    "playerId": null,
    "playerName": null,
    "avaId": null,
    "checkedInAt": null,
    "message": "Thẻ [ZZZZ9999] chưa được gán cho người chơi nào."
  },
  "errorMessage": "Thẻ [ZZZZ9999] chưa được gán cho người chơi nào.",
  "errorCode": 400
}
```

### 8.3 Source files involved

| Layer | File |
|---|---|
| Migration | `BadmintonCourtManagement/src/main/resources/db/changelog/player-card.sql` (changeset `040`) |
| Entity / repository | `entity/Player.java`, `repository/UserRepository.java` |
| Service / controller | `core/player/CorePlayerCardService.java`, `controller/PlayerCardController.java` |
| Backend tests | `src/test/java/com/badminton/core/player/CorePlayerCardServiceTest.java` |
| Frontend scanner / sound | `bad-court-mana-ui/src/page/rfid/useRfidScanner.js`, `rfidSound.js` |
| Frontend UI | `page/HomePage.js`, `page/dragNdrop/PlayerArea.js`, `page/dialog/AssignCardDialog.jsx`, `page/CardManagementPage.js` |
| Frontend API | `src/api/rfidApi.js` |
| Frontend test | `src/page/rfid/useRfidScanner.test.js` |

---

*End of guide. Companion printable HTML: `docs/rfid-hardware-guide.html`.*
