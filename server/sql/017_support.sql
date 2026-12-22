ALTER TABLE poker_sessions ADD COLUMN id uuid UNIQUE NOT NULL DEFAULT gen_random_uuid();

CREATE TABLE poker_feedback (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  author uuid REFERENCES poker_players(id) ON DELETE SET NULL,
  target uuid REFERENCES poker_players(id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('sound','display','connection','coach','name','conduct')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  CHECK (author IS DISTINCT FROM target OR author IS NULL)
);
CREATE INDEX poker_feedback_pending ON poker_feedback(created_at) WHERE resolved_at IS NULL;
CREATE UNIQUE INDEX poker_feedback_hour ON poker_feedback(author, date_trunc('hour',created_at AT TIME ZONE 'UTC'));
