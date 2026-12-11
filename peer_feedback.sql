-- Draft SQLite schema for the written part of a completed MindAlly debrief.
-- session_id is an opaque reference to a fictional role-play session.
-- author_slot is the author's seat in the pair. The other seat receives the feedback.
-- The app checks session completion and seat access before writing or serving feedback.
-- The app deletes the session's feedback when its debrief ends.

CREATE TABLE peer_feedback (
    session_id TEXT NOT NULL CHECK (length(trim(session_id)) > 0),
    author_slot INTEGER NOT NULL CHECK (author_slot IN (1, 2)),
    what_worked TEXT,
    next_step TEXT,
    PRIMARY KEY (session_id, author_slot),
    CHECK (
        length(trim(coalesce(what_worked, ''), ' ' || char(9) || char(10) || char(13))) > 0
        OR length(trim(coalesce(next_step, ''), ' ' || char(9) || char(10) || char(13))) > 0
    )
);
