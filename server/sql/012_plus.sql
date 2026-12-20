CREATE TABLE poker_demo_orders (
  id uuid PRIMARY KEY,
  player uuid NOT NULL REFERENCES poker_players(id),
  days integer NOT NULL CHECK(days IN (7,30,365)),
  rubles integer NOT NULL CHECK(rubles>0),
  created_at timestamptz NOT NULL DEFAULT now(),
  activated_at timestamptz,
  refunded_at timestamptz,
  CHECK(refunded_at IS NULL OR activated_at IS NOT NULL)
);
CREATE INDEX poker_demo_by_player ON poker_demo_orders(player,created_at DESC);
CREATE TABLE poker_review_usage (
  player uuid NOT NULL REFERENCES poker_players(id),
  day date NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date,
  demo boolean NOT NULL,
  attempts integer NOT NULL DEFAULT 1,
  completed integer NOT NULL DEFAULT 0,
  billed integer NOT NULL DEFAULT 0,
  cost_usd numeric(16,9) NOT NULL DEFAULT 0,
  PRIMARY KEY(player,day,demo)
);
CREATE VIEW poker_review_daily AS
  SELECT day,demo,sum(attempts) AS attempts,sum(completed) AS completed,
    sum(attempts-billed) AS unpriced,sum(cost_usd) AS known_cost_usd
  FROM poker_review_usage GROUP BY day,demo;
CREATE VIEW poker_demo_daily AS
  SELECT (created_at AT TIME ZONE 'UTC')::date AS day,days,count(*) AS started,
    count(activated_at) AS activated,count(refunded_at) AS refunded,
    coalesce(sum(rubles) FILTER(WHERE activated_at IS NOT NULL AND refunded_at IS NULL),0) AS simulated_rubles
  FROM poker_demo_orders GROUP BY 1,2;
CREATE VIEW poker_wallet_discrepancies AS
  SELECT player,balance,coalesce(sum(amount),0) AS logged FROM poker_wallets
  LEFT JOIN poker_chip_log USING(player) GROUP BY player,balance
  HAVING balance<>coalesce(sum(amount),0);
