-- Revision K (16.1): a guest can stop review requests.
ALTER TABLE guests ADD COLUMN review_stop_at TIMESTAMPTZ;
