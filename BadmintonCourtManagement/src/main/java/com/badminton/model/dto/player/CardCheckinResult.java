package com.badminton.model.dto.player;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

/**
 * Outcome of a card swipe check-in. The status drives the Home page feedback:
 * CHECKED_IN (player added to the session), ALREADY_CHECKED_IN (player still
 * active in the session), CARD_NOT_ASSIGNED, SESSION_ERROR.
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class CardCheckinResult {
    private String status;
    private String cardUid;
    private Integer playerId;
    private String playerName;
    private Long avaId;
    private Instant checkedInAt;
    private String message;
}
