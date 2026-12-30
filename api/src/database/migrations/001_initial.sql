-- Vouch handover | design reference for an empty, selected MySQL database.
-- No account seeds, DROP statements or server-wide changes. DDL commits implicitly.
-- Set the same character set, UTC time zone and strict SQL mode on app connections.
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;
SET SESSION time_zone = '+00:00';
SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ZERO_DATE,NO_ZERO_IN_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';

CREATE TABLE hotel (
    hotel_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    hotel_uuid CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    hotel_code VARCHAR(100) COLLATE utf8mb4_bin NOT NULL,
    hotel_name VARCHAR(180) NOT NULL,
    hotel_timezone VARCHAR(64) NOT NULL,
    hotel_created_datetime DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    hotel_updated_datetime DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (hotel_id),
    UNIQUE KEY uq_hotel_uuid (hotel_uuid),
    UNIQUE KEY uq_hotel_code (hotel_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE hotel_user (
    user_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_uuid CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    user_hotel_id BIGINT UNSIGNED NOT NULL,
    user_name VARCHAR(150) NOT NULL,
    user_email VARCHAR(254) COLLATE utf8mb4_bin NOT NULL,
    user_password_hash VARCHAR(255) CHARACTER SET ascii NOT NULL,
    user_is_active TINYINT(1) NOT NULL DEFAULT 1,
    user_last_login_datetime DATETIME(3) NULL,
    user_created_datetime DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    user_updated_datetime DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (user_id),
    UNIQUE KEY uq_user_uuid (user_uuid),
    UNIQUE KEY uq_user_hotel_email (user_hotel_id, user_email),
    UNIQUE KEY uq_user_hotel_id (user_hotel_id, user_id),
    CONSTRAINT fk_user_hotel FOREIGN KEY (user_hotel_id) REFERENCES hotel (hotel_id)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Technical session storage for authenticated managers only.
CREATE TABLE hotel_session (
    session_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    session_key_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    session_hotel_id BIGINT UNSIGNED NOT NULL,
    session_user_id BIGINT UNSIGNED NOT NULL,
    session_data JSON NOT NULL,
    session_expires_datetime DATETIME(3) NOT NULL,
    session_created_datetime DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    session_updated_datetime DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (session_id),
    UNIQUE KEY uq_session_key_hash (session_key_hash),
    KEY ix_session_expiry (session_expires_datetime),
    KEY ix_session_owner (session_hotel_id, session_user_id),
    CONSTRAINT fk_session_user FOREIGN KEY (session_hotel_id, session_user_id)
        REFERENCES hotel_user (user_hotel_id, user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Append-only evidence. Prose may have a known shift without a clock time.
CREATE TABLE `event` (
    event_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    event_uuid CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    event_hotel_id BIGINT UNSIGNED NOT NULL,
    event_source_kind ENUM('structured','prose') NOT NULL,
    event_source_ref VARCHAR(160) COLLATE utf8mb4_bin NOT NULL,
    event_revision INT UNSIGNED NOT NULL DEFAULT 1,
    event_type VARCHAR(80) NOT NULL,
    event_room_number VARCHAR(32) NULL,
    event_source_status VARCHAR(64) NULL,
    event_original_text MEDIUMTEXT NOT NULL,
    event_occurred_datetime DATETIME(3) NULL,
    event_shift_date DATE NOT NULL COMMENT 'Local date on which the night shift began',
    event_created_datetime DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (event_id),
    UNIQUE KEY uq_event_uuid (event_uuid),
    UNIQUE KEY uq_event_source (event_hotel_id, event_source_ref, event_revision),
    UNIQUE KEY uq_event_hotel_id (event_hotel_id, event_id),
    KEY ix_event_shift (event_hotel_id, event_shift_date, event_occurred_datetime),
    CONSTRAINT fk_event_hotel FOREIGN KEY (event_hotel_id) REFERENCES hotel (hotel_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A room number alone does not identify an issue or a stay.
CREATE TABLE issue (
    issue_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    issue_uuid CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    issue_hotel_id BIGINT UNSIGNED NOT NULL,
    issue_category VARCHAR(80) NOT NULL,
    issue_room_number VARCHAR(32) NULL,
    issue_subject VARCHAR(255) NOT NULL,
    issue_stay_ref VARCHAR(128) COLLATE utf8mb4_bin NULL,
    issue_created_datetime DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (issue_id),
    UNIQUE KEY uq_issue_uuid (issue_uuid),
    UNIQUE KEY uq_issue_hotel_id (issue_hotel_id, issue_id),
    KEY ix_issue_match (issue_hotel_id, issue_category, issue_room_number, issue_stay_ref),
    CONSTRAINT fk_issue_hotel FOREIGN KEY (issue_hotel_id) REFERENCES hotel (hotel_id)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE issue_log (
    log_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    log_hotel_id BIGINT UNSIGNED NOT NULL,
    log_issue_id BIGINT UNSIGNED NOT NULL,
    log_event_id BIGINT UNSIGNED NOT NULL,
    log_status ENUM('open','pending','resolved','reopened','uncertain') NOT NULL,
    log_review_reason TEXT NULL,
    log_created_datetime DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (log_id),
    UNIQUE KEY uq_log_link (log_hotel_id, log_issue_id, log_event_id),
    KEY ix_log_event (log_hotel_id, log_event_id),
    CONSTRAINT fk_log_issue FOREIGN KEY (log_hotel_id, log_issue_id)
        REFERENCES issue (issue_hotel_id, issue_id),
    CONSTRAINT fk_log_event FOREIGN KEY (log_hotel_id, log_event_id)
        REFERENCES `event` (event_hotel_id, event_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One immutable snapshot per save. More than one save per morning is allowed.
CREATE TABLE handover (
    handover_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    handover_uuid CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    handover_hotel_id BIGINT UNSIGNED NOT NULL,
    handover_user_id BIGINT UNSIGNED NOT NULL,
    handover_morning_date DATE NOT NULL,
    handover_timezone VARCHAR(64) NOT NULL,
    handover_cutoff_datetime DATETIME(3) NOT NULL COMMENT '07:00 local time converted to UTC',
    handover_status ENUM('ready','needs_review') NOT NULL,
    handover_warnings JSON NOT NULL,
    handover_created_datetime DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (handover_id),
    UNIQUE KEY uq_handover_uuid (handover_uuid),
    UNIQUE KEY uq_handover_hotel_id (handover_hotel_id, handover_id),
    KEY ix_handover_date (handover_hotel_id, handover_morning_date, handover_created_datetime),
    KEY ix_handover_author (handover_hotel_id, handover_user_id),
    CONSTRAINT fk_handover_author FOREIGN KEY (handover_hotel_id, handover_user_id)
        REFERENCES hotel_user (user_hotel_id, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE handover_detail (
    detail_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    detail_hotel_id BIGINT UNSIGNED NOT NULL,
    detail_handover_id BIGINT UNSIGNED NOT NULL,
    detail_issue_id BIGINT UNSIGNED NOT NULL,
    detail_position INT UNSIGNED NOT NULL,
    detail_description TEXT NOT NULL,
    detail_priority ENUM('act','pending','fyi') NOT NULL,
    detail_state ENUM('still_open','newly_resolved','new_tonight','resolved_earlier') NOT NULL,
    PRIMARY KEY (detail_id),
    UNIQUE KEY uq_detail_position (detail_handover_id, detail_position),
    UNIQUE KEY uq_detail_issue_id (detail_hotel_id, detail_issue_id, detail_id),
    KEY ix_detail_report (detail_hotel_id, detail_handover_id),
    CONSTRAINT fk_detail_report FOREIGN KEY (detail_hotel_id, detail_handover_id)
        REFERENCES handover (handover_hotel_id, handover_id),
    CONSTRAINT fk_detail_issue FOREIGN KEY (detail_hotel_id, detail_issue_id)
        REFERENCES issue (issue_hotel_id, issue_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Both foreign keys share the same hotel and issue, even for multi-source items.
CREATE TABLE handover_detail_reference (
    reference_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    reference_hotel_id BIGINT UNSIGNED NOT NULL,
    reference_issue_id BIGINT UNSIGNED NOT NULL,
    reference_detail_id BIGINT UNSIGNED NOT NULL,
    reference_event_id BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (reference_id),
    UNIQUE KEY uq_reference_pair (reference_detail_id, reference_event_id),
    KEY ix_reference_item (reference_hotel_id, reference_issue_id, reference_detail_id),
    KEY ix_reference_log (reference_hotel_id, reference_issue_id, reference_event_id),
    CONSTRAINT fk_reference_item FOREIGN KEY (reference_hotel_id, reference_issue_id, reference_detail_id)
        REFERENCES handover_detail (detail_hotel_id, detail_issue_id, detail_id),
    CONSTRAINT fk_reference_log FOREIGN KEY (reference_hotel_id, reference_issue_id, reference_event_id)
        REFERENCES issue_log (log_hotel_id, log_issue_id, log_event_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
