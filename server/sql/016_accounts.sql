ALTER TABLE poker_players ADD COLUMN pixel_id uuid NOT NULL DEFAULT gen_random_uuid();
UPDATE poker_players a SET pixel_id=p.id FROM poker_profiles p WHERE p.player=a.id;
UPDATE poker_players a SET pixel_id=w.public_id FROM poker_wallets w
  WHERE w.player=a.id AND NOT EXISTS (SELECT FROM poker_profiles p WHERE p.player=a.id);
ALTER TABLE poker_players ADD UNIQUE(pixel_id);
ALTER TABLE poker_players DROP CONSTRAINT poker_players_provider_subject_key;
ALTER TABLE poker_logins ADD COLUMN id uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN linked_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX poker_logins_player ON poker_logins(player);

CREATE TABLE poker_pairings (
  issuer uuid PRIMARY KEY REFERENCES poker_logins(id) ON DELETE CASCADE,
  digest text UNIQUE NOT NULL,
  candidate uuid UNIQUE REFERENCES poker_logins(id) ON DELETE CASCADE,
  expires timestamptz NOT NULL DEFAULT now()+interval '5 minutes',
  CHECK (issuer<>candidate)
);
CREATE INDEX poker_pairings_expiry ON poker_pairings(expires);

CREATE TABLE poker_sessions (
  token_hash text PRIMARY KEY,
  proof_hash text NOT NULL,
  provider text NOT NULL,
  subject text NOT NULL,
  expires timestamptz NOT NULL DEFAULT now()+interval '12 hours'
);
CREATE INDEX poker_sessions_expiry ON poker_sessions(expires);
CREATE INDEX poker_sessions_login ON poker_sessions(provider,subject);

CREATE TABLE poker_training_receipts (
  player uuid NOT NULL REFERENCES poker_players(id),
  event uuid NOT NULL,
  PRIMARY KEY(player,event)
);
