CREATE TABLE poker_training (
  player uuid PRIMARY KEY REFERENCES poker_players(id),
  day date NOT NULL,
  hands integer NOT NULL CHECK (hands>0),
  wins integer NOT NULL CHECK (wins BETWEEN 0 AND hands),
  net integer NOT NULL,
  xp integer NOT NULL CHECK (xp>=0),
  today integer NOT NULL CHECK (today BETWEEN 0 AND hands),
  today_wins integer NOT NULL CHECK (today_wins BETWEEN 0 AND least(today,wins)),
  avatar smallint NOT NULL,
  earned smallint[] NOT NULL,
  series_hands integer NOT NULL,
  series_net integer NOT NULL,
  completed integer NOT NULL,
  best integer,
  series_xp integer NOT NULL,
  accurate integer NOT NULL,
  decisions integer NOT NULL CHECK (accurate BETWEEN 0 AND decisions)
);

CREATE TABLE poker_training_reviews (
  player uuid REFERENCES poker_training(player) ON DELETE CASCADE,
  street text CHECK (street IN ('preflop','flop','turn','river')),
  total integer NOT NULL,
  missed integer NOT NULL CHECK (missed BETWEEN 0 AND total),
  PRIMARY KEY(player,street)
);
