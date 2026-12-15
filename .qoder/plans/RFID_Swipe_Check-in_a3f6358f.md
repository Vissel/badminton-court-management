# RFID Card Swipe Check-in (Home Page)

## Summary

A USB RFID reader (HID / keyboard-wedge: types UID fast, then Enter) plugged into the counter PC lets staff check players into the current session by swiping a card on the Home page.

- **Home page**: a window-level keydown hook captures the UID; `POST /court-mana/checkinByCard` resolves card -> player and auto-adds the player to the active session with `advance = 0` (same effect as the manual "Bỏ qua" path). The FE then adds the `Tiền sân` service exactly like manual add, plays a Web Audio beep, and shows a snackbar. No `AdvancePaymentDialog`.
- **Outcomes**: `CHECKED_IN` (added + Tiền sân + success beep), `ALREADY_CHECKED_IN` (warning beep + snackbar, no change), `CARD_NOT_ASSIGNED` (error beep + link-card dialog), error/network (error beep + existing `emitApiError`).
- **Unknown card**: `AssignCardDialog` shows the UID, lets staff pick/type a player name (existing or new), assigns the card, then immediately retries check-in.
- **Card Management page** (`/cards`, Admin menu, Root/Administrator): list players with their card UID, search, assign/change/remove card, scan-or-type UID in the dialog.
- **Sound toggle** (localStorage-persisted) and a compact "RFID sẵn sàng" status row in the player panel.

Confirmed decisions: swipe auto check-in with no advance dialog; dedicated Card page in the menu (plus unknown-card dialog on Home page).

---

## Backend (BadmintonCourtManagement)

### 1. Database migration
- New `src/main/resources/db/changelog/player-card.sql`:
  ```sql
  ALTER TABLE `player`
      ADD COLUMN `card_uid` VARCHAR(64) NULL,
      ADD UNIQUE INDEX `uk_player_card_uid` (`card_uid`);
  ```
  (MySQL unique index allows multiple `NULL`s; unassigned players stay valid.)
- Register changeset `id="040"` in `src/main/resources/db/changelog/db.changelog-master.xml`.

### 2. Entity / repository
- `src/main/java/com/badminton/entity/Player.java`: add
  `@Column(name = "card_uid", unique = true, length = 64) private String cardUid;`
- `src/main/java/com/badminton/repository/UserRepository.java`: add
  - `Optional<Player> findByCardUid(String cardUid);`
  - `boolean existsByCardUidAndPlayerIdNot(String cardUid, int playerId);`

### 3. New service `src/main/java/com/badminton/core/player/CorePlayerCardService.java`
Follow `CourtServicesService` / `CoreAvailablePlayerService` style (`@Autowired` repositories, `@Transactional`). Normalize every card UID as `trim().toUpperCase(Locale.ROOT)`; blank UID/name is rejected inside the service.

- `CardCheckinResult checkInByCard(String rawUid)` (`@Transactional`):
  1. `findByCardUid(uid)` -> missing -> `status = CARD_NOT_ASSIGNED`.
  2. Active session: `coreSession.findListCurrentSession()`; if empty, call `coreSession.checkAndCreateNewSession()` and re-read; still empty -> error status `SESSION_ERROR`.
  3. Reuse `availablePlayerRepository.findAllBySessionAndPlayerAndLeaveTimeIsNull(session, player)` (existing query, PESSIMISTIC_READ). Non-empty -> `status = ALREADY_CHECKED_IN` with existing `avaId` (covers players on a court too, since their row still has `leave_time = null`).
  4. Else `new AvailablePlayer(player, session)` (advance 0, no services) and save -> `status = CHECKED_IN` with `playerId`, `playerName`, `avaId`, `cardUid`, `checkedInAt = coreSession.getUTCPlus7Instant()`.
- `PlayerCardDTO assignCard(String playerName, String cardUid, boolean replaceExisting)` (`@Transactional`):
  - Existing player lookup via `userRepository.findAllByPlayerName(name)`; create `new Player(name, name)` when absent.
  - If `findByCardUid(uid)` belongs to a different player -> error `"Thẻ [uid] đã gán cho người chơi [other]"`.
  - If target player already has a different non-blank card and `!replaceExisting` -> error `"Người chơi [name] đã có thẻ [oldUid]"`; with `replaceExisting` overwrite.
  - Save and return `{ playerId, playerName, cardUid }`.
- `void removeCard(String playerName)` (`@Transactional`): find player by name, set `cardUid = null`, save; unknown player -> error.
- `List<PlayerCardDTO> getPlayerCards(String keyword)`: all `userRepository.findAll()` mapped to `{ playerId, playerName, cardUid }`, sorted by name, optional case-insensitive keyword filter.
- New DTO/request records under `model/dto/player/` and `requestmodel/`:
  - `CardCheckinResult(status, cardUid, playerId, playerName, avaId, checkedInAt, message)`
  - `PlayerCardDTO(playerId, playerName, cardUid)`
  - `CheckinByCardRequest(cardUid)`, `AssignCardRequest(playerName, cardUid, replaceExisting)`, `RemoveCardRequest(playerName)`.

### 4. New controller `src/main/java/com/badminton/controller/PlayerCardController.java`
`@RestController @RequestMapping("/court-mana")` — `/court-mana/**` already allows ROOT, ADMINISTRATOR, COORDINATOR in `SecurityConfig`, which HomePage needs (and the Card page reuses the same API).

- `POST /court-mana/checkinByCard` body `CheckinByCardRequest` -> `ResponseEntity<Result<CardCheckinResult>>`; business outcomes are returned with HTTP 200 and `data.status` set; `success` is true for `CHECKED_IN`/`ALREADY_CHECKED_IN`, false with `errorMessage` for `CARD_NOT_ASSIGNED`/`SESSION_ERROR`. No generic exception toast needed.
- `POST /court-mana/assignCard` body `AssignCardRequest` -> `ResponseConvertor.convert(Result<PlayerCardDTO>)` (errors -> 400 with `errorMessage` shown inline in the dialog).
- `POST /court-mana/removeCard` body `RemoveCardRequest` -> `ResponseConvertor.convert(Result<Boolean>)`.
- `GET /court-mana/getPlayerCards?keyword=` -> `ResponseConvertor.convert(Result<List<PlayerCardDTO>>)`.

---

## Frontend (bad-court-mana-ui)

### 1. Scanner hook + sounds
- New `src/page/rfid/useRfidScanner.js`: window `keydown` listener; buffer characters when inter-key gap `<= 80ms` (configurable `maxInterKeyMs`), finalize on `Enter` when buffer length `>= minLength` (default 4); ignore modifier keys, `e.repeat`, and events whose target is `input`/`textarea`/`select`/`contentEditable`; `enabled` option; callback kept fresh via ref so the listener is not re-attached on every render.
- New `src/page/rfid/rfidSound.js`: Web Audio beeps (`playSuccessSound` two ascending tones, `playDuplicateSound` two lower tones, `playErrorSound` low sawtooth), `isRfidSoundMuted()` / `setRfidSoundMuted(bool)` backed by `localStorage["rfid_checkin_sound_muted"]`; no-op when `AudioContext` is unavailable/muted.

### 2. API helpers `src/api/rfidApi.js`
Following `billApi.js` conventions:
- `checkinByCard(cardUid)` -> `api.post("/court-mana/checkinByCard", { cardUid }, { skipErrorToast: true })`
- `assignCard({ playerName, cardUid, replaceExisting })` -> `api.post("/court-mana/assignCard", payload, { skipErrorToast: true })`
- `removeCard(playerName)` -> `api.post("/court-mana/removeCard", { playerName }, { skipErrorToast: true })`
- `getPlayerCards(keyword)` -> `api.get("/court-mana/getPlayerCards", { params: keyword ? { keyword } : {} })`

### 3. Home page integration (`src/page/HomePage.js`)
- New state: `rfidStatus` (`{ tone: "idle"|"success"|"warning"|"error", message }`), `rfidSnackbar` (`{ open, severity, message }`), `soundMuted`, `unassignedCardUid` (null when dialog closed); `isRfidBusyRef` and `recentScanRef` (`{ uid, time }`, 3s same-UID dedupe) to prevent overlapping scans.
- Keep a ref of `costInPerson` updated in an effect (same pattern as existing `ballOptionsRef`/`servicesRef`) so the scanned callback is never stale.
- `handleCardScanned(rawUid)`:
  - `uid = rawUid.trim().toUpperCase()`; skip if empty/busy/recent duplicate.
  - Call `checkinByCard(uid)`; read `result = res?.data`.
  - `result.data.status === "CHECKED_IN"`:
    - if `!availablePlayers`-independent update: `setAvailablePlayers(prev => prev.includes(name) ? prev : [...prev, name])`;
    - add Tiền sân exactly like the manual skip path: `handleDropService(name, VN_COST_IN_PERSON, costInPersonRef.current, formatVND(costInPersonRef.current))`;
    - `playSuccessSound()`, success snackbar `Check-in: {name}`, set `rfidStatus`.
  - `ALREADY_CHECKED_IN`: `playDuplicateSound()`, warning snackbar `Người chơi {name} đã check-in trong phiên này.`, set status (no list mutation — the player may be on a court and not in the available panel).
  - `CARD_NOT_ASSIGNED`: `playErrorSound()`, set `unassignedCardUid(uid)` (opens dialog).
  - anything else: `playErrorSound()`, `emitApiError(result?.errorMessage || ...)`.
- `useRfidScanner(handleCardScanned, { enabled: rfidEnabled })` where `rfidEnabled` is true only when no dialog is open: `!showDialog && !showAdvanceDialog && !showPayConfirmDialog && !showRentDialog && !showGameDialog && !showShuttleDialog && !showCancelConfirmDialog && !showFinishConfirm && receiptBillId == null && !unassignedCardUid`.
- Sound toggle: `handleToggleSound` flips state, persists via `setRfidSoundMuted`, plays a short confirmation beep when turning on.
- Separate `<Snackbar><Alert severity={rfidSnackbar.severity}>` for check-in feedback (do not reuse the pay-success snackbar).
- Render `AssignCardDialog` for `unassignedCardUid`: `onAssigned` closes the dialog and calls `handleCardScanned(uid)` so the same flow completes the check-in.
- Pass `rfidStatus`, `soundMuted`, `onToggleSound` to `PlayerArea`.

### 4. Player panel indicator (`src/page/dragNdrop/PlayerArea.js`)
- Add optional props `rfidStatus`, `soundMuted`, `onToggleSound`; render a compact row under the header: `NfcIcon`/text `Quẹt thẻ RFID để check-in` or the last status message (colored for success/warning/error via Chip or Typography) and an `IconButton` toggling `VolumeUpIcon`/`VolumeOffIcon` with tooltip `Tắt âm thanh` / `Bật âm thanh`. Keep existing add/search UI unchanged.

### 5. New dialog `src/page/dialog/AssignCardDialog.jsx`
MUI Dialog (matches `AdvancePaymentDialog`/`ServiceDialog` structure). Props: `open`, `cardUid`, `allowScan` (true from the Card page), `onClose`, `onAssigned`.
- Shows UID in a monospace Chip (when provided); if `allowScan`, a `TextField` for the UID + `useRfidScanner` (enabled while open and no text input focused) fills it; manual typing always allowed. From Home page the UID is fixed from the swipe.
- Player name: MUI `Autocomplete` (`freeSolo`) loaded from `getPlayerCards()` on open; shows each option's name and `Chưa gán thẻ` / current UID as secondary text.
- If the chosen existing player already has a different card, show the current card and a `Thay thế thẻ hiện tại` checkbox -> `replaceExisting: true`; otherwise `false`.
- Submit calls `assignCard`; on success call `onAssigned(saved)` (with `{ playerName, cardUid }`); on error show inline error from `responseMessage(error.response?.data, fallback)` (or `res.data.errorMessage`); disable buttons while submitting. Vietnamese labels: "Gán thẻ RFID", "Mã thẻ", "Tên người chơi", "Gán thẻ" / "Gán thẻ & Check-in", "Huỷ".

### 6. New page `src/page/CardManagementPage.js`, route and menu
- Route in `src/App.js`: `/cards` wrapped in `<ProtectedRoute roles={["Root", "Administrator"]}>`.
- Menu in `src/Header.js` Admin children: `{ label: "Quản lý thẻ", path: "/cards", icon: CreditCardIcon }`.
- Page (pattern like `ProductPage`/`SuperAdminPage`):
  - Title "Quản lý thẻ RFID" + caption "Chạm thẻ vào đầu đọc USB khi hộp thoại gán thẻ đang mở để tự động điền mã."
  - Toolbar: search `TextField` (normalized with `normalizeSearchText` from `TextUtils`), refresh `IconButton`, button "Thêm người chơi & gán thẻ" (opens `AssignCardDialog` with empty UID, `allowScan`).
  - `Paper` + `TableContainer` (min-width ~520 for small screens) columns: `Người chơi`, `Mã thẻ (UID)` (monospace, "Chưa gán" when null), `Thao tác`: "Gán thẻ"/"Đổi thẻ" (opens dialog prefilled with player name + current UID, `allowScan`) and "Gỡ thẻ" (confirm dialog then `removeCard`).
  - Load rows with `getPlayerCards()` on mount and after each mutation; success Snackbar; errors via `emitApiError`.

---

## Tests and Verification

### Backend tests
New `src/test/java/com/badminton/core/player/CorePlayerCardServiceTest.java` (Mockito, like `CoreCatalogSyncServiceTest`) covering:
- `checkInByCard`: unknown UID -> `CARD_NOT_ASSIGNED` (no save); linked player not in session -> creates `AvailablePlayer` and returns `CHECKED_IN`; player already active in session -> `ALREADY_CHECKED_IN` (no save); UID normalized (lowercase input finds uppercase-stored card).
- `assignCard`: new player created with card; existing player assigned; card owned by other player -> error; existing player with a different card and `replaceExisting=false` -> error; `replaceExisting=true` overwrites.
- `removeCard`: clears `cardUid`; unknown player -> error.

### Frontend tests
New `src/page/rfid/useRfidScanner.test.js` (`@testing-library/react` renderHook or a tiny harness component): fast key sequence + `Enter` calls `onScan` once with UID; slow typing or events from an `<input>` do not fire; `enabled=false` ignores scans; shorter than `minLength` ignored; repeat events ignored.

### Manual check (run app + type UID quickly + Enter as a scanner simulation)
1. Home page: swipe known, not-in-session card -> player appears in panel with `Tiền sân` line, success beep + snackbar.
2. Same card again -> warning beep + "đã check-in" snackbar, no duplicate row.
3. Unknown UID -> link dialog opens, assign to new name -> check-in completes automatically; card appears in `/cards`.
4. `/cards`: assign to existing player, replace card with checkbox, remove card; verify `/home` reverts to unknown-card behavior.
5. Typing a player name in the PlayerArea input or using dialogs does not trigger RFID handling; sound toggle persists across reload.

---

## Assumptions
- Reader is a USB HID keyboard-wedge device emitting UID + Enter; hardware buzzer behavior is independent and untouched.
- No separate check-in log table: an active `available_player` row (`leave_time IS NULL`) is the check-in state; a second swipe is "already checked in" (also true while the player is on a court).
- Swipe check-in mirrors manual add minus the advance dialog: `advanceAmount = 0`, and the FE adds the `Tiền sân` service through the existing `handleDropService`/`saveServiceToPlayer`.
- Card page route is Root/Administrator; its API stays under `/court-mana/**` so the Home page coordinator flow works for unknown-card linking.
