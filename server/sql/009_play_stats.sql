CREATE TABLE poker_play_stats (
  player uuid REFERENCES poker_players(id),
  mode text CHECK (mode IN ('quick','duel')),
  automatic boolean NOT NULL,
  hands integer NOT NULL,
  folds integer NOT NULL,
  entries integer NOT NULL,
  raises integer NOT NULL,
  shows integer NOT NULL,
  wins integer NOT NULL,
  steals integer NOT NULL,
  PRIMARY KEY(player,mode,automatic),
  CHECK (hands>0 AND folds BETWEEN 0 AND hands AND entries BETWEEN 0 AND hands
    AND raises BETWEEN 0 AND entries AND shows BETWEEN 0 AND hands
    AND wins BETWEEN 0 AND shows AND steals BETWEEN 0 AND hands-shows)
);
