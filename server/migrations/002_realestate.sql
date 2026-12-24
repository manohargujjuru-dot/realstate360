-- 002: real-estate CRM modules (projects, inventory, enquiries, calls, deals,
-- invoices, partners, audit, settings) and the five-role RBAC model.

-- ---------- organisation ----------
CREATE TABLE IF NOT EXISTS branches (
  id      serial PRIMARY KEY,
  name    text NOT NULL UNIQUE,
  city    text,
  address text,
  phone   text,
  active  boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS teams (
  id        serial PRIMARY KEY,
  name      text NOT NULL,
  branch_id int REFERENCES branches(id) ON DELETE SET NULL,
  UNIQUE (name, branch_id)
);

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
UPDATE users SET role = CASE role WHEN 'admin' THEN 'SUPER_ADMIN' WHEN 'manager' THEN 'SALES_MANAGER' WHEN 'sales' THEN 'SALES_AGENT' ELSE role END;
ALTER TABLE users ALTER COLUMN role SET DEFAULT 'SALES_AGENT';
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('SUPER_ADMIN','SALES_MANAGER','SALES_AGENT','INVENTORY_MANAGER','CHANNEL_PARTNER'));
ALTER TABLE users ADD COLUMN IF NOT EXISTS employee_id text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS designation text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS department text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS branch_id int REFERENCES branches(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS team_id int REFERENCES teams(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS manager_id uuid REFERENCES users(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS users_employee_id_uq ON users(employee_id) WHERE employee_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS role_permissions (
  role       text NOT NULL,
  permission text NOT NULL,
  granted    boolean NOT NULL,
  PRIMARY KEY (role, permission)
);
CREATE TABLE IF NOT EXISTS settings (
  key        text PRIMARY KEY,
  value      jsonb NOT NULL,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS notifications (
  id         bigserial PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       text NOT NULL,
  title      text NOT NULL,
  body       text,
  link       text,
  read_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications(user_id, read_at, created_at DESC);
CREATE TABLE IF NOT EXISTS notification_prefs (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type    text NOT NULL,
  in_app  boolean NOT NULL DEFAULT true,
  email   boolean NOT NULL DEFAULT false,
  PRIMARY KEY (user_id, type)
);
CREATE TABLE IF NOT EXISTS audit_logs (
  id         bigserial PRIMARY KEY,
  user_id    uuid REFERENCES users(id) ON DELETE SET NULL,
  action     text NOT NULL,
  entity     text NOT NULL,
  entity_id  text,
  meta       jsonb NOT NULL DEFAULT '{}',
  ip         text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_entity_idx ON audit_logs(entity, entity_id);
CREATE INDEX IF NOT EXISTS audit_time_idx ON audit_logs(created_at DESC);

-- ---------- projects and inventory ----------
CREATE TABLE IF NOT EXISTS projects (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code           text NOT NULL UNIQUE,
  name           text NOT NULL,
  developer      text,
  location       text,
  address        text,
  description    text,
  type           text NOT NULL DEFAULT 'Residential plots',
  status         text NOT NULL DEFAULT 'Active' CHECK (status IN ('Planning','Active','Completed','On hold','Inactive')),
  land_area_sqft numeric,
  total_units    int,
  amenities      text[] NOT NULL DEFAULT '{}',
  images         text[] NOT NULL DEFAULT '{}',
  layout_image   text,
  branch_id      int REFERENCES branches(id) ON DELETE SET NULL,
  created_by     uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS project_documents (
  id          bigserial PRIMARY KEY,
  project_id  uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name        text NOT NULL,
  url         text NOT NULL,
  kind        text NOT NULL DEFAULT 'document',
  uploaded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
INSERT INTO projects(code, name, location, type, status)
  SELECT 'MEADOWS', 'The Meadows', 'Anandapuram, Visakhapatnam', 'Residential plots', 'Active'
  WHERE NOT EXISTS (SELECT 1 FROM projects);

-- plots become project-scoped: a code is unique per project.
ALTER TABLE plots ADD COLUMN IF NOT EXISTS id uuid DEFAULT gen_random_uuid();
UPDATE plots SET id = gen_random_uuid() WHERE id IS NULL;
ALTER TABLE plots ALTER COLUMN id SET NOT NULL;
ALTER TABLE plots ADD COLUMN IF NOT EXISTS project_id uuid REFERENCES projects(id) ON DELETE RESTRICT;
UPDATE plots SET project_id = (SELECT id FROM projects ORDER BY created_at LIMIT 1) WHERE project_id IS NULL;
ALTER TABLE plots ALTER COLUMN project_id SET NOT NULL;
ALTER TABLE plots ADD COLUMN IF NOT EXISTS depth_ft numeric;
ALTER TABLE plots ADD COLUMN IF NOT EXISTS price_per_sqft numeric;
ALTER TABLE plots ADD COLUMN IF NOT EXISTS geometry jsonb;
ALTER TABLE plots ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE plots DROP CONSTRAINT IF EXISTS plots_status_check;
ALTER TABLE plots ADD CONSTRAINT plots_status_check CHECK (status IN ('available','hold','booked','sold','inactive'));
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS plot_id uuid;
UPDATE bookings b SET plot_id = p.id FROM plots p WHERE p.code = b.plot_code AND b.plot_id IS NULL;
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_plot_code_fkey;
DROP INDEX IF EXISTS bookings_one_live_per_plot;
ALTER TABLE plots DROP CONSTRAINT IF EXISTS plots_pkey;
ALTER TABLE plots ADD PRIMARY KEY (id);
ALTER TABLE plots ADD CONSTRAINT plots_project_code_uq UNIQUE (project_id, code);
ALTER TABLE bookings ADD CONSTRAINT bookings_plot_fk FOREIGN KEY (plot_id) REFERENCES plots(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS plots_project_idx ON plots(project_id, status);

CREATE TABLE IF NOT EXISTS plot_history (
  id          bigserial PRIMARY KEY,
  plot_id     uuid NOT NULL REFERENCES plots(id) ON DELETE CASCADE,
  user_id     uuid REFERENCES users(id) ON DELETE SET NULL,
  from_status text,
  to_status   text,
  note        text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS buildings (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
  name       text NOT NULL,
  type       text NOT NULL DEFAULT 'Apartment' CHECK (type IN ('Apartment','Villa','Commercial')),
  floors     int,
  active     boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, name)
);
CREATE TABLE IF NOT EXISTS units (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id    uuid NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
  building_id   uuid REFERENCES buildings(id) ON DELETE RESTRICT,
  floor         int,
  unit_no       text NOT NULL,
  property_type text NOT NULL DEFAULT 'Apartment' CHECK (property_type IN ('Apartment','Villa','Commercial')),
  listing_type  text NOT NULL DEFAULT 'sale' CHECK (listing_type IN ('sale','rent')),
  bhk           int,
  area_sqft     numeric NOT NULL CHECK (area_sqft > 0),
  price         numeric,
  facing        text,
  floor_plan    text,
  images        text[] NOT NULL DEFAULT '{}',
  amenities     text[] NOT NULL DEFAULT '{}',
  status        text NOT NULL DEFAULT 'available' CHECK (status IN ('available','hold','booked','sold','inactive')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS units_no_uq ON units(project_id, COALESCE(building_id::text, ''), unit_no);
CREATE INDEX IF NOT EXISTS units_project_idx ON units(project_id, status);

-- ---------- tours ----------
CREATE TABLE IF NOT EXISTS tours (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  building_id uuid REFERENCES buildings(id) ON DELETE SET NULL,
  name        text NOT NULL,
  active      boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS tour_scenes (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tour_id   uuid NOT NULL REFERENCES tours(id) ON DELETE CASCADE,
  name      text NOT NULL,
  image_url text NOT NULL,
  position  int NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS tour_hotspots (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scene_id        uuid NOT NULL REFERENCES tour_scenes(id) ON DELETE CASCADE,
  target_scene_id uuid NOT NULL REFERENCES tour_scenes(id) ON DELETE CASCADE,
  yaw             numeric NOT NULL,
  pitch           numeric NOT NULL DEFAULT 0,
  label           text
);

-- ---------- pipeline stages (lead lifecycle) ----------
UPDATE pipeline_stages SET name = 'Site visit' WHERE name = 'Site visit scheduled'
  AND NOT EXISTS (SELECT 1 FROM pipeline_stages WHERE name = 'Site visit');
INSERT INTO pipeline_stages(name, position, color, is_won, is_lost) VALUES
  ('New', 1, '#3b82f6', false, false), ('Contacted', 2, '#06b6d4', false, false),
  ('Qualified', 3, '#8b5cf6', false, false), ('Site visit', 4, '#a855f7', false, false),
  ('Negotiation', 5, '#f59e0b', false, false), ('Booked', 6, '#22c55e', true, false),
  ('Closed won', 7, '#16a34a', true, false), ('Closed lost', 8, '#ef4444', false, true)
  ON CONFLICT (name) DO NOTHING;
UPDATE leads SET stage_id = (SELECT id FROM pipeline_stages WHERE name = 'Site visit')
  WHERE stage_id IN (SELECT id FROM pipeline_stages WHERE name = 'Site visited');
UPDATE leads SET stage_id = (SELECT id FROM pipeline_stages WHERE name = 'Closed lost')
  WHERE stage_id IN (SELECT id FROM pipeline_stages WHERE name = 'Lost');
DELETE FROM pipeline_stages WHERE name IN ('Site visited', 'Lost');
UPDATE pipeline_stages SET position = CASE name
  WHEN 'New' THEN 1 WHEN 'Contacted' THEN 2 WHEN 'Qualified' THEN 3 WHEN 'Site visit' THEN 4
  WHEN 'Negotiation' THEN 5 WHEN 'Booked' THEN 6 WHEN 'Closed won' THEN 7 WHEN 'Closed lost' THEN 8 ELSE position END;

-- ---------- leads ----------
ALTER TABLE leads ADD COLUMN IF NOT EXISTS preferred_location text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS property_type text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS bhk int;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS interest_level text NOT NULL DEFAULT 'warm' CHECK (interest_level IN ('cold','warm','hot'));
ALTER TABLE leads ADD COLUMN IF NOT EXISTS project_id uuid REFERENCES projects(id) ON DELETE SET NULL;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS phone_norm text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS email_norm text;
UPDATE leads SET phone_norm = right(regexp_replace(phone, '\D', '', 'g'), 10) WHERE phone IS NOT NULL AND phone_norm IS NULL AND length(regexp_replace(phone, '\D', '', 'g')) >= 7;
UPDATE leads SET email_norm = lower(email) WHERE email IS NOT NULL AND email_norm IS NULL;
UPDATE leads SET phone_norm = NULL WHERE id IN (SELECT id FROM (SELECT id, row_number() OVER (PARTITION BY phone_norm ORDER BY created_at) rn FROM leads WHERE phone_norm IS NOT NULL) t WHERE rn > 1);
UPDATE leads SET email_norm = NULL WHERE id IN (SELECT id FROM (SELECT id, row_number() OVER (PARTITION BY email_norm ORDER BY created_at) rn FROM leads WHERE email_norm IS NOT NULL) t WHERE rn > 1);
CREATE UNIQUE INDEX IF NOT EXISTS leads_phone_norm_uq ON leads(phone_norm) WHERE phone_norm IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS leads_email_norm_uq ON leads(email_norm) WHERE email_norm IS NOT NULL;

-- ---------- enquiries ----------
CREATE TABLE IF NOT EXISTS enquiries (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name         text NOT NULL,
  phone        text,
  email        text,
  message      text,
  source       text NOT NULL DEFAULT 'website',
  project_id   uuid REFERENCES projects(id) ON DELETE SET NULL,
  status       text NOT NULL DEFAULT 'new' CHECK (status IN ('new','assigned','converted','spam','closed')),
  assigned_to  uuid REFERENCES users(id) ON DELETE SET NULL,
  lead_id      uuid REFERENCES leads(id) ON DELETE SET NULL,
  converted_by uuid REFERENCES users(id) ON DELETE SET NULL,
  converted_at timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS enquiries_status_idx ON enquiries(status, created_at DESC);

-- ---------- calls / follow-ups / visits ----------
CREATE TABLE IF NOT EXISTS calls (
  id                bigserial PRIMARY KEY,
  lead_id           uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  user_id           uuid REFERENCES users(id) ON DELETE SET NULL,
  direction         text NOT NULL DEFAULT 'outbound' CHECK (direction IN ('inbound','outbound')),
  called_at         timestamptz NOT NULL DEFAULT now(),
  duration_seconds  int NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  outcome           text NOT NULL DEFAULT 'connected' CHECK (outcome IN ('connected','no_answer','busy','wrong_number','voicemail','callback')),
  status            text NOT NULL DEFAULT 'completed' CHECK (status IN ('completed','missed','scheduled')),
  notes             text,
  callback_required boolean NOT NULL DEFAULT false,
  callback_at       timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS calls_lead_idx ON calls(lead_id, called_at DESC);
CREATE INDEX IF NOT EXISTS calls_user_idx ON calls(user_id, called_at DESC);

ALTER TABLE tasks ADD COLUMN IF NOT EXISTS completion_notes text;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS reminded_at timestamptz;

ALTER TABLE site_visits ADD COLUMN IF NOT EXISTS project_id uuid REFERENCES projects(id) ON DELETE SET NULL;
ALTER TABLE site_visits ADD COLUMN IF NOT EXISTS plot_id uuid REFERENCES plots(id) ON DELETE SET NULL;
ALTER TABLE site_visits ADD COLUMN IF NOT EXISTS unit_id uuid REFERENCES units(id) ON DELETE SET NULL;
ALTER TABLE site_visits ADD COLUMN IF NOT EXISTS duration_minutes int NOT NULL DEFAULT 60 CHECK (duration_minutes BETWEEN 15 AND 480);
ALTER TABLE site_visits ADD COLUMN IF NOT EXISTS feedback text;
ALTER TABLE site_visits ADD COLUMN IF NOT EXISTS checkin_at timestamptz;
ALTER TABLE site_visits ADD COLUMN IF NOT EXISTS checkin_lat numeric;
ALTER TABLE site_visits ADD COLUMN IF NOT EXISTS checkin_lng numeric;
CREATE INDEX IF NOT EXISTS visits_plot_idx ON site_visits(plot_id, scheduled_at);
CREATE INDEX IF NOT EXISTS visits_unit_idx ON site_visits(unit_id, scheduled_at);

-- ---------- deals ----------
CREATE TABLE IF NOT EXISTS deals (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id         uuid NOT NULL REFERENCES leads(id) ON DELETE RESTRICT,
  project_id      uuid REFERENCES projects(id) ON DELETE SET NULL,
  plot_id         uuid REFERENCES plots(id) ON DELETE SET NULL,
  unit_id         uuid REFERENCES units(id) ON DELETE SET NULL,
  stage           text NOT NULL DEFAULT 'New Inquiry' CHECK (stage IN ('New Inquiry','Site Visit Scheduled','Negotiation','Token / Offer Made','Documentation & Loan','Closed Won','Closed Lost')),
  offer_amount    numeric,
  discount_amount numeric NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  discount_status text NOT NULL DEFAULT 'none' CHECK (discount_status IN ('none','pending','approved','rejected')),
  hold_status     text NOT NULL DEFAULT 'none' CHECK (hold_status IN ('none','pending','approved','rejected')),
  hold_until      timestamptz,
  assigned_to     uuid REFERENCES users(id) ON DELETE SET NULL,
  status          text NOT NULL DEFAULT 'open' CHECK (status IN ('open','won','lost')),
  lost_reason     text,
  notes           text,
  created_by      uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  closed_at       timestamptz,
  CHECK (NOT (plot_id IS NOT NULL AND unit_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS deals_stage_idx ON deals(stage, status);
CREATE INDEX IF NOT EXISTS deals_lead_idx ON deals(lead_id);
CREATE TABLE IF NOT EXISTS deal_stage_history (
  id         bigserial PRIMARY KEY,
  deal_id    uuid NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  from_stage text,
  to_stage   text NOT NULL,
  user_id    uuid REFERENCES users(id) ON DELETE SET NULL,
  note       text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- bookings, invoices, payments ----------
ALTER TABLE bookings ALTER COLUMN plot_code DROP NOT NULL;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS unit_id uuid REFERENCES units(id) ON DELETE RESTRICT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS project_id uuid REFERENCES projects(id) ON DELETE SET NULL;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS deal_id uuid REFERENCES deals(id) ON DELETE SET NULL;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS token_amount numeric NOT NULL DEFAULT 0 CHECK (token_amount >= 0);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS booking_date date NOT NULL DEFAULT current_date;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS cancellation_reason text;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS cancelled_at timestamptz;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS refund_amount numeric NOT NULL DEFAULT 0 CHECK (refund_amount >= 0);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS refund_status text NOT NULL DEFAULT 'none' CHECK (refund_status IN ('none','pending','refunded'));
UPDATE bookings SET project_id = (SELECT project_id FROM plots WHERE plots.id = bookings.plot_id) WHERE project_id IS NULL AND plot_id IS NOT NULL;
ALTER TABLE bookings ADD CONSTRAINT bookings_one_inventory CHECK ((plot_id IS NOT NULL) <> (unit_id IS NOT NULL));
CREATE UNIQUE INDEX IF NOT EXISTS bookings_live_plot_uq ON bookings(plot_id) WHERE plot_id IS NOT NULL AND status <> 'cancelled';
CREATE UNIQUE INDEX IF NOT EXISTS bookings_live_unit_uq ON bookings(unit_id) WHERE unit_id IS NOT NULL AND status <> 'cancelled';
CREATE TABLE IF NOT EXISTS booking_documents (
  id          bigserial PRIMARY KEY,
  booking_id  bigint NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  name        text NOT NULL,
  url         text NOT NULL,
  uploaded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE SEQUENCE IF NOT EXISTS invoice_seq;
CREATE SEQUENCE IF NOT EXISTS receipt_seq;
CREATE TABLE IF NOT EXISTS invoices (
  id          bigserial PRIMARY KEY,
  number      text NOT NULL UNIQUE,
  booking_id  bigint NOT NULL REFERENCES bookings(id) ON DELETE RESTRICT,
  lead_id     uuid NOT NULL REFERENCES leads(id) ON DELETE RESTRICT,
  project_id  uuid REFERENCES projects(id) ON DELETE SET NULL,
  milestone   text NOT NULL DEFAULT 'Installment',
  description text,
  amount      numeric NOT NULL CHECK (amount > 0),
  due_date    date NOT NULL,
  status      text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','partially_paid','paid','overdue','cancelled','refunded')),
  issued_at   timestamptz NOT NULL DEFAULT now(),
  cancelled_at timestamptz,
  created_by  uuid REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS invoices_booking_idx ON invoices(booking_id);
CREATE INDEX IF NOT EXISTS invoices_due_idx ON invoices(status, due_date);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS invoice_id bigint REFERENCES invoices(id) ON DELETE RESTRICT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'payment' CHECK (kind IN ('payment','refund'));
ALTER TABLE payments ADD COLUMN IF NOT EXISTS receipt_no text;
CREATE UNIQUE INDEX IF NOT EXISTS payments_receipt_uq ON payments(receipt_no) WHERE receipt_no IS NOT NULL;
UPDATE payments SET receipt_no = 'RCT-' || to_char(paid_at, 'YYYY') || '-' || lpad(nextval('receipt_seq')::text, 6, '0') WHERE receipt_no IS NULL;
CREATE INDEX IF NOT EXISTS payments_invoice_idx ON payments(invoice_id);

-- ---------- channel partners ----------
CREATE TABLE IF NOT EXISTS partners (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name           text NOT NULL,
  company        text,
  phone          text,
  email          text NOT NULL,
  rera_no        text,
  commission_pct numeric NOT NULL DEFAULT 2 CHECK (commission_pct >= 0 AND commission_pct <= 100),
  status         text NOT NULL DEFAULT 'active' CHECK (status IN ('pending','active','inactive')),
  user_id        uuid UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  branch_id      int REFERENCES branches(id) ON DELETE SET NULL,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS partners_email_uq ON partners(lower(email));
CREATE TABLE IF NOT EXISTS referrals (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id       uuid NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  customer_name    text NOT NULL,
  phone            text,
  email            text,
  project_id       uuid REFERENCES projects(id) ON DELETE SET NULL,
  notes            text,
  status           text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','contacted','qualified','site_visit','booked','rejected','duplicate')),
  lead_id          uuid REFERENCES leads(id) ON DELETE SET NULL,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS commissions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id  uuid NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  referral_id uuid REFERENCES referrals(id) ON DELETE SET NULL,
  booking_id  bigint REFERENCES bookings(id) ON DELETE SET NULL,
  milestone   text NOT NULL DEFAULT 'Booking',
  percent     numeric NOT NULL,
  amount      numeric NOT NULL CHECK (amount >= 0),
  status      text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','paid','cancelled')),
  approved_by uuid REFERENCES users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  paid_at     timestamptz,
  paid_ref    text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS commissions_one_per_booking ON commissions(booking_id, milestone) WHERE booking_id IS NOT NULL AND status <> 'cancelled';
ALTER TABLE leads ADD COLUMN IF NOT EXISTS partner_id uuid REFERENCES partners(id) ON DELETE SET NULL;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS referral_id uuid REFERENCES referrals(id) ON DELETE SET NULL;

-- ---------- matching shortlist ----------
CREATE TABLE IF NOT EXISTS lead_shortlist (
  id         bigserial PRIMARY KEY,
  lead_id    uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  plot_id    uuid REFERENCES plots(id) ON DELETE CASCADE,
  unit_id    uuid REFERENCES units(id) ON DELETE CASCADE,
  shared_at  timestamptz,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((plot_id IS NOT NULL) <> (unit_id IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS shortlist_plot_uq ON lead_shortlist(lead_id, plot_id) WHERE plot_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS shortlist_unit_uq ON lead_shortlist(lead_id, unit_id) WHERE unit_id IS NOT NULL;

INSERT INTO settings(key, value) VALUES ('company', '{"name":"AVARA Builders","email":"","phone":"","address":"","gstin":"","logo":""}')
  ON CONFLICT (key) DO NOTHING;
INSERT INTO branches(name, city) SELECT 'Head office', 'Visakhapatnam' WHERE NOT EXISTS (SELECT 1 FROM branches);
