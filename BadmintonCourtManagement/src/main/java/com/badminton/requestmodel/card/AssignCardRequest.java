package com.badminton.requestmodel.card;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class AssignCardRequest {
    private String playerName;
    private String cardUid;
    private Boolean replaceExisting;
}
