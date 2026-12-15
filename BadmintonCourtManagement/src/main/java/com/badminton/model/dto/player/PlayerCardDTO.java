package com.badminton.model.dto.player;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class PlayerCardDTO {
    private int playerId;
    private String playerName;
    private String cardUid;
}
