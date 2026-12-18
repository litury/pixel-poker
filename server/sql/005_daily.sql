CREATE TABLE poker_daily_answers (
  day date NOT NULL,
  player uuid NOT NULL REFERENCES poker_players(id),
  choice smallint NOT NULL CHECK (choice IN (0,1)),
  PRIMARY KEY(day,player)
);
