package com.badminton.controller;

import com.badminton.core.player.CorePlayerCardService;
import com.badminton.model.dto.player.CardCheckinResult;
import com.badminton.model.dto.player.PlayerCardDTO;
import com.badminton.requestmodel.card.AssignCardRequest;
import com.badminton.requestmodel.card.CheckinByCardRequest;
import com.badminton.requestmodel.card.RemoveCardRequest;
import com.badminton.response.result.Result;
import com.badminton.util.ResponseConvertor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * RFID card endpoints for the Home page swipe check-in and the Card management
 * page. Mapped under /court-mana so the coordinator role (Home page only) can
 * use them; see SecurityConfig.
 */
@Slf4j
@RestController
@RequestMapping("/court-mana")
public class PlayerCardController {

    @Autowired
    private CorePlayerCardService playerCardService;

    @PostMapping(value = "/checkinByCard")
    public ResponseEntity<Result<CardCheckinResult>> checkinByCard(@RequestBody CheckinByCardRequest request) {
        String cardUid = request == null ? null : request.getCardUid();
        CardCheckinResult result = playerCardService.checkInByCard(cardUid);
        Result<CardCheckinResult> res = new Result<>();
        res.setData(result);
        boolean knownCard = CorePlayerCardService.STATUS_CHECKED_IN.equals(result.getStatus())
                || CorePlayerCardService.STATUS_ALREADY_CHECKED_IN.equals(result.getStatus());
        res.setSuccess(knownCard);
        if (!knownCard) {
            res.setErrorMessage(result.getMessage());
            res.setErrorCode(400);
        }
        // Business outcomes always answer HTTP 200 so the Home page can drive its
        // own beep/snackbar/dialog feedback from data.status.
        return ResponseEntity.ok(res);
    }

    @PostMapping(value = "/assignCard")
    public ResponseEntity<Result<PlayerCardDTO>> assignCard(@RequestBody AssignCardRequest request) {
        Result<PlayerCardDTO> res = new Result<>();
        try {
            PlayerCardDTO dto = playerCardService.assignCard(
                    request.getPlayerName(),
                    request.getCardUid(),
                    Boolean.TRUE.equals(request.getReplaceExisting()));
            res.setSuccess(true);
            res.setData(dto);
        } catch (CorePlayerCardService.PlayerCardException e) {
            res.setSuccess(false);
            res.setErrorMessage(e.getMessage());
            res.setErrorCode(400);
        }
        return ResponseConvertor.convert(res);
    }

    @PostMapping(value = "/removeCard")
    public ResponseEntity<Result<Boolean>> removeCard(@RequestBody RemoveCardRequest request) {
        Result<Boolean> res = new Result<>();
        try {
            playerCardService.removeCard(request.getPlayerName());
            res.setSuccess(true);
            res.setData(Boolean.TRUE);
        } catch (CorePlayerCardService.PlayerCardException e) {
            res.setSuccess(false);
            res.setErrorMessage(e.getMessage());
            res.setErrorCode(400);
        }
        return ResponseConvertor.convert(res);
    }

    @GetMapping(value = "/getPlayerCards")
    public ResponseEntity<Result<List<PlayerCardDTO>>> getPlayerCards(
            @RequestParam(required = false) String keyword) {
        Result<List<PlayerCardDTO>> res = new Result<>();
        res.setSuccess(true);
        res.setData(playerCardService.getPlayerCards(keyword));
        return ResponseConvertor.convert(res);
    }
}
