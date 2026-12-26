-- New columns of sections 13, 14 and 23. The base schema already has the channel, chat and message tables.
ALTER TABLE reservations ADD COLUMN channel_name VARCHAR(40);
ALTER TABLE reservations ADD COLUMN channel_payment_collect VARCHAR(16) CHECK (channel_payment_collect IN ('property','site'));
ALTER TABLE channel_webhook_events ADD COLUMN acknowledged_at TIMESTAMPTZ;
ALTER TABLE conflicts ALTER COLUMN unit_id DROP NOT NULL;
ALTER TABLE conflicts ADD COLUMN channel_connection_id BIGINT REFERENCES channel_connections(id) ON DELETE CASCADE;
ALTER TABLE ai_conversations ADD COLUMN proven_at TIMESTAMPTZ;
ALTER TABLE ai_conversations ADD COLUMN followup_at TIMESTAMPTZ;
ALTER TABLE ai_agent_configs ADD COLUMN monthly_answer_limit INTEGER;
ALTER TABLE promo_codes ADD COLUMN chat_offer BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE staff_alerts DROP CONSTRAINT staff_alerts_kind_check;
ALTER TABLE staff_alerts ADD CONSTRAINT staff_alerts_kind_check CHECK (kind IN ('guest_request','paid_needs_rebooking','amount_mismatch',
    'late_payment','unknown_payment','balance_overdue','data_check','closed_room_booked','day_not_closed','booking_site_problem','chat_handover'));
ALTER TABLE message_logs ADD COLUMN send_key VARCHAR(160);
ALTER TABLE consents DROP CONSTRAINT consents_type_check;
ALTER TABLE consents ADD CONSTRAINT consents_type_check CHECK (type IN ('terms','marketing','house_rules','whatsapp'));
CREATE UNIQUE INDEX message_logs_send_key ON message_logs (account_id, send_key) WHERE send_key IS NOT NULL;
ALTER TABLE automation_workflows DROP CONSTRAINT automation_workflows_trigger_event_check;
ALTER TABLE automation_workflows ADD CONSTRAINT automation_workflows_trigger_event_check CHECK (trigger_event IN
    ('hold_abandoned','booking_confirmed','pre_arrival_t7','pre_arrival_t3','pre_arrival_t2','checked_in_welcome',
     'daily_breakfast_cutoff','pre_checkout_folio','post_checkout_review'));
