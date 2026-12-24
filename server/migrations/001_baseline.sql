-- AVARA CRM schema. Idempotent: safe to run on every deploy.

CREATE TABLE IF NOT EXISTS users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name          text NOT NULL,
  email         text NOT NULL UNIQUE,
  phone         text,
  password_hash text NOT NULL,
  role          text NOT NULL DEFAULT 'sales' CHECK (role IN ('admin','manager','sales')),
  active        boolean NOT NULL DEFAULT true,
  last_login_at timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pipeline_stages (
  id        serial PRIMARY KEY,
  name      text NOT NULL UNIQUE,
  position  int  NOT NULL,
  color     text NOT NULL DEFAULT '#64748b',
  is_won    boolean NOT NULL DEFAULT false,
  is_lost   boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS leads (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name             text NOT NULL,
  phone            text,
  email            text,
  source           text NOT NULL DEFAULT 'manual',
  project          text NOT NULL DEFAULT 'The Meadows',
  stage_id         int  NOT NULL REFERENCES pipeline_stages(id),
  assigned_to      uuid REFERENCES users(id) ON DELETE SET NULL,
  budget_min       numeric,
  budget_max       numeric,
  interested_block text,
  interested_plot  text,
  priority         text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high')),
  score            int  NOT NULL DEFAULT 0,
  notes            text,
  tags             text[] NOT NULL DEFAULT '{}',
  next_follow_up   timestamptz,
  lost_reason      text,
  created_by       uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  closed_at        timestamptz
);
CREATE INDEX IF NOT EXISTS leads_stage_idx    ON leads(stage_id);
CREATE INDEX IF NOT EXISTS leads_assigned_idx ON leads(assigned_to);
CREATE INDEX IF NOT EXISTS leads_created_idx  ON leads(created_at DESC);
CREATE INDEX IF NOT EXISTS leads_phone_idx    ON leads(phone);

CREATE TABLE IF NOT EXISTS activities (
  id         bigserial PRIMARY KEY,
  lead_id    uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  user_id    uuid REFERENCES users(id) ON DELETE SET NULL,
  type       text NOT NULL CHECK (type IN ('note','call','whatsapp','email','visit','stage','assignment','booking','payment','system')),
  body       text,
  meta       jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS activities_lead_idx ON activities(lead_id, created_at DESC);

CREATE TABLE IF NOT EXISTS tasks (
  id          bigserial PRIMARY KEY,
  lead_id     uuid REFERENCES leads(id) ON DELETE CASCADE,
  assigned_to uuid REFERENCES users(id) ON DELETE SET NULL,
  title       text NOT NULL,
  due_at      timestamptz,
  priority    text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high')),
  done_at     timestamptz,
  created_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tasks_assignee_idx ON tasks(assigned_to, done_at, due_at);

CREATE TABLE IF NOT EXISTS site_visits (
  id           bigserial PRIMARY KEY,
  lead_id      uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  plot_code    text,
  scheduled_at timestamptz NOT NULL,
  status       text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','completed','cancelled','no_show')),
  notes        text,
  assigned_to  uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS visits_when_idx ON site_visits(scheduled_at);

CREATE TABLE IF NOT EXISTS plots (
  code       text PRIMARY KEY,
  block      text NOT NULL,
  area_sqft  int  NOT NULL,
  width_ft   numeric,
  facing     text,
  road_ft    int,
  price      numeric,
  status     text NOT NULL DEFAULT 'available' CHECK (status IN ('available','hold','booked','sold')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bookings (
  id         bigserial PRIMARY KEY,
  lead_id    uuid NOT NULL REFERENCES leads(id) ON DELETE RESTRICT,
  plot_code  text NOT NULL REFERENCES plots(code) ON DELETE RESTRICT,
  total      numeric NOT NULL CHECK (total >= 0),
  status     text NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed','cancelled')),
  notes      text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- A plot can have only one live booking.
CREATE UNIQUE INDEX IF NOT EXISTS bookings_one_live_per_plot
  ON bookings(plot_code) WHERE status <> 'cancelled';

CREATE TABLE IF NOT EXISTS payments (
  id         bigserial PRIMARY KEY,
  booking_id bigint NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  amount     numeric NOT NULL CHECK (amount > 0),
  method     text NOT NULL DEFAULT 'bank_transfer',
  reference  text,
  paid_at    timestamptz NOT NULL DEFAULT now(),
  note       text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL
);
