CREATE TABLE poker_players (
  id uuid PRIMARY KEY,
  provider text NOT NULL,
  subject text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, subject)
);

CREATE TABLE poker_rooms (
  code text PRIMARY KEY,
  state jsonb NOT NULL,
  deadline bigint,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX poker_rooms_deadline ON poker_rooms(deadline) WHERE deadline IS NOT NULL;
