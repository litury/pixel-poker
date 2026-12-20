CREATE TABLE poker_quick_results (
  session_id uuid NOT NULL,
  hand integer NOT NULL,
  player uuid NOT NULL REFERENCES poker_players(id),
  net integer NOT NULL,
  automatic boolean NOT NULL,
  played_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(session_id,hand)
);

CREATE INDEX poker_quick_player ON poker_quick_results(player,played_at DESC);

CREATE VIEW poker_quick_daily AS
SELECT (played_at AT TIME ZONE 'UTC')::date AS day,automatic,
       count(*) AS player_hands,count(DISTINCT session_id) AS sessions,
       sum(net) AS net_chips,count(*) FILTER (WHERE net>0) AS winning_hands
FROM poker_quick_results
GROUP BY 1,2;

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname='poker_reports') THEN
    GRANT SELECT ON poker_quick_daily TO poker_reports;
  END IF;
END $$;
