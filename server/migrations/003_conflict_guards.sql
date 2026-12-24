-- 003: extra duplicate / conflict guards.
-- One open deal per customer per property.
CREATE UNIQUE INDEX IF NOT EXISTS deals_open_item_uq
  ON deals(lead_id, COALESCE(plot_id::text, unit_id::text, 'none')) WHERE status = 'open';
-- Replay protection for money-moving requests (Idempotency-Key header).
CREATE TABLE IF NOT EXISTS idempotency_keys (
  key        text NOT NULL,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  route      text NOT NULL,
  status     int  NOT NULL,
  response   jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (key, user_id, route)
);
-- A visit slot can only be taken once per property and start time.
CREATE UNIQUE INDEX IF NOT EXISTS visits_plot_slot_uq ON site_visits(plot_id, scheduled_at) WHERE plot_id IS NOT NULL AND status = 'scheduled';
CREATE UNIQUE INDEX IF NOT EXISTS visits_unit_slot_uq ON site_visits(unit_id, scheduled_at) WHERE unit_id IS NOT NULL AND status = 'scheduled';
-- One live shortlist entry etc. are already unique; protect partner referrals too.
CREATE UNIQUE INDEX IF NOT EXISTS referrals_partner_phone_uq ON referrals(partner_id, right(regexp_replace(phone, '\D', '', 'g'), 10))
  WHERE phone IS NOT NULL AND status <> 'rejected';
