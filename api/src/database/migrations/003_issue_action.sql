-- Manager actions are independent of source events and saved report snapshots.
CREATE TABLE issue_action (
    action_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    action_uuid CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    action_hotel_id BIGINT UNSIGNED NOT NULL,
    action_issue_id BIGINT UNSIGNED NOT NULL,
    action_user_id BIGINT UNSIGNED NOT NULL,
    action_morning_date DATE NOT NULL,
    action_source_ref VARCHAR(160) COLLATE utf8mb4_bin NOT NULL,
    action_status ENUM('acknowledged','in_progress','resolved','reopened') NOT NULL,
    action_note VARCHAR(1000) NOT NULL,
    action_created_datetime DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (action_id),
    UNIQUE KEY uq_action_uuid (action_uuid),
    KEY ix_action_issue (action_hotel_id, action_issue_id, action_morning_date, action_id),
    KEY ix_action_author (action_hotel_id, action_user_id),
    CONSTRAINT fk_action_issue FOREIGN KEY (action_hotel_id, action_issue_id)
        REFERENCES issue (issue_hotel_id, issue_id),
    CONSTRAINT fk_action_author FOREIGN KEY (action_hotel_id, action_user_id)
        REFERENCES hotel_user (user_hotel_id, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
