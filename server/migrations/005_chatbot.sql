-- 005: AVARA AI Chatbot tables (persistent anonymous visitor memory, feature registry, knowledge sync).
-- Idempotent and compatible with PostgreSQL / Neon & embedded PGlite.

CREATE TABLE IF NOT EXISTS chat_visitors (
  id           uuid PRIMARY KEY,
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS chat_conversations (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id uuid NOT NULL REFERENCES chat_visitors(id) ON DELETE CASCADE,
  title      text NOT NULL DEFAULT 'New conversation',
  context    jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
  seq             integer NOT NULL,
  role            text NOT NULL CHECK (role IN ('user', 'assistant')),
  content         text NOT NULL,
  card            jsonb,
  cards           jsonb,
  options         jsonb,
  actions         jsonb,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (conversation_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_chat_conversations_visitor ON chat_conversations (visitor_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_chat_messages_conv_seq ON chat_messages (conversation_id, seq ASC);

CREATE TABLE IF NOT EXISTS chatbot_features (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug        text NOT NULL UNIQUE,
  name        text NOT NULL,
  description text NOT NULL,
  purpose     text,
  how_to_use  text,
  route       text NOT NULL,
  actions     jsonb NOT NULL DEFAULT '[]'::jsonb,
  params      jsonb NOT NULL DEFAULT '[]'::jsonb,
  enabled     boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS chatbot_knowledge_index (
  doc_key    text PRIMARY KEY,
  category   text NOT NULL,
  title      text NOT NULL,
  content    text NOT NULL,
  keywords   text[] NOT NULL DEFAULT '{}',
  metadata   jsonb NOT NULL DEFAULT '{}'::jsonb,
  published  boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chatbot_knowledge_cat ON chatbot_knowledge_index (category, published);

CREATE TABLE IF NOT EXISTS chatbot_sync_state (
  id                    int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  knowledge_version     int NOT NULL DEFAULT 1,
  last_sync_at          timestamptz,
  last_modified_at      timestamptz,
  indexed_content_count int NOT NULL DEFAULT 0,
  indexed_feature_count int NOT NULL DEFAULT 0,
  failed_syncs          int NOT NULL DEFAULT 0,
  pending_updates       int NOT NULL DEFAULT 0,
  last_error            text
);

INSERT INTO chatbot_sync_state(id, knowledge_version)
VALUES (1, 1)
ON CONFLICT (id) DO NOTHING;
