package com.badminton.core.player;

import com.badminton.core.session.CoreSession;
import com.badminton.entity.AvailablePlayer;
import com.badminton.entity.Player;
import com.badminton.entity.Session;
import com.badminton.model.dto.player.CardCheckinResult;
import com.badminton.model.dto.player.PlayerCardDTO;
import com.badminton.repository.AvailablePlayerRepository;
import com.badminton.repository.UserRepository;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.lang3.StringUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

/**
 * RFID card <-> player linking and card-swipe check-in.
 * <p>
 * A card check-in mirrors the manual "add player" flow minus the advance
 * dialog:
 * it adds an {@link AvailablePlayer} row for the current session with no
 * advance. An active row (leave_time is null) is the check-in state, so a
 * second
 * swipe of the same card while the player is still in the session (on a court
 * or
 * waiting) reports ALREADY_CHECKED_IN instead of duplicating the row.
 */
@Slf4j
@Service
public class CorePlayerCardService {

    public static final String STATUS_CHECKED_IN = "CHECKED_IN";
    public static final String STATUS_ALREADY_CHECKED_IN = "ALREADY_CHECKED_IN";
    public static final String STATUS_CARD_NOT_ASSIGNED = "CARD_NOT_ASSIGNED";
    public static final String STATUS_SESSION_ERROR = "SESSION_ERROR";

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private AvailablePlayerRepository availablePlayerRepository;

    @Autowired
    private CoreSession coreSession;

    /** Validation/conflict error surfaced inline by the card dialogs. */
    public static class PlayerCardException extends RuntimeException {
        public PlayerCardException(String message) {
            super(message);
        }
    }

    @Transactional
    public CardCheckinResult checkInByCard(String rawCardUid) {
        String cardUid = normalizeCardUid(rawCardUid);
        CardCheckinResult result = new CardCheckinResult();
        result.setCardUid(cardUid);
        if (cardUid.isEmpty()) {
            result.setStatus(STATUS_CARD_NOT_ASSIGNED);
            result.setMessage("Mã thẻ RFID không được để trống.");
            return result;
        }

        Optional<Player> playerOpt = userRepository.findByCardUid(cardUid);
        if (playerOpt.isEmpty()) {
            result.setStatus(STATUS_CARD_NOT_ASSIGNED);
            result.setMessage("Thẻ [" + cardUid + "] chưa được gán cho người chơi nào.");
            return result;
        }
        Player player = playerOpt.get();
        result.setPlayerId(player.getPlayerId());
        result.setPlayerName(player.getPlayerName());

        Session currentSession = findOrCreateCurrentSession();
        if (currentSession == null) {
            result.setStatus(STATUS_SESSION_ERROR);
            result.setMessage("Không tìm thấy phiên hoạt động.");
            return result;
        }

        List<AvailablePlayer> activePlayers = availablePlayerRepository
                .findAllBySessionAndPlayerAndLeaveTimeIsNull(currentSession, player);
        if (!activePlayers.isEmpty()) {
            result.setStatus(STATUS_ALREADY_CHECKED_IN);
            result.setAvaId(activePlayers.getFirst().getAvaId());
            result.setCheckedInAt(coreSession.getUTCPlus7Instant());
            result.setMessage("Người chơi " + player.getPlayerName() + " đã check-in trong phiên này.");
            return result;
        }

        AvailablePlayer saved = availablePlayerRepository.save(new AvailablePlayer(player, currentSession));
        result.setStatus(STATUS_CHECKED_IN);
        result.setAvaId(saved.getAvaId());
        result.setCheckedInAt(coreSession.getUTCPlus7Instant());
        result.setMessage("Check-in thành công: " + player.getPlayerName());
        return result;
    }

    @Transactional
    public PlayerCardDTO assignCard(String rawPlayerName, String rawCardUid, boolean replaceExisting) {
        String playerName = requirePlayerName(rawPlayerName);
        String cardUid = normalizeCardUid(rawCardUid);
        if (cardUid.isEmpty()) {
            throw new PlayerCardException("Mã thẻ RFID không được để trống.");
        }

        List<Player> existing = userRepository.findAllByPlayerName(playerName);
        Player player = existing.isEmpty() ? null : existing.getFirst();
        Optional<Player> cardOwner = userRepository.findByCardUid(cardUid);
        if (cardOwner.isPresent()
                && (player == null || cardOwner.get().getPlayerId() != player.getPlayerId())) {
            throw new PlayerCardException("Thẻ [" + cardUid + "] đã gán cho người chơi "
                    + cardOwner.get().getPlayerName() + ".");
        }

        if (player == null) {
            player = new Player(playerName, playerName);
        } else if (StringUtils.isNotBlank(player.getCardUid())
                && !cardUid.equals(player.getCardUid()) && !replaceExisting) {
            throw new PlayerCardException("Người chơi " + playerName + " đã có thẻ ["
                    + player.getCardUid() + "]. Chọn \"Thay thế thẻ hiện tại\" để đổi thẻ.");
        }

        player.setCardUid(cardUid);
        Player saved = userRepository.save(player);
        log.info("Assigned card [{}] to player [{}]", cardUid, saved.getPlayerName());
        return new PlayerCardDTO(saved.getPlayerId(), saved.getPlayerName(), saved.getCardUid());
    }

    @Transactional
    public void removeCard(String rawPlayerName) {
        String playerName = requirePlayerName(rawPlayerName);
        List<Player> existing = userRepository.findAllByPlayerName(playerName);
        if (existing.isEmpty()) {
            throw new PlayerCardException("Không tìm thấy người chơi " + playerName + ".");
        }
        Player player = existing.getFirst();
        player.setCardUid(null);
        userRepository.save(player);
        log.info("Removed card from player [{}]", playerName);
    }

    @Transactional(readOnly = true)
    public List<PlayerCardDTO> getPlayerCards(String keyword) {
        String q = normalizeForSearch(keyword);
        return userRepository.findAll()
                .stream()
                .map(p -> new PlayerCardDTO(p.getPlayerId(), p.getPlayerName(), p.getCardUid()))
                .filter(dto -> q.isEmpty()
                        || normalizeForSearch(dto.getPlayerName()).contains(q)
                        || normalizeForSearch(dto.getCardUid()).contains(q))
                .sorted(Comparator.comparing(PlayerCardDTO::getPlayerName,
                        Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER)))
                .toList();
    }

    private Session findOrCreateCurrentSession() {
        List<Session> activeSessions = coreSession.findListCurrentSession();
        if (activeSessions.isEmpty()) {
            coreSession.checkAndCreateNewSession();
            activeSessions = coreSession.findListCurrentSession();
        }
        return activeSessions.isEmpty() ? null : activeSessions.getFirst();
    }

    public static String normalizeCardUid(String rawCardUid) {
        return rawCardUid == null ? "" : rawCardUid.trim().toUpperCase(Locale.ROOT);
    }

    private String requirePlayerName(String rawPlayerName) {
        String playerName = rawPlayerName == null ? "" : rawPlayerName.trim();
        if (playerName.isEmpty()) {
            throw new PlayerCardException("Tên người chơi không được để trống.");
        }
        return playerName;
    }

    /**
     * Case- and accent-insensitive normalization so "binh" finds "Bình"
     * (mirrors normalizeSearchText on the frontend).
     */
    private static String normalizeForSearch(String value) {
        if (value == null)
            return "";
        String lower = value.trim().toLowerCase(Locale.ROOT).replace('đ', 'd');
        return java.text.Normalizer.normalize(lower, java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "");
    }
}
