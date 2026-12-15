import React, { useCallback, useEffect, useState } from "react";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import Checkbox from "@mui/material/Checkbox";
import Autocomplete from "@mui/material/Autocomplete";
import CreditCardIcon from "@mui/icons-material/CreditCard";
import DraggableResizablePaper, { DIALOG_DRAG_HANDLE } from "./DraggableResizablePaper";
import { assignCard, getPlayerCards } from "../../api/rfidApi";
import { responseMessage } from "../../api/index";
import { useRfidScanner } from "../rfid/useRfidScanner";

/**
 * Link an RFID card UID to a player (existing or newly created).
 *
 * Used in two flows:
 *  - Home page: an unassigned card was swiped (cardUid fixed, allowScan=false);
 *    onAssigned then retries the check-in.
 *  - Card management page: allowScan=true so a card can be scanned into the UID
 *    field (or typed manually).
 */
const AssignCardDialog = ({
    show,
    cardUid,
    allowScan = false,
    initialPlayerName = "",
    onClose,
    onAssigned,
}) => {
    const [uid, setUid] = useState("");
    const [playerName, setPlayerName] = useState("");
    const [replaceExisting, setReplaceExisting] = useState(false);
    const [players, setPlayers] = useState([]);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        if (!show) return;
        setUid((cardUid || "").trim().toUpperCase());
        setPlayerName(initialPlayerName || "");
        setReplaceExisting(false);
        setError("");
        setSubmitting(false);
        let cancelled = false;
        getPlayerCards()
            .then((res) => {
                if (!cancelled) setPlayers(res?.data?.data || []);
            })
            .catch(() => {
                if (!cancelled) setPlayers([]);
            });
        return () => {
            cancelled = true;
        };
    }, [show, cardUid, initialPlayerName]);

    const handleCardScanned = useCallback((scannedUid) => {
        setUid(scannedUid.trim().toUpperCase());
        setError("");
    }, []);

    useRfidScanner(handleCardScanned, {
        enabled: show && allowScan && !submitting,
    });

    const trimmedUid = uid.trim().toUpperCase();
    const trimmedName = playerName.trim();
    const selectedPlayer = players.find(
        (p) => (p.playerName || "").toLowerCase() === trimmedName.toLowerCase()
    );
    const currentCard =
        selectedPlayer && selectedPlayer.cardUid && selectedPlayer.cardUid !== trimmedUid
            ? selectedPlayer.cardUid
            : null;

    const handleSubmit = async () => {
        setError("");
        if (!trimmedUid) {
            setError("Vui lòng quẹt thẻ RFID hoặc nhập mã thẻ.");
            return;
        }
        if (!trimmedName) {
            setError("Vui lòng nhập tên người chơi.");
            return;
        }
        if (currentCard && !replaceExisting) {
            setError(
                `Người chơi ${trimmedName} đã có thẻ [${currentCard}]. Tích "Thay thế thẻ hiện tại" để đổi thẻ.`
            );
            return;
        }

        setSubmitting(true);
        try {
            const res = await assignCard({
                playerName: trimmedName,
                cardUid: trimmedUid,
                replaceExisting: Boolean(currentCard && replaceExisting),
            });
            const result = res?.data;
            if (result?.success && result?.data) {
                onAssigned?.(result.data);
            } else {
                setError(result?.errorMessage || "Không thể gán thẻ. Vui lòng thử lại.");
            }
        } catch (err) {
            setError(
                responseMessage(
                    err?.response?.data,
                    "Không thể gán thẻ. Vui lòng thử lại."
                )
            );
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Dialog
            open={show}
            onClose={(event, reason) => {
                if (reason === "backdropClick" || submitting) return;
                onClose?.();
            }}
            maxWidth="sm"
            fullWidth
            PaperComponent={DraggableResizablePaper}
            PaperProps={{ sx: { borderRadius: 2.5 } }}
        >
            <DialogTitle
                className={DIALOG_DRAG_HANDLE}
                sx={{ pb: 0.5, display: "flex", alignItems: "center", gap: 1, cursor: "move" }}
            >
                <CreditCardIcon fontSize="small" color="primary" />
                <span>Gán thẻ RFID</span>
            </DialogTitle>

            <DialogContent sx={{ pt: 1.5 }}>
                {allowScan ? (
                    <TextField
                        fullWidth
                        size="small"
                        label="Mã thẻ RFID (UID)"
                        placeholder="Chạm thẻ vào đầu đọc hoặc nhập tay..."
                        value={uid}
                        onChange={(e) => {
                            setUid(e.target.value);
                            setError("");
                        }}
                        helperText="Chạm thẻ vào đầu đọc USB để tự động điền mã thẻ."
                        sx={{ mb: 2 }}
                        slotProps={{
                            htmlInput: { style: { fontFamily: "monospace", textTransform: "uppercase" } },
                        }}
                    />
                ) : (
                    <Box sx={{ mb: 2 }}>
                        <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 0.5 }}>
                            Mã thẻ vừa quẹt
                        </Typography>
                        <Chip
                            icon={<CreditCardIcon fontSize="small" />}
                            label={trimmedUid || "—"}
                            color="primary"
                            variant="outlined"
                            sx={{ fontFamily: "monospace", fontWeight: 700 }}
                        />
                    </Box>
                )}

                <Autocomplete
                    freeSolo
                    size="small"
                    options={players}
                    value={playerName}
                    inputValue={playerName}
                    onInputChange={(_, value) => {
                        setPlayerName(value);
                        setReplaceExisting(false);
                        setError("");
                    }}
                    getOptionLabel={(option) =>
                        typeof option === "string" ? option : option?.playerName || ""
                    }
                    filterOptions={(options, state) => {
                        const q = state.inputValue.trim().toLowerCase();
                        if (!q) return options;
                        return options.filter((o) =>
                            (o.playerName || "").toLowerCase().includes(q)
                        );
                    }}
                    noOptionsText="Không tìm thấy người chơi — nhập tên để tạo mới"
                    renderOption={(props, option) => (
                        <Box component="li" {...props} key={option.playerId}>
                            <Box sx={{ display: "flex", flexDirection: "column" }}>
                                <Typography variant="body2">{option.playerName}</Typography>
                                <Typography variant="caption" color="text.secondary">
                                    {option.cardUid ? `Thẻ hiện tại: ${option.cardUid}` : "Chưa gán thẻ"}
                                </Typography>
                            </Box>
                        </Box>
                    )}
                    renderInput={(params) => (
                        <TextField
                            {...params}
                            label="Tên người chơi"
                            autoFocus={!allowScan}
                            helperText="Chọn người chơi có sẵn hoặc nhập tên mới để tạo."
                        />
                    )}
                />

                {currentCard && (
                    <Box
                        sx={{
                            mt: 1.5,
                            p: 1.25,
                            borderRadius: 1.5,
                            bgcolor: "warning.50",
                            border: 1,
                            borderColor: "warning.light",
                        }}
                    >
                        <Typography variant="body2" color="warning.dark" fontWeight={600}>
                            Người chơi {trimmedName} đã có thẻ [{currentCard}]
                        </Typography>
                        <FormControlLabel
                            control={
                                <Checkbox
                                    size="small"
                                    checked={replaceExisting}
                                    onChange={(e) => {
                                        setReplaceExisting(e.target.checked);
                                        setError("");
                                    }}
                                />
                            }
                            label={
                                <Typography variant="body2">Thay thế thẻ hiện tại</Typography>
                            }
                            sx={{ mt: 0.25 }}
                        />
                    </Box>
                )}

                {error && (
                    <Typography variant="body2" color="error" sx={{ mt: 1.5, fontWeight: 500 }}>
                        {error}
                    </Typography>
                )}
            </DialogContent>

            <DialogActions sx={{ px: 3, pb: 2, pt: 0.5, gap: 1 }}>
                <Button variant="outlined" color="inherit" onClick={onClose} disabled={submitting}>
                    Huỷ
                </Button>
                <Button
                    variant="contained"
                    color="primary"
                    onClick={handleSubmit}
                    disabled={submitting}
                    disableElevation
                    sx={{ borderRadius: 1.5, fontWeight: 700 }}
                >
                    {submitting ? "Đang lưu..." : allowScan ? "Gán thẻ" : "Gán thẻ & Check-in"}
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default AssignCardDialog;
