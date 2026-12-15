package com.badminton.core.player;

import com.badminton.core.session.CoreSession;
import com.badminton.entity.AvailablePlayer;
import com.badminton.entity.Player;
import com.badminton.entity.Session;
import com.badminton.model.dto.player.CardCheckinResult;
import com.badminton.model.dto.player.PlayerCardDTO;
import com.badminton.repository.AvailablePlayerRepository;
import com.badminton.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CorePlayerCardServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private AvailablePlayerRepository availablePlayerRepository;

    @Mock
    private CoreSession coreSession;

    private CorePlayerCardService service;
    private Session session;

    @BeforeEach
    void setUp() {
        service = new CorePlayerCardService();
        ReflectionTestUtils.setField(service, "userRepository", userRepository);
        ReflectionTestUtils.setField(service, "availablePlayerRepository", availablePlayerRepository);
        ReflectionTestUtils.setField(service, "coreSession", coreSession);

        session = new Session();
        session.setSessionId(3);

        lenient().when(coreSession.findListCurrentSession()).thenReturn(List.of(session));
        lenient().when(coreSession.getUTCPlus7Instant()).thenReturn(Instant.now());
        lenient().when(availablePlayerRepository.save(any(AvailablePlayer.class)))
                .thenAnswer(invocation -> {
                    AvailablePlayer ava = invocation.getArgument(0);
                    ava.setAvaId(55L);
                    return ava;
                });
        lenient().when(userRepository.save(any(Player.class)))
                .thenAnswer(invocation -> {
                    Player p = invocation.getArgument(0);
                    if (p.getPlayerId() == 0) {
                        p.setPlayerId(9);
                    }
                    return p;
                });
    }

    private Player player(int id, String name, String cardUid) {
        Player p = new Player(name, name);
        p.setPlayerId(id);
        p.setCardUid(cardUid);
        return p;
    }

    @Test
    void checkInByCardUnknownUidReturnsCardNotAssigned() {
        when(userRepository.findByCardUid("A1B2C3D4")).thenReturn(Optional.empty());

        CardCheckinResult result = service.checkInByCard(" a1b2c3d4 ");

        assertEquals(CorePlayerCardService.STATUS_CARD_NOT_ASSIGNED, result.getStatus());
        assertEquals("A1B2C3D4", result.getCardUid());
        verify(availablePlayerRepository, never()).save(any());
    }

    @Test
    void checkInByCardValidCardAddsPlayerToCurrentSession() {
        Player an = player(7, "An", "A1B2C3D4");
        when(userRepository.findByCardUid("A1B2C3D4")).thenReturn(Optional.of(an));
        when(availablePlayerRepository.findAllBySessionAndPlayerAndLeaveTimeIsNull(session, an))
                .thenReturn(List.of());

        CardCheckinResult result = service.checkInByCard("a1b2c3d4");

        assertEquals(CorePlayerCardService.STATUS_CHECKED_IN, result.getStatus());
        assertEquals("An", result.getPlayerName());
        assertEquals(7, result.getPlayerId());
        assertEquals(55L, result.getAvaId());
        assertNotNull(result.getCheckedInAt());
        verify(availablePlayerRepository).save(any(AvailablePlayer.class));
    }

    @Test
    void checkInByCardAlreadyActivePlayerReturnsAlreadyCheckedIn() {
        Player an = player(7, "An", "A1B2C3D4");
        AvailablePlayer active = new AvailablePlayer(an, session);
        active.setAvaId(42L);
        when(userRepository.findByCardUid("A1B2C3D4")).thenReturn(Optional.of(an));
        when(availablePlayerRepository.findAllBySessionAndPlayerAndLeaveTimeIsNull(session, an))
                .thenReturn(List.of(active));

        CardCheckinResult result = service.checkInByCard("A1B2C3D4");

        assertEquals(CorePlayerCardService.STATUS_ALREADY_CHECKED_IN, result.getStatus());
        assertEquals(42L, result.getAvaId());
        verify(availablePlayerRepository, never()).save(any());
    }

    @Test
    void checkInByCardCreatesSessionWhenNoneIsActive() {
        Player an = player(7, "An", "A1B2C3D4");
        when(userRepository.findByCardUid("A1B2C3D4")).thenReturn(Optional.of(an));
        when(coreSession.findListCurrentSession())
                .thenReturn(List.of())
                .thenReturn(List.of(session));
        when(availablePlayerRepository.findAllBySessionAndPlayerAndLeaveTimeIsNull(session, an))
                .thenReturn(List.of());

        CardCheckinResult result = service.checkInByCard("A1B2C3D4");

        assertEquals(CorePlayerCardService.STATUS_CHECKED_IN, result.getStatus());
        verify(coreSession).checkAndCreateNewSession();
    }

    @Test
    void checkInByCardSessionErrorWhenSessionCannotBeCreated() {
        Player an = player(7, "An", "A1B2C3D4");
        when(userRepository.findByCardUid("A1B2C3D4")).thenReturn(Optional.of(an));
        when(coreSession.findListCurrentSession()).thenReturn(List.of());

        CardCheckinResult result = service.checkInByCard("A1B2C3D4");

        assertEquals(CorePlayerCardService.STATUS_SESSION_ERROR, result.getStatus());
        verify(availablePlayerRepository, never()).save(any());
    }

    @Test
    void assignCardCreatesNewPlayerWithNormalizedUid() {
        when(userRepository.findAllByPlayerName("Bình")).thenReturn(List.of());
        when(userRepository.findByCardUid("ABCD1234")).thenReturn(Optional.empty());

        PlayerCardDTO dto = service.assignCard(" Bình ", " abcd1234 ", false);

        assertEquals("Bình", dto.getPlayerName());
        assertEquals("ABCD1234", dto.getCardUid());
        assertEquals(9, dto.getPlayerId());
        verify(userRepository).save(any(Player.class));
    }

    @Test
    void assignCardToExistingPlayerWithoutCardSucceeds() {
        Player an = player(7, "An", null);
        when(userRepository.findAllByPlayerName("An")).thenReturn(List.of(an));
        when(userRepository.findByCardUid("ABCD1234")).thenReturn(Optional.empty());

        PlayerCardDTO dto = service.assignCard("An", "ABCD1234", false);

        assertEquals(7, dto.getPlayerId());
        assertEquals("ABCD1234", dto.getCardUid());
        assertEquals("ABCD1234", an.getCardUid());
    }

    @Test
    void assignCardRejectsCardOwnedByAnotherPlayer() {
        Player an = player(7, "An", null);
        Player binh = player(8, "Bình", "ABCD1234");
        when(userRepository.findAllByPlayerName("An")).thenReturn(List.of(an));
        when(userRepository.findByCardUid("ABCD1234")).thenReturn(Optional.of(binh));

        CorePlayerCardService.PlayerCardException ex = assertThrows(
                CorePlayerCardService.PlayerCardException.class,
                () -> service.assignCard("An", "ABCD1234", true));

        assertTrue(ex.getMessage().contains("Bình"));
        verify(userRepository, never()).save(any());
    }

    @Test
    void assignCardRejectsReplacingExistingCardUnlessReplaceRequested() {
        Player an = player(7, "An", "OLD11111");
        when(userRepository.findAllByPlayerName("An")).thenReturn(List.of(an));
        when(userRepository.findByCardUid("NEW22222")).thenReturn(Optional.empty());

        CorePlayerCardService.PlayerCardException ex = assertThrows(
                CorePlayerCardService.PlayerCardException.class,
                () -> service.assignCard("An", "NEW22222", false));

        assertTrue(ex.getMessage().contains("OLD11111"));
        assertEquals("OLD11111", an.getCardUid());
        verify(userRepository, never()).save(any());
    }

    @Test
    void assignCardWithReplaceExistingOverwritesOldCard() {
        Player an = player(7, "An", "OLD11111");
        when(userRepository.findAllByPlayerName("An")).thenReturn(List.of(an));
        when(userRepository.findByCardUid("NEW22222")).thenReturn(Optional.empty());

        PlayerCardDTO dto = service.assignCard("An", "NEW22222", true);

        assertEquals("NEW22222", dto.getCardUid());
        assertEquals("NEW22222", an.getCardUid());
        verify(userRepository).save(an);
    }

    @Test
    void assignCardRejectsBlankNameOrUid() {
        assertThrows(CorePlayerCardService.PlayerCardException.class,
                () -> service.assignCard("  ", "ABCD1234", false));
        assertThrows(CorePlayerCardService.PlayerCardException.class,
                () -> service.assignCard("An", "  ", false));
    }

    @Test
    void removeCardClearsPlayerCard() {
        Player an = player(7, "An", "ABCD1234");
        when(userRepository.findAllByPlayerName("An")).thenReturn(List.of(an));

        service.removeCard("An");

        assertNull(an.getCardUid());
        verify(userRepository).save(an);
    }

    @Test
    void removeCardUnknownPlayerThrows() {
        when(userRepository.findAllByPlayerName("Nobody")).thenReturn(List.of());

        assertThrows(CorePlayerCardService.PlayerCardException.class,
                () -> service.removeCard("Nobody"));
        verifyNoInteractions(availablePlayerRepository);
    }

    @Test
    void getPlayerCardsFiltersByKeyword() {
        Player an = player(7, "An", "ABCD1234");
        Player binh = player(8, "Bình", null);
        when(userRepository.findAll()).thenReturn(List.of(binh, an));

        List<PlayerCardDTO> all = service.getPlayerCards(null);
        assertEquals(List.of("An", "Bình"), all.stream().map(PlayerCardDTO::getPlayerName).toList());

        List<PlayerCardDTO> byName = service.getPlayerCards("binh");
        assertEquals(1, byName.size());
        assertEquals("Bình", byName.getFirst().getPlayerName());

        List<PlayerCardDTO> byCard = service.getPlayerCards("abcd");
        assertEquals(1, byCard.size());
        assertEquals("An", byCard.getFirst().getPlayerName());
    }
}
