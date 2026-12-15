import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { DndProvider } from "react-dnd";
import { HTML5Backend } from "react-dnd-html5-backend";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import Select from "@mui/material/Select";
import MenuItem from "@mui/material/MenuItem";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import Snackbar from "@mui/material/Snackbar";
import Alert from "@mui/material/Alert";

import "../App.css";
import api, { responseMessage } from "../api/index";
import { emitApiError } from "../api/errorBus";
import { checkStockItem } from "../api/inventoryApi";

import DraggableService from "./dragNdrop/DraggableService";
import Court from "./dragNdrop/Court";
import PlayerArea from "./dragNdrop/PlayerArea";
import ServiceDialog from "./dialog/ServiceDialog";
import GameDialog from "./dialog/GameDialog";
import ShuttleBallDialog from "./dialog/ShuttleBallDialog";
import CancelConfirm from "./dialog/CancelConfirm";
import PayConfirm from "./dialog/PayConfirm";
import AdvancePaymentDialog from "./dialog/AdvancePaymentDialog";
import RentByTimeDialog from "./dialog/RentByTimeDialog";
import RentFinishConfirm from "./dialog/RentFinishConfirm";
import ReceiptPrintDialog from "./dialog/ReceiptPrintDialog";
import AssignCardDialog from "./dialog/AssignCardDialog";
import { VN_CURRENCY, formatVND } from "./MoneyUtils";
import { checkinByCard } from "../api/rfidApi";
import { useRfidScanner } from "./rfid/useRfidScanner";
import {
  isRfidSoundMuted,
  setRfidSoundMuted,
  playSuccessSound,
  playDuplicateSound,
  playErrorSound,
} from "./rfid/rfidSound";

const RENT_BY_TIME_PREFIX = "Thuê theo giờ "
const VN_COST_IN_PERSON = "Tiền sân";
export const TYPE = {
  PAY: "PAY",
  CANCEL: "CANCEL",
};
export const ADVANCE_SERVICE_NAME = "Trả trước";

/**
 * ISO-8601 string for the current wall clock, carrying Vietnam local digits in UTC
 * fields (the backend's "wall clock kept as UTC" convention). Same as the rent dialogs.
 */
const nowWallClockISO = () => {
  const now = new Date();
  const d = new Date();
  d.setUTCHours(now.getHours(), now.getMinutes(), 0, 0);
  return d.toISOString();
};
/* HomePage */
function HomePage() {
  const [activeCourts, setActiveCourts] = useState([]);

  const [activeTab, setActiveTab] = useState(0);
  const COURTS_PER_TAB = 8;

  const courtNumber = (court) => parseInt(court.courtName.replace("Sân ", ""), 10);

  const tabCourts = useMemo(() => {
    const start = activeTab * COURTS_PER_TAB;
    return [...activeCourts]
      .sort((a, b) => courtNumber(a) - courtNumber(b))
      .slice(start, start + COURTS_PER_TAB);
  }, [activeCourts, activeTab]);

  const tabRightColumn = useMemo(() => {
    const half = Math.ceil(tabCourts.length / 2);
    return tabCourts
      .filter((_, i) => i < half)
      .map((c) => ({ courtId: c.courtId, courtName: c.courtName }));
  }, [tabCourts]);

  const tabLeftColumn = useMemo(() => {
    const half = Math.ceil(tabCourts.length / 2);
    return tabCourts
      .filter((_, i) => i >= half)
      .map((c) => ({ courtId: c.courtId, courtName: c.courtName }));
  }, [tabCourts]);

  const totalTabs = Math.max(1, Math.ceil(activeCourts.length / COURTS_PER_TAB));

  const [courts, setCourts] = useState({});

  // shuttle_ball selection
  const [selectedBall, setSelectedBall] = useState(0);
  const ballOptionsRef = useRef([]);
  const [ballOptions, setBallOptions] = useState([]);
  const [selectedBallVO, setSelectedBallVO] = useState("");
  const [services, setServices] = useState([]);
  // Latest service options: the react-dnd drop targets keep the handler captured
  // when the player was mounted, so reading the state directly can be stale.
  const servicesRef = useRef([]);
  useEffect(() => {
    servicesRef.current = services;
  }, [services]);
  const [costInPerson, setCostInPerson] = useState();
  const [rentByTime, setRentByTime] = useState();
  const [availablePlayers, setAvailablePlayers] = useState([]);
  const [newPlayer, setNewPlayer] = useState("");
  const scrollRef = useRef(null);
  // const [courts, setCourts] = useState();

  const [showGameDialog, setShowGameDialog] = useState(false);
  const [gameDialogData, setGameDialogData] = useState();
  const [showCancelConfirmDialog, setShowCancelConfirmDialog] = useState(false);
  const [cancelCourtId, setCancelCourtId] = useState("");
  const [showPayConfirmDialog, setShowPayConfirmDialog] = useState(false);
  const [payConfirmData, setPayConfirmData] = useState(null);
  const [paySuccess, setPaySuccess] = useState(false);
  const [paySuccessMsg, setPaySuccessMsg] = useState("");
  // Bill just issued at checkout — opened in the receipt print dialog.
  const [receiptBillId, setReceiptBillId] = useState(null);
  const [dialogHideActions, setDialogHideActions] = useState(false);
  const [showAdvanceDialog, setShowAdvanceDialog] = useState(false);
  const [pendingPlayerName, setPendingPlayerName] = useState(null);

  // Rent by time state
  const [showRentDialog, setShowRentDialog] = useState(false);
  const [rentCourtId, setRentCourtId] = useState(null);
  const [rentCourtName, setRentCourtName] = useState(null);
  const [rentEditMode, setRentEditMode] = useState(false);
  const [rentInitialData, setRentInitialData] = useState(null);
  const [rentPlayerName, setRentPlayerName] = useState("");
  const [rentalInfoMap, setRentalInfoMap] = useState({}); // courtId -> rental info
  const [showFinishConfirm, setShowFinishConfirm] = useState(false);
  const [finishRentCourtId, setFinishRentCourtId] = useState(null);

  // RFID card swipe check-in
  const [rfidStatus, setRfidStatus] = useState({
    tone: "idle",
    message: "Quẹt thẻ RFID để check-in",
  });
  const [rfidSnackbar, setRfidSnackbar] = useState({
    open: false,
    severity: "success",
    message: "",
  });
  const [soundMuted, setSoundMuted] = useState(() => isRfidSoundMuted());
  // UID of an unknown card waiting to be linked to a player (AssignCardDialog)
  const [unassignedCardUid, setUnassignedCardUid] = useState(null);
  const isRfidBusyRef = useRef(false);
  const recentScanRef = useRef({ uid: "", time: 0 });
  const costInPersonRef = useRef(costInPerson);
  useEffect(() => {
    costInPersonRef.current = costInPerson;
  }, [costInPerson]);

  const responseSuccess = (response) => {
    return response != null && response.status === 200 && response.data != null;
  };
  const responseDataTrue = (response) => {
    if (!responseSuccess(response)) return false;
    const result = response.data;
    // Support both a raw boolean payload and the { success, data } envelope format.
    if (result === true) return true;
    return result?.success === true && result?.data === true;
  };

  const getCurrentBall = () => {
    return ballOptionsRef.current[selectedBall];
  };
  //
  const handleSelectedBall = (index) => {
    const ballChangeOption = ballOptions[index];
    api.post(`/court-mana/changeSelectedBall`, {
      shuttleName: ballChangeOption.shuttleName,
      shuttleCost: ballChangeOption.cost,
      selected: true,
    }).catch(() => { });
    setSelectedBall(index);
    setSelectedBallVO(ballChangeOption);
  };
  // Get shuttleCost
  const removePlayerFromCourtApi = (playerName, courtId, areaKey) => {
    const courtPayload = {
      courtId: courtId,
      courtAreas: [
        {
          area: areaKey,
          playerInArea: {
            playerName: playerName,
          },
        },
      ],
    };
    api.post(`/court-mana/removePlayerFromCourt`, courtPayload).catch((error) => {
      console.error(`Error while onDropPlayerBack - ${playerName}, ${courtId}, ${areaKey}, ${error} `);
    });
    setCourts((prev) => {
      const updated = { ...prev };
      for (const id in updated) {
        for (const key in updated[id]) {
          if (updated[id][key] === playerName) updated[id][key] = null;
        }
      }
      return updated;
    });
    setAvailablePlayerBack(playerName);
  };

  const onDropPlayerOntoCourt = useCallback(
    (playerName, courtId, areaKey, fromCourtId, fromArea) => {
      const currentBall = ballOptionsRef.current[selectedBall];
      if (currentBall === null) return;

      // 1. If the player was already in another court → remove first
      if (fromCourtId != null && fromArea != null) {
        console.info(
          `Moving player from court ${fromCourtId}-${fromArea} to another court.`
        );
        removePlayerFromCourtApi(playerName, fromCourtId, fromArea);
      }

      // 2. api to add player to court area
      console.info(
        `Calling post api to add player:${playerName} to court:${courtId}-${areaKey}, selectedBallValue ${ballOptions[selectedBall]}`
      );
      const ball = currentBall.shuttleName;
      const cost = currentBall.cost;
      const gameDTO = {
        playerName: playerName,
        court: {
          courtId: courtId,
          courtName: "",
          courtAreas: [
            {
              area: areaKey,
              playerInArea: {},
            },
          ],
        }
      };

      api.post(`/court-mana/addPlayerToCourt`, gameDTO).catch((error) => {
        console.error(`Error adding player ${playerName} to court ${courtId}-${areaKey}`, error);
      });
      setCourts((prev) => {
        const updated = { ...prev };
        for (const id in updated) {
          for (const key in updated[id]) {
            if (updated[id][key] === playerName) updated[id][key] = null;
          }
        }
        updated[courtId][areaKey] = playerName;
        return updated;
      });
      setAvailablePlayers((prev) => prev.filter((p) => p !== playerName));
    },
    [ballOptions, selectedBall]
  );

  const setAvailablePlayerBack = (playerName) => {
    if (!availablePlayers.includes(playerName)) {
      // 2) add back to available list — ALWAYS return a NEW array reference
      setAvailablePlayers((prev) => {
        if (prev.includes(playerName)) {
          // force a new array so React re-renders and react-dnd unhides the item
          return [...prev];
        }
        return [...prev, playerName];
      });
    }
  };

  const occupied = () => { };
  const onDropPlayerBack = (playerName, courtId, areaKey) => {
    console.log(availablePlayers);
    removePlayerFromCourtApi(playerName, courtId, areaKey);
  };

  const onAddPlayer = async (name) => {
    // Show advance payment dialog first, then call API after user responds
    setPendingPlayerName(name);
    setShowAdvanceDialog(true);
  };

  const handleAdvanceConfirm = async (playerName, advanceAmount) => {
    setShowAdvanceDialog(false);
    try {
      await api.post("/court-mana/addPlayer", {
        playerName: playerName,
        advanceAmount: advanceAmount,
      });
      console.log("Adding new player successfully.");
      setAvailablePlayers((prev) => [...prev, playerName]);
      // Add Tiền sân service
      handleDropService(playerName, VN_COST_IN_PERSON, costInPerson, formatVND(costInPerson));
      // If advance > 0, add "Trả trước" to the local service map (backend already added it)
      if (advanceAmount > 0) {
        setPlayerServiceMap((prev) => {
          const existing = prev[playerName] || [];
          return {
            ...prev,
            [playerName]: [
              ...existing,
              {
                serviceName: ADVANCE_SERVICE_NAME,
                cost: advanceAmount,
                costFormat: formatVND(advanceAmount),
              },
            ],
          };
        });
      }
    } catch (error) {
      console.error("Error while adding player to available session.");
      emitApiError("Có lỗi khi thêm người chơi. Refresh lại trang này!");
    }
  };

  const handleAdvanceSkip = async (playerName) => {
    setShowAdvanceDialog(false);
    try {
      await api.post("/court-mana/addPlayer", {
        playerName: playerName,
        advanceAmount: 0,
      });
      console.log("Adding new player successfully (no advance).");
      setAvailablePlayers((prev) => [...prev, playerName]);
      // Add Tiền sân service
      handleDropService(playerName, VN_COST_IN_PERSON, costInPerson, formatVND(costInPerson));
    } catch (error) {
      console.error("Error while adding player to available session.");
      emitApiError("Có lỗi khi thêm người chơi. Refresh lại trang này!");
    }
  };

  const handleUpdatePlayerName = async (oldName, newName) => {
    try {
      const res = await api.post("/court-mana/updatePlayerName", {
        currName: oldName,
        newName: newName,
      });

      if (responseSuccess(res)) {
        // Update available players list
        setAvailablePlayers((prev) =>
          prev.map((player) => player === oldName ? newName : player)
        );

        // Update player service map
        setPlayerServiceMap((prev) => {
          const updated = { ...prev };
          if (updated[oldName]) {
            updated[newName] = updated[oldName];
            delete updated[oldName];
          }
          return updated;
        });

        // Update courts if player is on a court
        setCourts((prev) => {
          const updated = { ...prev };
          for (const courtId in updated) {
            for (const area in updated[courtId]) {
              if (updated[courtId][area] === oldName) {
                updated[courtId][area] = newName;
              }
            }
          }
          return updated;
        });

        // Update selected player if it's the renamed player
        if (selectedPlayer === oldName) {
          setSelectedPlayer(newName);
        }

        return true;
      }
      return false;
    } catch (error) {
      console.error("Error updating player name:", error);
      emitApiError("Có lỗi khi đổi tên người chơi. Vui lòng thử lại!");
      return false;
    }
  };

  // ── Rent by time handlers ──────────────────────────────────────────────
  const handleRentByTime = (courtId) => {
    const court = activeCourts.find((c) => c.courtId === courtId);

    const autoPlayer = findPlayerNameFromCourt(courtId);
    setRentCourtId(courtId);
    setRentCourtName(court?.courtName || courtId);
    setRentEditMode(false);
    setRentInitialData(null);
    setRentPlayerName(autoPlayer);
    setShowRentDialog(true);
  };

  const handleRentConfirm = async (rentData) => {
    try {
      const areaKey = findPlayerNameFromCourt(rentCourtId);
      let res;

      if (rentData.editMode) {
        // Update existing rental
        const rental = rentalInfoMap[rentCourtId];
        res = await api.post(`/court-mana/updateRentByTime?rentId=${rental.id}`, {
          courtId: rentCourtId,
          playerName: rentData.playerName,
          courtArea: areaKey,
          numTime: rentData.numTime || 1,
          shuttleBalls: rentData.shuttleBalls || [],
          startTime: rentData.startTime,
          endTime: rentData.endTime,
          costPerHour: rentData.fee
        }, { skipErrorToast: true });
      } else {
        // Create new rental
        res = await api.post("/court-mana/applyRentByTime", {
          courtId: rentCourtId,
          playerName: rentData.playerName,
          courtArea: areaKey,
          numTime: rentData.numTime || 1,
          shuttleBalls: rentData.shuttleBalls || [],
          startTime: rentData.startTime,
          endTime: rentData.endTime,
          costPerHour: rentData.fee
        }, { skipErrorToast: true });
      }

      if (responseSuccess(res)) {
        setShowRentDialog(false);
        // Update rental info for this court
        setRentalInfoMap((prev) => ({
          ...prev,
          [rentCourtId]: res.data,
        }));
      }
    } catch (error) {
      console.error("Error applying rent by time:", error);
      const data = error.response?.data;
      const msg = responseMessage(data, "");
      const isPlayerNotInSession =
        error.response?.status === 400 &&
        /player not found in active session/i.test(msg);
      if (isPlayerNotInSession) {
        emitApiError(
          "Người chơi chưa có trong phiên hoạt động. Vui lòng thêm người chơi vào sân trước khi thuê theo giờ!"
        );
      } else if (msg) {
        emitApiError(msg);
      } else {
        emitApiError("Có lỗi khi thuê sân theo giờ. Vui lòng thử lại!");
      }
    }
  };
  // drop player back to available players area
  const removePlayerFromCourt = (rentResponse) => {
    const court = courts[rentResponse.courtId];
    const area = Object.keys(court).find((key) => court[key] != null);

    removePlayerFromCourtApi(rentResponse.playerName, rentCourtId, area);
  }

  // Step 1: Button click just opens the confirm dialog
  const handleFinishRent = (courtId) => {
    setFinishRentCourtId(courtId);
    setShowFinishConfirm(true);
  };

  // Step 2: Actual API call happens after user confirms in the dialog
  const handleConfirmFinishRent = async ({ courtFee, shuttleList, endTime, numTime }) => {
    const rental = rentalInfoMap[finishRentCourtId];
    if (!rental) return;
    try {
      // Single billable player: whoever is on the court now, else the renter on the rental.
      const playerName = findPlayerNameFromCourt(finishRentCourtId) || rental.playerName;
      // Same List<ShuttleBallDTO> shape as applyRentByTime: the dialog keeps the
      // quantities under cost/quantity, the DTO expects shuttleCost/ballQuantity.
      const shuttleBalls = (shuttleList || [])
        .filter((s) => s.quantity > 0)
        .map((s) => ({
          shuttleName: s.shuttleName,
          shuttleCost: s.cost,
          ballQuantity: s.quantity,
        }));
      const payload = {
        rentId: rental.id,
        courtId: finishRentCourtId,
        playerName,
        endedTime: endTime,
        numTime,
        actualFee: courtFee,
        shuttleBalls,
      };
      const res = await api.post("/court-mana/endRentByTime", payload);
      if (responseSuccess(res)) {
        setRentalInfoMap((prev) => {
          const next = { ...prev };
          delete next[finishRentCourtId];
          return next;
        });
        removePlayerFromCourt(res.data);
        setServiceToPlayer(res.data.playerName, RENT_BY_TIME_PREFIX + res.data.courtName, res.data.fee, formatVND(res.data.fee));
      }
    } catch (error) {
      console.error("Error finishing rent:", error);
      emitApiError("Có lỗi khi kết thúc thuê sân. Vui lòng thử lại!");
    } finally {
      setShowFinishConfirm(false);
      setFinishRentCourtId(null);
    }
  };
  const handleExitFinishConfirm = () => {
    setShowFinishConfirm(false);
    setFinishRentCourtId(null);
  };
  const handleCancelRent = async (courtId) => {
    const rental = rentalInfoMap[courtId];
    if (!rental) return;
    if (!window.confirm("Bạn có chắc muốn huỷ thuê sân?")) return;
    try {
      const res = await api.post("/court-mana/cancelRentByTime", {
        rentId: rental.id,
        courtId: String(courtId),
        endedTime: nowWallClockISO(),
      });
      if (responseSuccess(res)) {
        setRentalInfoMap((prev) => {
          const next = { ...prev };
          delete next[courtId];
          return next;
        });
        removePlayerFromCourt(res.data);
      }
    } catch (error) {
      console.error("Error cancelling rent:", error);
      emitApiError("Có lỗi khi huỷ thuê sân. Vui lòng thử lại!");
    }
  };

  const handleUpdateRent = (courtId) => {
    const rental = rentalInfoMap[courtId];
    if (!rental) return;
    setRentCourtId(courtId);
    setRentCourtName(rental.courtName || courtId);
    setRentEditMode(true);
    setRentInitialData(rental);
    setShowRentDialog(true);
  };

  // Add shuttle ball area.
  const [showShuttleDialog, setShowShuttleDialog] = useState(false);
  const [courtProcessing, setCourtProcessing] = useState(0);
  const saveBallOntoCourt = (courtId, ballQuantityMap) => {
    // Build List<ShuttleBallDTO>
    const ballPayload = ballQuantityMap.map((ball) => {
      return {
        shuttleName: ball.shuttleName,
        cost: ball.cost,
        quantity: ball.quantity,
      };
    });

    api
      .post(`/court-mana/addListBallIntoCourt?courtId=${courtId}`, ballPayload)
      .then((res) => {
        if (responseDataTrue(res)) {
          setShowShuttleDialog(false);
        }
      })
      .catch((err) => console.error("Error fetching shuttle balls:", err));
    setShowShuttleDialog(false);
  };

  // Add ball into court by id.
  const showAddedBallDialog = (courtId) => {
    setCourtProcessing(courtId);
    setShowShuttleDialog(true);
  };

  /* On Start*/
  const [lockedCourts, setLockedCourts] = useState([]);
  const startGame = async (courtId) => {
    console.log(`Selected shuttle ball: ${selectedBall}`);
    const ball = getCurrentBall();
    await api
      .post(`/court-mana/changeGameState`, {
        court: {
          courtId: courtId,
        },
        shuttleBalls: [
          {
            shuttleName: ball.shuttleName,
            shuttleCost: ball.cost,
            ballQuantity: 1,
          },
        ],
        gameState: "Start",
      })
      .then((response) => {
        // Backend wraps the business payload in an envelope:
        // { success, data, errorMessage, errorCode } — so response.data is the
        // envelope object, not the raw boolean. Unwrap it before checking.
        const result = response?.data;
        if (response.status === 200 && result?.success && result.data === true) {
          console.log(
            `Response: ${JSON.stringify(result)}. court [${courtId}] has been started.`
          );
          setLockedCourts((prev) => ({ ...prev, [courtId]: true }));
        } else {
          emitApiError(result?.errorMessage || " Không thể bắt đầu. Số lượng người chơi mới không hợp lệ .");
        }
      })
      .catch(() => { });
  };
  const courtAreaPayload = (area, playerName, expense, isWin) => {
    return {
      area: area,
      playerInArea: {
        playerName: playerName,
        expense: Number(expense || 0),
      },
      win: isWin,
    };
  };
  const buildCourtPayLoad = (formData, winnerTeam) => {
    const payload = [];
    if (formData.teamOneResult.playerOneName != null) {
      payload.push(
        courtAreaPayload(
          "A",
          formData.teamOneResult.playerOneName,
          formData.teamOneResult.expenseOne,
          winnerTeam === "teamOne"
        )
      );
    }
    if (formData.teamOneResult.playerTwoName != null) {
      payload.push(
        courtAreaPayload(
          "B",
          formData.teamOneResult.playerTwoName,
          formData.teamOneResult.expenseTwo,
          winnerTeam === "teamOne"
        )
      );
    }
    if (formData.teamTwoResult.playerOneName != null) {
      payload.push(
        courtAreaPayload(
          "C",
          formData.teamTwoResult.playerOneName,
          formData.teamTwoResult.expenseOne,
          winnerTeam === "teamTwo"
        )
      );
    }
    if (formData.teamTwoResult.playerTwoName != null) {
      payload.push(
        courtAreaPayload(
          "D",
          formData.teamTwoResult.playerTwoName,
          formData.teamTwoResult.expenseTwo,
          winnerTeam === "teamTwo"
        )
      );
    }

    return payload;
  };
  const resetPlayerInCourt = (courtId) => {
    setAvailablePlayers((prev) => [
      ...prev,
      ...Object.values(courts[courtId]).filter(Boolean),
    ]);

    setCourts((prev) => {
      const updated = { ...prev };
      const playersToReturn = Object.values(updated[courtId]).filter(Boolean);
      Object.keys(updated).forEach((id) => {
        for (const key in updated[id]) {
          if (playersToReturn.includes(updated[id][key]))
            updated[id][key] = null;
        }
      });
      return updated;
    });

    setLockedCourts((prev) => {
      const updated = { ...prev };
      delete updated[courtId];
      return updated;
    });
  };

  /** On Finish */
  const onFinish = async (courtId) => {
    const gameRes = await api
      .get(`/gameResult/getGameResult?courtId=${courtId}`)
      .catch(() => null);
    if (responseSuccess(gameRes)) {
      setGameDialogData(gameRes.data);
      setShowGameDialog(true);
    }
  };
  const confirmGameRes = async (formData, winTeam) => {
    console.log(`Confirmed action with data: ${formData}, winTeam: ${winTeam}`);
    const ballPayload = formData.ballList.map((b) => ({
      shuttleName: b.shuttleName,
      shuttleCost: b.cost,
      ballQuantity: b.quantity,
    }));

    const payload = {
      court: {
        courtId: formData.courtResult.courtId,
        courtName: formData.courtResult.courtName,
        courtAreas: buildCourtPayLoad(formData, winTeam),
      },
      shuttleBalls: ballPayload,
      gameState: "Finish",
    };
    try {
      await api.post(`/gameResult/confirmGameResult`, payload);
    } catch (error) {
      console.error(error);
      emitApiError("Hành động thất bại. Load lại trang và thử lại. ");
      setShowGameDialog(false);
      return;
    }

    const courtId = gameDialogData.courtResult.courtId;
    resetPlayerInCourt(courtId);

    console.log(`On finish of court ${courtId}`);
    setShowGameDialog(false);
    // add the service [Tien san {courtId}] to player
    const participants = [
      {
        name: formData.teamOneResult.playerOneName,
        cost: formData.teamOneResult.expenseOne,
      },
      {
        name: formData.teamOneResult.playerTwoName,
        cost: formData.teamOneResult.expenseTwo,
      },
      {
        name: formData.teamTwoResult.playerOneName,
        cost: formData.teamTwoResult.expenseOne,
      },
      {
        name: formData.teamTwoResult.playerTwoName,
        cost: formData.teamTwoResult.expenseTwo,
      },
    ].filter((p) => p.name && p.cost > 0);

    // await Promise.all(
    //   participants.map((p) => {
    //     saveServiceToPlayer(
    //       p.name,
    //       "Tiền Sân " + formData.courtResult.courtId,
    //       p.cost
    //     );
    //   })
    // );
    // 4. Update the local UI state for services all at once
    setPlayerServiceMap((prev) => {
      const newMap = { ...prev };
      participants.forEach((p) => {
        const existing = newMap[p.name] || [];
        newMap[p.name] = [
          ...existing,
          {
            serviceName: `Tiền ${formData.courtResult.courtName}`,
            cost: p.cost,
            costFormat: formatVND(p.cost)
          },
        ];
      });
      return newMap;
    });
  };

  /**On Cancel */
  const onCancelGame = (courtId) => {
    setShowCancelConfirmDialog(true);
    setCancelCourtId(courtId);
  };
  const cancelGameRes = async (courtId) => {
    const res = await api
      .post(`/gameResult/rejectGameResult`, {
        court: {
          courtId: courtId,
        },
        gameState: "Cancel",
      })
      .catch(() => null);

    if (!res || res.status !== 200 || res.data === false) {
      emitApiError("Hành động thất bại. Load lại trang và thử lại. ");
      return;
    }

    resetPlayerInCourt(courtId);
    setShowCancelConfirmDialog(false);
  };

  // Handle Drop service
  const [playerServiceMap, setPlayerServiceMap] = useState({});
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [showDialog, setShowDialog] = useState(false);

  // set a service to player, no api call
  const setServiceToPlayer = (playerName, serviceName, cost, costFormat, meta = {}) => {
    if (!playerName) return;
    setPlayerServiceMap((prev) => {
      const existing = prev[playerName] || [];
      // if (existing.includes(serviceName)) return prev;
      return {
        ...prev,
        [playerName]: [
          ...existing,
          {
            serviceName: serviceName,
            cost: cost,
            costFormat: costFormat,
            ...(meta.itemId != null
              ? { itemId: meta.itemId, quantity: meta.quantity ?? 1 }
              : {}),
          },
        ],
      };
    });
  }

  const handleDropService = (playerName, serviceName, cost, costFormat, serviceItem) => {
    const meta = serviceItem || {};
    // add to db
    saveServiceToPlayer(playerName, serviceName, cost, meta);

    // player: Array[Services]
    setServiceToPlayer(playerName, serviceName, cost, costFormat, meta);
  };
  // Latest handler for the long-lived RFID scanner callback (see below).
  const handleDropServiceRef = useRef(handleDropService);
  handleDropServiceRef.current = handleDropService;

  // Handle clicking on player
  const handleClickPlayer = (p) => {
    console.log(`Click on player:${p}`);
    setSelectedPlayer(p);
    setDialogHideActions(false);
    setShowDialog(true);
  };

  // Handle clicking on player inside a Court area (view-only, no pay/delete)
  const handleCourtPlayerClick = (p) => {
    console.log(`Court player click: ${p}`);
    setSelectedPlayer(p);
    setDialogHideActions(true);
    setShowDialog(true);
  };
  // After a successful add/update/remove, re-check stock for the affected
  // services and patch the service options in place - no page reload needed.
  // Targets are { itemId } for catalog rows linked to inventory, or
  // { serviceName } so the backend resolves the item by name.
  const refreshItemStock = useCallback(async (targets) => {
    const entries = [];
    const seen = new Set();
    (targets || []).forEach((t) => {
      const key =
        t?.itemId != null
          ? `id:${t.itemId}`
          : t?.serviceName
            ? `name:${t.serviceName}`
            : null;
      if (!key || seen.has(key)) return;
      seen.add(key);
      entries.push(t);
    });
    if (entries.length === 0) return;
    const results = await Promise.all(
      entries.map((t) =>
        checkStockItem(
          t.itemId != null
            ? { itemId: t.itemId }
            : { item: t.serviceName, itemType: "GOODS" }
        )
          .then((res) => (res?.data?.success ? res.data.data : null))
          .catch(() => null)
      )
    );
    const found = new Map();
    results.forEach((data, index) => {
      if (!data) return;
      found.set(`id:${data.itemId}`, data);
      const { serviceName } = entries[index];
      if (serviceName) found.set(`name:${serviceName}`, data);
    });
    if (found.size === 0) return;
    setServices((prev) =>
      prev.map((s) => {
        const d = found.get(`id:${s.itemId}`) || found.get(`name:${s.serviceName}`);
        if (!d) return s;
        return {
          ...s,
          // Learn the link when it was resolved by name, so the option becomes
          // stock-aware (badge + drag guard) from the next refresh on.
          itemId: s.itemId ?? d.itemId,
          stockOnHand: d.stockOnHand,
          lowStock: d.lowStock,
          outOfStock: d.outOfStock,
        };
      })
    );
  }, []);

  const saveServiceToPlayer = async (playerName, serviceName, cost, meta = {}) => {
    if (!playerName) return;
    const response = await api
      .post(`/court-mana/addServiceToPlayer?playerName=${playerName}`, {
        serviceName: serviceName,
        cost: cost,
        ...(meta.itemId != null
          ? { itemId: meta.itemId, quantity: meta.quantity ?? 1 }
          : {}),
      })
      .catch(() => null);
    // Once the add succeeds, re-check stock for the linked inventory item and
    // patch the service option's remaining count. Any 2xx counts as success: the
    // endpoint answers with a bare boolean, so the body is not part of the contract.
    if (response?.status >= 200 && response.status < 300) {
      const option = servicesRef.current.find((s) => s.serviceName === serviceName);
      // meta carries the itemId from the dragged card, falling back to the option
      // that is currently loaded (the drag payload can predate a stock refresh).
      const itemId = meta.itemId ?? option?.itemId;
      if (itemId != null) {
        refreshItemStock([{ itemId, serviceName }]);
      } else if (option) {
        // Catalog row without an inventory link yet: let the backend resolve the
        // item by name so the remaining count still refreshes.
        refreshItemStock([{ serviceName }]);
      }
    }
    return response;
  };

  // ── RFID card swipe check-in ───────────────────────────────────────────
  const handleCardScanned = useCallback(
    async (rawUid) => {
      const uid = (rawUid || "").trim().toUpperCase();
      if (!uid || isRfidBusyRef.current) return;

      const now = Date.now();
      if (
        recentScanRef.current.uid === uid &&
        now - recentScanRef.current.time < 3000
      ) {
        return;
      }
      recentScanRef.current = { uid, time: now };
      isRfidBusyRef.current = true;
      try {
        const res = await checkinByCard(uid);
        const result = res?.data;
        const data = result?.data;
        const status = data?.status;
        const playerName = data?.playerName;

        if (status === "CHECKED_IN") {
          setAvailablePlayers((prev) =>
            prev.includes(playerName) ? prev : [...prev, playerName]
          );
          // Same effect as the manual "Bỏ qua" add: Tiền sân is billed per player.
          if (costInPersonRef.current != null) {
            handleDropServiceRef.current?.(
              playerName,
              VN_COST_IN_PERSON,
              costInPersonRef.current,
              formatVND(costInPersonRef.current)
            );
          }
          playSuccessSound();
          const msg = `Check-in: ${playerName}`;
          setRfidStatus({ tone: "success", message: msg });
          setRfidSnackbar({ open: true, severity: "success", message: msg });
        } else if (status === "ALREADY_CHECKED_IN") {
          playDuplicateSound();
          const msg = `Người chơi ${playerName || ""} đã check-in trong phiên này.`;
          setRfidStatus({ tone: "warning", message: msg });
          setRfidSnackbar({ open: true, severity: "warning", message: msg });
        } else if (status === "CARD_NOT_ASSIGNED") {
          playErrorSound();
          setRfidStatus({
            tone: "error",
            message: `Thẻ ${uid} chưa được gán cho người chơi nào.`,
          });
          setUnassignedCardUid(uid);
          // Clear dedupe so the retry right after linking the card is processed.
          recentScanRef.current = { uid: "", time: 0 };
        } else {
          playErrorSound();
          const msg =
            result?.errorMessage || data?.message || "Không thể check-in bằng thẻ.";
          setRfidStatus({ tone: "error", message: msg });
          emitApiError(msg);
        }
      } catch (error) {
        playErrorSound();
        const msg = responseMessage(
          error?.response?.data,
          "Lỗi kết nối khi check-in bằng thẻ."
        );
        setRfidStatus({ tone: "error", message: msg });
        emitApiError(msg);
      } finally {
        isRfidBusyRef.current = false;
      }
    },
    []
  );

  // The reader only listens while the main Home view is active (no dialog open).
  const rfidEnabled =
    !showDialog &&
    !showAdvanceDialog &&
    !showPayConfirmDialog &&
    !showRentDialog &&
    !showGameDialog &&
    !showShuttleDialog &&
    !showCancelConfirmDialog &&
    !showFinishConfirm &&
    receiptBillId == null &&
    !unassignedCardUid;

  useRfidScanner(handleCardScanned, { enabled: rfidEnabled });

  const handleToggleSound = () => {
    const next = !soundMuted;
    setSoundMuted(next);
    setRfidSoundMuted(next);
    // Confirm the speaker works when turning sound back on.
    if (!next) {
      setTimeout(() => playSuccessSound(), 30);
    }
  };

  const handleCardAssigned = (saved) => {
    const uid = saved?.cardUid || unassignedCardUid;
    setUnassignedCardUid(null);
    recentScanRef.current = { uid: "", time: 0 };
    if (uid) {
      // Finish the check-in now that the card belongs to a player.
      handleCardScanned(uid);
    }
  };

  // HomePage useEffect
  useEffect(() => {
    const fetchCourtInfor = async () => {
      try {
        // fetch active courts
        const courtRes = await api.get("/court-mana/getAllActiveCourt");
        if (courtRes.status === 200 && courtRes.data.length > 0) {
          const courts = courtRes.data;
          setActiveCourts(courts);
          const ids = courts.map((c) => c.courtId);
          setCourts(
            ids.reduce((acc, id) => ({ ...acc, [id]: { A: null, B: null, C: null, D: null } }), {})
          );
        }

        // check available session
        const response = await api.post("/session/checkCreateNewSession");
        if (response.success === false) {
          console.error("checkCreateNewSession got error.")
          return;
        }

        console.log(`Session is created: ${response.data}`);

        // fetch shuttle_balls
        const ballResponse = await api.get("/court-mana/getShuttleBalls");
        if (ballResponse.status === 200 && ballResponse.data.length !== 0) {
          const listBall = ballResponse.data;
          setBallOptions(
            listBall.map((b) => {
              return {
                shuttleName: b.shuttleName,
                cost: b.cost,
                costFormat: b.costFormat,
                currency: b.currency,
              };
            })
          );
          ballOptionsRef.current = listBall;
          // choose a sensible default (first item if exists)
          const selectedShuttleBall = listBall.findIndex((b) => b.selected);
          let selectedShuttleBallOption = 0;
          if (selectedShuttleBall > -1) {
            selectedShuttleBallOption = selectedShuttleBall;
          }
          setSelectedBall(selectedShuttleBallOption);
          setSelectedBallVO(listBall[selectedShuttleBallOption]);
        } else {
          console.error(ballResponse.message);
        }

        // fetch services
        const servicesResponse = await api.get("/court-mana/getServices");
        console.log(
          `Getting service response status:${servicesResponse.status}`
        );
        let costPersonService = "";
        if (
          servicesResponse.status === 200 &&
          servicesResponse.data.length !== 0
        ) {
          const listService = servicesResponse.data;
          // set cost in person and remainning services
          costPersonService = listService.find(
            (s) => s.serviceName === "costInPerson"
          ).cost;
          setCostInPerson(costPersonService);
          const rentByTimeService = listService.find(
            (s) => s.serviceName === "rentByTime"
          );
          if (rentByTimeService) {
            setRentByTime(rentByTimeService.cost);
          }
          setServices(
            listService.filter((s) => s.serviceName !== "costInPerson" && s.serviceName !== "rentByTime")
          );
        }

        // fetch game DTO
        const resCourtMana = await api.get(`/court-mana/getCourtManagement`);
        if (resCourtMana.status === 200 && resCourtMana.data !== "") {
          const resGames = resCourtMana.data.gameDTOs;

          // set rental info map
          setRentalInfoMap((prev) => {
            const currInfo = { ...prev };
            if (resCourtMana.data.rentByTimeResponses) {
              resCourtMana.data.rentByTimeResponses.forEach((rental) => {
                const id = parseInt(rental.courtId);
                currInfo[id] = rental;
              });
            }
            return currInfo;
          });

          if (resGames !== "") {
            setCourts((prev) => {
              const currCourts = { ...prev };
              resGames.forEach((g) => {
                const id = parseInt(g.court.courtId);
                g.court.courtAreas.forEach((courtArea) => {
                  const courtPlayerName =
                    courtArea.playerInArea.playerName;
                  // set player onto area of court
                  currCourts[id][courtArea.area] = courtPlayerName;

                  // also load services for court players
                  // (backend includes serviceResponses in playerInArea)
                  const courtPlayerServices =
                    courtArea.playerInArea.serviceResponses;
                  if (courtPlayerName && courtPlayerServices) {
                    setPlayerServiceMap((prev) => ({
                      ...prev,
                      [courtPlayerName]: courtPlayerServices,
                    }));
                  }
                });
                // set lock court if gameState is Start
                if (g.gameState === "Start") {
                  setLockedCourts((prev) => ({
                    ...prev,
                    [g.court.courtId]: true,
                  }));
                }
              });
              return currCourts;
            });
          }
          console.info(`Courts:${courts}`);

          const resAvaPlayers = resCourtMana.data.availablePlayerDTOs;
          if (resAvaPlayers !== "") {
            setAvailablePlayers(resAvaPlayers.map((p) => p.playerName));

            resAvaPlayers.forEach((player) => {
              const playerServiceList = player.serviceResponses;

              setPlayerServiceMap((prevMap) => {
                return {
                  ...prevMap,
                  [player.playerName]: playerServiceList,
                };
              });
            });
          }
        } else {
          console.error(`Cannot get court management data.`);
        }
      } catch (error) {
        console.error(
          `Error while checking available session. Error: ${error}`
        );
      }

      // scroll to bottom after all content is fully rendered
      requestAnimationFrame(() => {
        if (scrollRef.current) {
          scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
      });
    };

    fetchCourtInfor();
  }, []);

  const handleUpdateServices = async (playerName, updatedServices) => {
    const payload = updatedServices.map((s) => {
      return {
        serviceName: s.serviceName,
        cost: s.cost,
        ...(s.itemId != null
          ? { itemId: s.itemId, quantity: s.quantity ?? 1 }
          : {}),
      };
    });
    const response = await api
      .post(`/court-mana/updateServiceToPlayer?playerName=${playerName}`, payload)
      .catch(() => null);
    if (responseDataTrue(response)) {
      setPlayerServiceMap((prev) => ({
        ...prev,
        [playerName]: updatedServices,
      }));
      // stock changed on the backend (RETAIL_SALE / RETURN net delta) - refresh
      // the union of the previous + new lists: a removed item's id is absent
      // from updatedServices, so its RETURN would never trigger a checkStock.
      const prevServices = playerServiceMap[playerName] || [];
      const optionNames = new Set(servicesRef.current.map((s) => s.serviceName));
      refreshItemStock(
        [...prevServices, ...updatedServices].map((s) =>
          s.itemId != null
            ? { itemId: s.itemId }
            : optionNames.has(s.serviceName)
              ? { serviceName: s.serviceName }
              : null
        )
      );
      return;
    }
    emitApiError(`Thay đổi dich vu không thành công.`);
    console.log(`Thay đổi dich vu không thành công.`);
  };

  const onPayCancel = (playerName, type, serviceList, expense) => {
    // show dialog type: pay, cancel.
    let title = `Xác nhận XOÁ người chơi [${playerName}] : [${expense} ${VN_CURRENCY}] ?`;
    if (TYPE.PAY === type) {
      title = `Xác nhận THANH TOÁN cho người chơi [${playerName}]  : [${expense} ${VN_CURRENCY}] ?`;
    }
    setShowPayConfirmDialog(true);
    setPayConfirmData({
      playerName: playerName,
      title: title,
      type: type,
      services: serviceList,
      expense: expense,
    });
  };

  const handlePayment = (data) => {
    console.log(`handle: ${data.title}`);

    // Delete player without payment
    if (data.type === TYPE.CANCEL) {
      api
        .post(`/api/v1/pay/cancel`, { playerName: data.playerName })
        .then((res) => {
          const result = res?.data;
          if (result && result.success && result.data === true) {
            setPaySuccessMsg("Đã xoá người chơi khỏi phiên.");
            setPaySuccess(true);
            setShowPayConfirmDialog(false);
            setShowDialog(false);
            setAvailablePlayers((prev) => prev.filter((p) => p !== data.playerName));
          } else if (result) {
            // HTTP 200 but business error
            emitApiError(result.errorMessage || "Không thể xoá người chơi. Vui lòng thử lại.");
          }
          // res === null: the interceptor already alerted on 5xx errors
        })
        .catch(() => {
          // The interceptor already alerted on 4xx/network errors; keep the dialog open for retry
        });
      return;
    }

    // Calculate total expense of services (excluding advance service)
    const servicesWithoutAdvance = data.services.filter(s => s.serviceName !== ADVANCE_SERVICE_NAME);
    const totalExpense = servicesWithoutAdvance.reduce((sum, item) => sum + (item.cost || 0), 0);

    const recordedDebt = data.debitAmount || 0;

    // Everything settled by this payment: today's services + the old debts
    // picked in the dialog, minus the amount converted into a NEW debt and any
    // discount granted at checkout (G-10).
    // (PayConfirm's SỐ TIỀN is only the cash collected now — the advance may
    // have covered part of this.)
    const discountAmount = data.discountAmount || 0;
    const totalPaid =
      totalExpense + (data.payDebits?.totalPayAmount || 0) - recordedDebt - discountAmount;

    // send api pay
    api
      .post(`/api/v1/pay/payToPlayer`, {
        playerName: data.playerName,
        serviceRequests: data.services,
        totalExpense: String(totalPaid),
        // payment method picked in PayConfirm (CASH/TRANSFER); cancel keeps "CANCEL"
        payType: data.paymentMethod || data.type,
        debitRequest: recordedDebt > 0 ? {
          playerName: data.playerName,
          debitAmount: recordedDebt,
          currency: VN_CURRENCY,
          note: data.debitNote || "Ghi nợ",
          // createdTime is parsed as LocalDateTime in UTC+7 (no timezone suffix)
          createdTime: new Date().toLocaleString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).replace(" ", "T"),
        } : null,
        // existing debts selected in DebitListDialog, settled with this payment
        payDebits: data.payDebits || null,
        // optional business-buyer/tax info from the bill section of PayConfirm
        buyer: data.buyer || null,
        // idempotency key of this checkout attempt: a retried POST returns the
        // bill already issued instead of charging twice
        clientTransactionId: data.clientTransactionId || null,
        // discount recorded as a negative DISCOUNT line on the bill
        discountAmount: discountAmount > 0 ? String(discountAmount) : null,
      })
      .then((res) => {
        const result = res?.data;
        if (result && result.success) {
          const billNo = result.data?.billNo;
          setPaySuccessMsg(billNo ? `Thanh toán thành công — Hoá đơn ${billNo}` : "Thanh toán thành công");
          setPaySuccess(true);
          setShowPayConfirmDialog(false);
          setShowDialog(false);
          setAvailablePlayers((prev) => prev.filter((p) => p !== data.playerName));
          if (result.data?.billId) {
            setReceiptBillId(result.data.billId);
          }
        } else if (result) {
          // HTTP 200 but business error, e.g. invalid debit request, player not found
          emitApiError(result.errorMessage || "Thanh toán không thành công. Vui lòng thử lại.");
        }
        // res === null: the interceptor already alerted on 5xx errors
      })
      .catch(() => {
        // The interceptor already alerted on 4xx/network errors; keep the dialog open for retry
      });
  };

  // find player name from court
  const findPlayerNameFromCourt = (courtId) => {
    const court = courts[courtId];
    if (court) {
      return Object.values(court).find((areaKey) => areaKey !== null);
    }
    return null;
  };

  return (
    <DndProvider backend={HTML5Backend}>
      <Box sx={{ display: "flex", flexDirection: "row", height: "100vh" }}>
        <Paper
          elevation={0}
          square
          sx={{
            width: "20%",
            minWidth: { xs: 180, sm: 220 },
            p: 1,
            borderRight: 1,
            borderColor: "divider",
            display: "flex",
            flexDirection: "column",
            gap: 1,
            bgcolor: "grey.50",
          }}
        >
          <Paper
            variant="outlined"
            sx={{
              color: "common.white",
              borderColor: "#cde",
              p: 1.25,
              backgroundImage: 'url("whatsapp-wallpaper-3.jpg")',
              backgroundSize: "cover",
            }}
          >
            <Typography variant="subtitle1" fontWeight={700} gutterBottom>
              Tiền sân và Cầu:
            </Typography>
            <Typography variant="body2" fontWeight={600} display="block">
              Tiền sân: {formatVND(costInPerson)} {VN_CURRENCY}
            </Typography>
            {selectedBall !== "" && selectedBallVO && (
              <Typography variant="body2" fontWeight={600} sx={{ mt: 0.5 }}>
                Cầu: {selectedBallVO.shuttleName} - {selectedBallVO.costFormat}{" "}
                {selectedBallVO.currency}
              </Typography>
            )}
          </Paper>

          <Box sx={{ px: 0.5 }}>
            <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
              Thay đổi cầu:
            </Typography>
            <FormControl fullWidth size="small">
              <InputLabel id="ballOptionLabel">Loại cầu</InputLabel>
              <Select
                labelId="ballOptionLabel"
                label="Loại cầu"
                id="ballOptionId"
                name="ballOptions"
                value={selectedBall}
                onChange={(e) => handleSelectedBall(Number(e.target.value))}
              >
                {ballOptions.map((ball, index) => (
                  <MenuItem key={ball.shuttleName} value={index}>
                    {ball.shuttleName} - {ball.costFormat} {ball.currency}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>

          <Box sx={{ px: 0.5, flex: 1, overflow: "auto" }}>
            <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
              Chọn dịch vụ:
            </Typography>
            {services.map((s) => (
              <DraggableService
                key={s.serviceName}
                serviceName={s.serviceName}
                cost={s.cost}
                costFormat={s.costFormat}
                currency={s.currency}
                itemId={s.itemId}
                stockOnHand={s.stockOnHand}
              />
            ))}
          </Box>
        </Paper>

        <Box className="court-container" ref={scrollRef}>
          <div className="column court-bar">
            <PlayerArea
              availablePlayers={availablePlayers}
              onDropPlayerBack={onDropPlayerBack}
              onAddPlayer={onAddPlayer}
              newPlayer={newPlayer}
              setNewPlayer={setNewPlayer}
              onDropService={handleDropService}
              onClickPlayer={handleClickPlayer}
              rfidStatus={rfidStatus}
              soundMuted={soundMuted}
              onToggleSound={handleToggleSound}
            />
          </div>
          {showDialog && (
            <ServiceDialog
              playerName={selectedPlayer}
              services={playerServiceMap[selectedPlayer] || []}
              onClose={() => setShowDialog(false)}
              onPay={onPayCancel}
              onDelete={onPayCancel}
              onUpdateServices={handleUpdateServices}
              onUpdatePlayerName={handleUpdatePlayerName}
              canEditPlayerName={true}
              hideActions={dialogHideActions}
              serviceOptions={services}
            />
          )}

          <div className="courts-wrapper">
            {totalTabs > 1 && (
              <Box sx={{ borderBottom: 1, borderColor: "divider", mb: 1, px: 1 }}>
                <Tabs
                  value={activeTab}
                  onChange={(_, v) => setActiveTab(v)}
                  variant="scrollable"
                  scrollButtons="auto"
                  sx={{ "& .MuiTab-root": { minWidth: 80, textTransform: "none", fontSize: "0.85rem" } }}
                >
                  {Array.from({ length: totalTabs }, (_, i) => (
                    <Tab key={i} label={`Trang ${i + 1}`} />
                  ))}
                </Tabs>
              </Box>
            )}

            <div className="courts-row">
              <div className="column left-column">
                {tabLeftColumn
                  .slice()
                  .reverse()
                  .map(({ courtId, courtName }) => (
                    <div key={courtId} className="image-card">
                      <Court
                        key={courtId}
                        id={courtId}
                        name={courtName}
                        players={courts[courtId]}
                        onDropPlayer={onDropPlayerOntoCourt}
                        occupied={occupied}
                        isLocked={lockedCourts[courtId]}
                        onStart={startGame}
                        showAddedBallDialog={showAddedBallDialog}
                        onFinish={onFinish}
                        onCancel={() => onCancelGame(courtId)}
                        onDropService={handleDropService}
                        availablePlayers={availablePlayers}
                        onClickPlayer={handleCourtPlayerClick}
                        rentalInfo={rentalInfoMap[courtId]}
                        onRentByTime={handleRentByTime}
                        onFinishRent={handleFinishRent}
                        onCancelRent={handleCancelRent}
                        onUpdateRent={handleUpdateRent}
                      />
                    </div>
                  ))}
              </div>
              <div className="column right-column">
                {tabRightColumn
                  .slice()
                  .reverse()
                  .map(({ courtId, courtName }) => (
                    <div key={courtId} className="image-card">
                      <Court
                        key={courtId}
                        id={courtId}
                        name={courtName}
                        players={courts[courtId]}
                        onDropPlayer={onDropPlayerOntoCourt}
                        occupied={occupied}
                        isLocked={lockedCourts[courtId]}
                        onStart={startGame}
                        showAddedBallDialog={showAddedBallDialog}
                        onFinish={onFinish}
                        onCancel={() => onCancelGame(courtId)}
                        onDropService={handleDropService}
                        availablePlayers={availablePlayers}
                        onClickPlayer={handleCourtPlayerClick}
                        rentalInfo={rentalInfoMap[courtId]}
                        onRentByTime={handleRentByTime}
                        onFinishRent={handleFinishRent}
                        onCancelRent={handleCancelRent}
                        onUpdateRent={handleUpdateRent}
                      />
                    </div>
                  ))}
              </div>
            </div>
          </div>

          {/* Show add shuttle ball dialog */}
          <ShuttleBallDialog
            courtProcessing={courtProcessing}
            show={showShuttleDialog}
            onSaveBallOntoCourt={saveBallOntoCourt}
            onCancel={() => setShowShuttleDialog(false)}
          />

          {/* Show game dialog */}

          <GameDialog
            show={showGameDialog}
            data={gameDialogData}
            onConfirm={confirmGameRes}
            onExit={() => setShowGameDialog(false)}
          />

          <CancelConfirm
            show={showCancelConfirmDialog}
            courtId={cancelCourtId}
            onConfirm={cancelGameRes}
            onExit={() => setShowCancelConfirmDialog(false)}
          />
          <PayConfirm
            show={showPayConfirmDialog}
            data={payConfirmData}
            onConfirm={handlePayment}
            onExit={() => setShowPayConfirmDialog(false)}
          />
          <AdvancePaymentDialog
            show={showAdvanceDialog}
            playerName={pendingPlayerName}
            onConfirm={handleAdvanceConfirm}
            onSkip={handleAdvanceSkip}
            onClose={() => setShowAdvanceDialog(false)}
          />
          <RentByTimeDialog
            show={showRentDialog}
            courtId={rentCourtId}
            courtName={rentCourtName}
            playerName={rentPlayerName}
            ballOptions={ballOptions}
            availablePlayers={availablePlayers}
            editMode={rentEditMode}
            initialData={rentInitialData}
            hourlyRate={rentByTime || 100000}
            onConfirm={handleRentConfirm}
            onExit={() => setShowRentDialog(false)}
          />
          <RentFinishConfirm
            show={showFinishConfirm}
            rental={rentalInfoMap[finishRentCourtId]}
            onConfirm={handleConfirmFinishRent}
            onExit={handleExitFinishConfirm}
          />
          <ReceiptPrintDialog
            show={receiptBillId != null}
            billId={receiptBillId}
            onClose={() => setReceiptBillId(null)}
            onPrinted={() => {
              // After the receipt is printed, drop every payment pop-up.
              setReceiptBillId(null);
              setShowPayConfirmDialog(false);
              setShowDialog(false);
            }}
          />
          <AssignCardDialog
            show={unassignedCardUid != null}
            cardUid={unassignedCardUid || ""}
            allowScan={false}
            onClose={() => setUnassignedCardUid(null)}
            onAssigned={handleCardAssigned}
          />
          <Snackbar
            open={paySuccess}
            autoHideDuration={2000}
            anchorOrigin={{ vertical: "top", horizontal: "center" }}
            onClose={(_, reason) => {
              if (reason === "clickaway") return;
              setPaySuccess(false);
            }}
          >
            <Alert
              severity="success"
              variant="filled"
              onClose={() => setPaySuccess(false)}
              sx={{ width: "100%" }}
            >
              {paySuccessMsg}
            </Alert>
          </Snackbar>
          <Snackbar
            open={rfidSnackbar.open}
            autoHideDuration={2500}
            anchorOrigin={{ vertical: "top", horizontal: "center" }}
            onClose={(_, reason) => {
              if (reason === "clickaway") return;
              setRfidSnackbar((prev) => ({ ...prev, open: false }));
            }}
          >
            <Alert
              severity={rfidSnackbar.severity}
              variant="filled"
              onClose={() =>
                setRfidSnackbar((prev) => ({ ...prev, open: false }))
              }
              sx={{ width: "100%" }}
            >
              {rfidSnackbar.message}
            </Alert>
          </Snackbar>
        </Box>
      </Box>
    </DndProvider>
  );
}

export default HomePage;
