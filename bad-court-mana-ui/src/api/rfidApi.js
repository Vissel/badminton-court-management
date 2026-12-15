import api from "./index";

// RFID card endpoints (PlayerCardController, mapped under /court-mana so the
// coordinator role can use them from the Home page).
// Business outcomes of checkinByCard arrive as HTTP 200 with { success, data:
// { status, ... }, errorMessage } — callers read data.status and drive their own
// beep/snackbar, so the generic error toast is suppressed here.
export const checkinByCard = (cardUid) =>
    api.post("/court-mana/checkinByCard", { cardUid }, { skipErrorToast: true });

export const assignCard = ({ playerName, cardUid, replaceExisting }) =>
    api.post(
        "/court-mana/assignCard",
        { playerName, cardUid, replaceExisting: Boolean(replaceExisting) },
        { skipErrorToast: true }
    );

export const removeCard = (playerName) =>
    api.post("/court-mana/removeCard", { playerName }, { skipErrorToast: true });

export const getPlayerCards = (keyword) =>
    api.get("/court-mana/getPlayerCards", {
        params: keyword ? { keyword } : {},
    });
