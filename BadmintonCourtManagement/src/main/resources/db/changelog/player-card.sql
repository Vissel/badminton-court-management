-- RFID card check-in: each player may link one physical card (UID read by a
-- USB HID card reader). MySQL unique index allows multiple NULL values, so
-- players without a card remain valid.
ALTER TABLE `player`
    ADD COLUMN `card_uid` VARCHAR(64) DEFAULT NULL,
    ADD UNIQUE INDEX `uk_player_card_uid` (`card_uid`);
