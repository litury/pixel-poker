CREATE TABLE poker_logins (
  provider text NOT NULL,
  subject text NOT NULL,
  player uuid NOT NULL REFERENCES poker_players(id),
  PRIMARY KEY(provider,subject)
);
INSERT INTO poker_logins SELECT provider,subject,id FROM poker_players;
