ALTER TABLE poker_players
  ADD COLUMN premium_until timestamptz,
  ADD COLUMN private_profile boolean NOT NULL DEFAULT false;

CREATE VIEW poker_private_profiles AS
  SELECT id AS player, premium_until FROM poker_players
  WHERE private_profile AND premium_until > now();
