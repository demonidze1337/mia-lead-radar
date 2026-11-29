package sqlite

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/demonidze1337/mia-lead-radar/internal/domain"
	"github.com/demonidze1337/mia-lead-radar/internal/storage"
)

func (s *SQLiteStore) UpsertAuthorActivity(ctx context.Context, tgUserID int64, username, displayName string, tgChatID int64, isLead bool, now time.Time) (domain.AuthorProfile, error) {
	if tgUserID <= 0 {
		return domain.AuthorProfile{}, nil
	}
	var out domain.AuthorProfile
	err := s.WithTx(ctx, func(tx storage.Store) error {
		bound := tx.(*SQLiteStore)
		ts := normalizeTime(now)
		existing, err := bound.GetAuthorProfile(ctx, tgUserID)
		if err != nil && !errors.Is(err, domain.ErrNotFound) {
			return err
		}
		chats := existing.ChatsSeen
		if tgChatID != 0 && !containsInt64(chats, tgChatID) {
			chats = append(chats, tgChatID)
		}
		if chats == nil {
			chats = []int64{}
		}
		if username == "" {
			username = existing.Username
		}
		if displayName == "" {
			displayName = existing.DisplayName
		}
		totalLeads := existing.TotalLeads
		if isLead {
			totalLeads++
		}
		chatsJSON, err := marshalJSON(chats)
		if err != nil {
			return err
		}
		_, err = bound.exec.ExecContext(ctx, `INSERT INTO author_profiles(
			tg_user_id, username, display_name, chats_seen_json, total_leads, false_leads, is_muted, last_seen_at, updated_at)
			VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)
			ON CONFLICT(tg_user_id) DO UPDATE SET
				username = excluded.username,
				display_name = excluded.display_name,
				chats_seen_json = excluded.chats_seen_json,
				total_leads = excluded.total_leads,
				last_seen_at = excluded.last_seen_at,
				updated_at = excluded.updated_at`,
			tgUserID, username, displayName, chatsJSON, totalLeads, existing.FalseLeads,
			boolToInt(existing.IsMuted), formatTime(ts), formatTime(nowUTC()))
		if err != nil {
			return fmt.Errorf("sqlite: upsert author profile: %w", err)
		}
		out, err = bound.GetAuthorProfile(ctx, tgUserID)
		return err
	})
	return out, err
}

func (s *SQLiteStore) GetAuthorProfile(ctx context.Context, tgUserID int64) (domain.AuthorProfile, error) {
	if tgUserID <= 0 {
		return domain.AuthorProfile{}, domain.ErrNotFound
	}
	var p domain.AuthorProfile
	var chatsRaw, lastSeenRaw, updatedRaw string
	var muted int
	err := s.exec.QueryRowContext(ctx, `SELECT tg_user_id, username, display_name, chats_seen_json,
		total_leads, false_leads, is_muted, last_seen_at, updated_at
		FROM author_profiles WHERE tg_user_id = ?`, tgUserID).
		Scan(&p.TGUserID, &p.Username, &p.DisplayName, &chatsRaw, &p.TotalLeads, &p.FalseLeads,
			&muted, &lastSeenRaw, &updatedRaw)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return domain.AuthorProfile{}, notFound("author_profile", tgUserID)
		}
		return domain.AuthorProfile{}, fmt.Errorf("sqlite: get author profile: %w", err)
	}
	p.IsMuted = muted != 0
	if chatsRaw != "" {
		_ = json.Unmarshal([]byte(chatsRaw), &p.ChatsSeen)
	}
	if p.ChatsSeen == nil {
		p.ChatsSeen = []int64{}
	}
	if p.LastSeenAt, err = scanTime(lastSeenRaw); err != nil {
		return domain.AuthorProfile{}, err
	}
	if p.UpdatedAt, err = scanTime(updatedRaw); err != nil {
		return domain.AuthorProfile{}, err
	}
	return p, nil
}

func (s *SQLiteStore) IncrementAuthorFalseLead(ctx context.Context, tgUserID int64, autoMuteThreshold int) (domain.AuthorProfile, error) {
	if tgUserID <= 0 {
		return domain.AuthorProfile{}, nil
	}
	if autoMuteThreshold <= 0 {
		autoMuteThreshold = 3
	}
	var out domain.AuthorProfile
	err := s.WithTx(ctx, func(tx storage.Store) error {
		bound := tx.(*SQLiteStore)
		now := nowUTC()
		_, err := bound.exec.ExecContext(ctx, `INSERT INTO author_profiles(
			tg_user_id, chats_seen_json, total_leads, false_leads, is_muted, last_seen_at, updated_at)
			VALUES(?, '[]', 0, 1, CASE WHEN 1 >= ? THEN 1 ELSE 0 END, ?, ?)
			ON CONFLICT(tg_user_id) DO UPDATE SET
				false_leads = false_leads + 1,
				is_muted = CASE WHEN (false_leads + 1) >= ? THEN 1 ELSE is_muted END,
				updated_at = excluded.updated_at`,
			tgUserID, autoMuteThreshold, formatTime(now), formatTime(now), autoMuteThreshold)
		if err != nil {
			return fmt.Errorf("sqlite: increment author false lead: %w", err)
		}
		out, err = bound.GetAuthorProfile(ctx, tgUserID)
		return err
	})
	return out, err
}

func (s *SQLiteStore) SetAuthorMuted(ctx context.Context, tgUserID int64, muted bool) error {
	if tgUserID <= 0 {
		return nil
	}
	now := nowUTC()
	_, err := s.exec.ExecContext(ctx, `INSERT INTO author_profiles(
		tg_user_id, chats_seen_json, total_leads, false_leads, is_muted, last_seen_at, updated_at)
		VALUES(?, '[]', 0, 0, ?, ?, ?)
		ON CONFLICT(tg_user_id) DO UPDATE SET is_muted = excluded.is_muted, updated_at = excluded.updated_at`,
		tgUserID, boolToInt(muted), formatTime(now), formatTime(now))
	if err != nil {
		return fmt.Errorf("sqlite: set author muted: %w", err)
	}
	return nil
}

func (s *SQLiteStore) SaveRecentMessage(ctx context.Context, msg domain.RecentMessage, keepLatest int) error {
	if msg.TGChatID == 0 || msg.MsgID == 0 || msg.Text == "" {
		return nil
	}
	if keepLatest <= 0 {
		keepLatest = 500
	}
	ts := normalizeTime(msg.CreatedAt)
	_, err := s.exec.ExecContext(ctx, `INSERT INTO recent_messages(
		tg_chat_id, chat_title, msg_id, reply_to_id, author_id, author_name, text, created_at)
		VALUES(?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT(tg_chat_id, msg_id) DO NOTHING`,
		msg.TGChatID, msg.ChatTitle, msg.MsgID, msg.ReplyToID, msg.AuthorID, msg.AuthorName, msg.Text, formatTime(ts))
	if err != nil {
		return fmt.Errorf("sqlite: save recent message: %w", err)
	}
	_, _ = s.exec.ExecContext(ctx, `DELETE FROM recent_messages WHERE id NOT IN (
		SELECT id FROM recent_messages ORDER BY id DESC LIMIT ?
	)`, keepLatest)
	return nil
}

func (s *SQLiteStore) ListRecentMessages(ctx context.Context, limit int) ([]domain.RecentMessage, error) {
	rows, err := s.exec.QueryContext(ctx, `SELECT id, tg_chat_id, chat_title, msg_id, reply_to_id,
		author_id, author_name, text, created_at
		FROM recent_messages ORDER BY id DESC LIMIT ?`, normalizeLimit(limit, 100))
	if err != nil {
		return nil, fmt.Errorf("sqlite: list recent messages: %w", err)
	}
	defer rows.Close()
	out := make([]domain.RecentMessage, 0)
	for rows.Next() {
		var m domain.RecentMessage
		var createdRaw string
		if err := rows.Scan(&m.ID, &m.TGChatID, &m.ChatTitle, &m.MsgID, &m.ReplyToID,
			&m.AuthorID, &m.AuthorName, &m.Text, &createdRaw); err != nil {
			return nil, fmt.Errorf("sqlite: scan recent message: %w", err)
		}
		if t, err := scanTime(createdRaw); err == nil {
			m.CreatedAt = t
		}
		out = append(out, m)
	}
	return out, rows.Err()
}

func (s *SQLiteStore) GetRecentMessageByChatMsg(ctx context.Context, tgChatID int64, msgID int) (domain.RecentMessage, error) {
	if tgChatID == 0 || msgID <= 0 {
		return domain.RecentMessage{}, domain.ErrNotFound
	}
	var m domain.RecentMessage
	var createdRaw string
	err := s.exec.QueryRowContext(ctx, `SELECT id, tg_chat_id, chat_title, msg_id, reply_to_id,
		author_id, author_name, text, created_at
		FROM recent_messages WHERE tg_chat_id = ? AND msg_id = ? LIMIT 1`, tgChatID, msgID).
		Scan(&m.ID, &m.TGChatID, &m.ChatTitle, &m.MsgID, &m.ReplyToID,
			&m.AuthorID, &m.AuthorName, &m.Text, &createdRaw)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return domain.RecentMessage{}, domain.ErrNotFound
		}
		return domain.RecentMessage{}, fmt.Errorf("sqlite: get recent message: %w", err)
	}
	if t, err := scanTime(createdRaw); err == nil {
		m.CreatedAt = t
	}
	return m, nil
}

func containsInt64(slice []int64, target int64) bool {
	for _, v := range slice {
		if v == target {
			return true
		}
	}
	return false
}
