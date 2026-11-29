-- v1.1 Power Features: Radar mode & case studies, Lead CRM/Follow-ups/Context,
-- Chat ROI & Pause, Author Intelligence, and Recent Messages ring buffer for Replay Mode.

ALTER TABLE radars ADD COLUMN mode TEXT NOT NULL DEFAULT 'buyer_intent';
ALTER TABLE radars ADD COLUMN case_studies TEXT NOT NULL DEFAULT '';

ALTER TABLE chats ADD COLUMN messages_scanned INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chats ADD COLUMN leads_found INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chats ADD COLUMN false_leads_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chats ADD COLUMN is_paused INTEGER NOT NULL DEFAULT 0;

ALTER TABLE leads ADD COLUMN crm_stage TEXT NOT NULL DEFAULT 'new';
ALTER TABLE leads ADD COLUMN notes TEXT NOT NULL DEFAULT '';
ALTER TABLE leads ADD COLUMN followup_at TEXT;
ALTER TABLE leads ADD COLUMN followup_sent INTEGER NOT NULL DEFAULT 0;
ALTER TABLE leads ADD COLUMN reply_context TEXT NOT NULL DEFAULT '';
ALTER TABLE leads ADD COLUMN author_lead_count INTEGER NOT NULL DEFAULT 1;
ALTER TABLE leads ADD COLUMN author_chats_count INTEGER NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS idx_leads_crm_stage ON leads(crm_stage, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_followup ON leads(followup_sent, followup_at) WHERE followup_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS author_profiles (
    tg_user_id       INTEGER PRIMARY KEY,
    username         TEXT NOT NULL DEFAULT '',
    display_name     TEXT NOT NULL DEFAULT '',
    chats_seen_json  TEXT NOT NULL DEFAULT '[]',
    total_leads      INTEGER NOT NULL DEFAULT 0,
    false_leads      INTEGER NOT NULL DEFAULT 0,
    is_muted         INTEGER NOT NULL DEFAULT 0,
    last_seen_at     TEXT NOT NULL,
    updated_at       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_author_profiles_muted ON author_profiles(is_muted);

CREATE TABLE IF NOT EXISTS recent_messages (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    tg_chat_id     INTEGER NOT NULL,
    chat_title     TEXT NOT NULL DEFAULT '',
    msg_id         INTEGER NOT NULL,
    reply_to_id    INTEGER NOT NULL DEFAULT 0,
    author_id      INTEGER NOT NULL DEFAULT 0,
    author_name    TEXT NOT NULL DEFAULT '',
    text           TEXT NOT NULL,
    created_at     TEXT NOT NULL,
    UNIQUE(tg_chat_id, msg_id)
);
CREATE INDEX IF NOT EXISTS idx_recent_messages_created ON recent_messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_recent_messages_chat ON recent_messages(tg_chat_id, msg_id DESC);
