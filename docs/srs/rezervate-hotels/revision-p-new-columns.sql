-- Revision P (15.9, 15.10, 23.7): contact details, consent for offers and offers by email.
ALTER TABLE consents ADD COLUMN source VARCHAR(16) CHECK (source IN ('booking_page','checkin','new_booking','arrival','guide','import'));
ALTER TABLE consents ADD COLUMN property_id BIGINT REFERENCES properties(id);
ALTER TABLE consents ADD COLUMN recorded_by BIGINT REFERENCES users(id);
ALTER TABLE guests ADD COLUMN email_bad_at TIMESTAMPTZ;  -- refused or reported; empty again when the address changes
ALTER TABLE reservations ADD COLUMN contact_asked_at TIMESTAMPTZ;  -- the guide card was saved or closed
ALTER TABLE broadcast_campaigns ADD COLUMN channel VARCHAR(16) NOT NULL DEFAULT 'whatsapp' CHECK (channel IN ('whatsapp','email','email_first'));
ALTER TABLE broadcast_campaigns ADD COLUMN email_content JSONB;
ALTER TABLE broadcast_campaigns ALTER COLUMN whatsapp_template_id DROP NOT NULL;
ALTER TABLE broadcast_campaigns ADD CONSTRAINT broadcast_campaigns_template_check CHECK (channel = 'email' OR whatsapp_template_id IS NOT NULL);
ALTER TABLE broadcast_campaigns ADD CONSTRAINT broadcast_campaigns_email_check CHECK (channel = 'whatsapp' OR email_content IS NOT NULL);
ALTER TABLE broadcast_recipients ALTER COLUMN whatsapp_e164 DROP NOT NULL;
ALTER TABLE broadcast_recipients ADD COLUMN email VARCHAR(190);
ALTER TABLE broadcast_recipients ADD COLUMN channel VARCHAR(8) NOT NULL DEFAULT 'whatsapp' CHECK (channel IN ('whatsapp','email'));
ALTER TABLE broadcast_recipients DROP CONSTRAINT broadcast_recipients_status_check;
ALTER TABLE broadcast_recipients ADD CONSTRAINT broadcast_recipients_status_check CHECK (status IN ('queued','sent','delivered','read','failed','opted_out_skipped','refused','reported'));

