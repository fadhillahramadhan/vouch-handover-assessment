ALTER TABLE issue
    ADD COLUMN issue_thread_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
    ADD UNIQUE KEY uq_issue_thread (issue_hotel_id, issue_thread_key);

ALTER TABLE `event`
    ADD COLUMN event_morning_date DATE NULL AFTER event_shift_date,
    ADD COLUMN event_raw_timestamp VARCHAR(42) NULL AFTER event_occurred_datetime;

ALTER TABLE handover_detail
    ADD COLUMN detail_note MEDIUMTEXT NULL AFTER detail_description,
    ADD COLUMN detail_display_room VARCHAR(32) NULL AFTER detail_note;

ALTER TABLE handover_detail_reference
    ADD COLUMN reference_position INT UNSIGNED NOT NULL DEFAULT 0;
