ALTER TABLE poker_players
  ADD COLUMN portrait_slot smallint CHECK (portrait_slot BETWEEN 0 AND 5),
  ADD COLUMN portrait_manual boolean NOT NULL DEFAULT false;
