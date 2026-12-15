import React, { useCallback, useEffect, useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Stack from "@mui/material/Stack";
import Paper from "@mui/material/Paper";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Chip from "@mui/material/Chip";
import Snackbar from "@mui/material/Snackbar";
import Alert from "@mui/material/Alert";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import LinearProgress from "@mui/material/LinearProgress";
import SearchIcon from "@mui/icons-material/Search";
import RefreshIcon from "@mui/icons-material/Refresh";
import AddIcon from "@mui/icons-material/Add";
import CreditCardIcon from "@mui/icons-material/CreditCard";
import DraggableResizablePaper, {
    DIALOG_DRAG_HANDLE,
} from "./dialog/DraggableResizablePaper";
import AssignCardDialog from "./dialog/AssignCardDialog";
import { getPlayerCards, removeCard } from "../api/rfidApi";
import { responseMessage } from "../api/index";
import { emitApiError } from "../api/errorBus";
import { normalizeSearchText } from "./TextUtils";

const CardManagementPage = () => {
    const [rows, setRows] = useState([]);
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(false);
    // { show, cardUid, playerName }
    const [dialog, setDialog] = useState({
        show: false,
        cardUid: "",
        playerName: "",
    });
    const [removeTarget, setRemoveTarget] = useState(null);
    const [removing, setRemoving] = useState(false);
    const [snackbar, setSnackbar] = useState({ open: false, message: "" });

    const loadCards = useCallback(async () => {
        setLoading(true);
        try {
            const res = await getPlayerCards();
            setRows(res?.data?.data || []);
        } catch (error) {
            emitApiError("Không thể tải danh sách thẻ. Vui lòng thử lại.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadCards();
    }, [loadCards]);

    const filteredRows = useMemo(() => {
        const q = normalizeSearchText(search);
        if (!q) return rows;
        return rows.filter(
            (r) =>
                normalizeSearchText(r.playerName).includes(q) ||
                normalizeSearchText(r.cardUid).includes(q)
        );
    }, [rows, search]);

    const openCreateDialog = () =>
        setDialog({ show: true, cardUid: "", playerName: "" });

    const openEditDialog = (row) =>
        setDialog({
            show: true,
            cardUid: row.cardUid || "",
            playerName: row.playerName || "",
        });

    const closeDialog = () =>
        setDialog((prev) => ({ ...prev, show: false }));

    const handleAssigned = (saved) => {
        closeDialog();
        setSnackbar({
            open: true,
            message: `Đã gán thẻ [${saved?.cardUid || ""}] cho ${saved?.playerName || ""}`,
        });
        loadCards();
    };

    const handleConfirmRemove = async () => {
        if (!removeTarget) return;
        setRemoving(true);
        try {
            const res = await removeCard(removeTarget.playerName);
            if (res?.data?.success) {
                setSnackbar({
                    open: true,
                    message: `Đã gỡ thẻ của ${removeTarget.playerName}`,
                });
                setRemoveTarget(null);
                loadCards();
            } else {
                emitApiError(res?.data?.errorMessage || "Không thể gỡ thẻ. Vui lòng thử lại.");
            }
        } catch (error) {
            emitApiError(
                responseMessage(
                    error?.response?.data,
                    "Không thể gỡ thẻ. Vui lòng thử lại."
                )
            );
        } finally {
            setRemoving(false);
        }
    };

    return (
        <Box sx={{ p: { xs: 1, sm: 2 } }}>
            <Typography variant="h5" fontWeight={700} gutterBottom>
                Quản lý thẻ RFID
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Chạm thẻ vào đầu đọc USB khi hộp thoại gán thẻ đang mở để tự động điền mã.
                Nhân viên quầy có thể gán thẻ cho người chơi mới ngay khi quẹt thẻ chưa gán ở Trang chủ.
            </Typography>

            <Stack
                direction={{ xs: "column", sm: "row" }}
                spacing={1}
                sx={{ mb: 1.5, alignItems: { sm: "center" } }}
            >
                <TextField
                    size="small"
                    placeholder="Tìm theo tên hoặc mã thẻ..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    sx={{ flex: 1, minWidth: 220 }}
                    slotProps={{
                        input: {
                            startAdornment: (
                                <InputAdornment position="start">
                                    <SearchIcon fontSize="small" />
                                </InputAdornment>
                            ),
                        },
                    }}
                />
                <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                    <IconButton onClick={loadCards} aria-label="Tải lại" title="Tải lại">
                        <RefreshIcon />
                    </IconButton>
                    <Button
                        variant="contained"
                        size="small"
                        startIcon={<AddIcon />}
                        onClick={openCreateDialog}
                        disableElevation
                        sx={{ borderRadius: 1.5, fontWeight: 600 }}
                    >
                        Thêm người chơi & gán thẻ
                    </Button>
                </Stack>
            </Stack>

            <Paper variant="outlined">
                {loading && <LinearProgress />}
                <TableContainer sx={{ maxWidth: "100%", overflowX: "auto" }}>
                    <Table size="small" sx={{ minWidth: 520 }}>
                        <TableHead>
                            <TableRow>
                                <TableCell>Người chơi</TableCell>
                                <TableCell>Mã thẻ (UID)</TableCell>
                                <TableCell align="right">Thao tác</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {filteredRows.map((row) => (
                                <TableRow key={row.playerId || row.playerName} hover>
                                    <TableCell>{row.playerName}</TableCell>
                                    <TableCell>
                                        {row.cardUid ? (
                                            <Chip
                                                icon={<CreditCardIcon fontSize="small" />}
                                                label={row.cardUid}
                                                size="small"
                                                variant="outlined"
                                                sx={{ fontFamily: "monospace", fontWeight: 600 }}
                                            />
                                        ) : (
                                            <Typography variant="caption" color="text.secondary">
                                                Chưa gán
                                            </Typography>
                                        )}
                                    </TableCell>
                                    <TableCell align="right">
                                        <Stack
                                            direction="row"
                                            spacing={1}
                                            justifyContent="flex-end"
                                            flexWrap="wrap"
                                        >
                                            <Button
                                                size="small"
                                                variant="outlined"
                                                onClick={() => openEditDialog(row)}
                                            >
                                                {row.cardUid ? "Đổi thẻ" : "Gán thẻ"}
                                            </Button>
                                            <Button
                                                size="small"
                                                variant="outlined"
                                                color="error"
                                                disabled={!row.cardUid}
                                                onClick={() => setRemoveTarget(row)}
                                            >
                                                Gỡ thẻ
                                            </Button>
                                        </Stack>
                                    </TableCell>
                                </TableRow>
                            ))}
                            {!loading && filteredRows.length === 0 && (
                                <TableRow>
                                    <TableCell colSpan={3} align="center">
                                        <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                                            {rows.length === 0
                                                ? "Chưa có người chơi nào."
                                                : "Không tìm thấy người chơi phù hợp."}
                                        </Typography>
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </TableContainer>
            </Paper>

            <AssignCardDialog
                show={dialog.show}
                cardUid={dialog.cardUid}
                allowScan
                initialPlayerName={dialog.playerName}
                onClose={closeDialog}
                onAssigned={handleAssigned}
            />

            <Dialog
                open={removeTarget != null}
                onClose={(event, reason) => {
                    if (reason === "backdropClick" || removing) return;
                    setRemoveTarget(null);
                }}
                maxWidth="xs"
                fullWidth
                PaperComponent={DraggableResizablePaper}
                PaperProps={{ sx: { borderRadius: 2.5 } }}
            >
                <DialogTitle className={DIALOG_DRAG_HANDLE} sx={{ cursor: "move" }}>
                    Gỡ thẻ RFID
                </DialogTitle>
                <DialogContent>
                    <Typography variant="body2">
                        Gỡ thẻ [{removeTarget?.cardUid}] khỏi người chơi{" "}
                        <strong>{removeTarget?.playerName}</strong>? Người chơi vẫn giữ nguyên
                        trong hệ thống.
                    </Typography>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2, gap: 1 }}>
                    <Button
                        variant="outlined"
                        color="inherit"
                        onClick={() => setRemoveTarget(null)}
                        disabled={removing}
                    >
                        Huỷ
                    </Button>
                    <Button
                        variant="contained"
                        color="error"
                        onClick={handleConfirmRemove}
                        disabled={removing}
                        disableElevation
                    >
                        {removing ? "Đang xử lý..." : "Gỡ thẻ"}
                    </Button>
                </DialogActions>
            </Dialog>

            <Snackbar
                open={snackbar.open}
                autoHideDuration={2500}
                anchorOrigin={{ vertical: "top", horizontal: "center" }}
                onClose={(_, reason) => {
                    if (reason === "clickaway") return;
                    setSnackbar((prev) => ({ ...prev, open: false }));
                }}
            >
                <Alert
                    severity="success"
                    variant="filled"
                    onClose={() => setSnackbar((prev) => ({ ...prev, open: false }))}
                    sx={{ width: "100%" }}
                >
                    {snackbar.message}
                </Alert>
            </Snackbar>
        </Box>
    );
};

export default CardManagementPage;
