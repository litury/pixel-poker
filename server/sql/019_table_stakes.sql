ALTER TABLE poker_wallets ALTER COLUMN peak SET DEFAULT 2000;
ALTER TABLE poker_chip_log DROP CONSTRAINT poker_chip_log_kind_check;
ALTER TABLE poker_chip_log ADD CHECK (kind IN ('start','daily','refill','manual','auto','carry','duel'));
ALTER TABLE poker_chip_log ADD COLUMN duel uuid REFERENCES poker_duels(id);
CREATE UNIQUE INDEX poker_duel_payout ON poker_chip_log(player,duel) WHERE duel IS NOT NULL;
CREATE INDEX poker_chip_activity ON poker_chip_log(player,created_at);
ALTER TABLE poker_outcomes ADD COLUMN chip_delta integer;
ALTER TABLE poker_outcomes DROP CONSTRAINT poker_outcomes_reason_check;
ALTER TABLE poker_outcomes ADD CHECK (reason IN ('chips','timeout','quit','void'));

CREATE TABLE poker_stakes (
  player uuid PRIMARY KEY REFERENCES poker_players(id),
  room text NOT NULL,
  amount bigint NOT NULL CHECK (amount>=0)
);
CREATE INDEX poker_stakes_room ON poker_stakes(room);

CREATE VIEW poker_economy_daily AS
SELECT (created_at AT TIME ZONE 'UTC')::date AS day,kind,count(*) AS entries,
  count(DISTINCT player) AS players,sum(amount) AS net_chips
FROM poker_chip_log GROUP BY 1,2;

CREATE VIEW poker_economy_health AS
WITH ordered AS (
  SELECT balance,row_number() OVER (ORDER BY balance DESC) AS position,count(*) OVER () AS total
  FROM poker_wallets
)
SELECT count(*) AS players,percentile_disc(0.5) WITHIN GROUP (ORDER BY balance) AS median,
  count(*) FILTER (WHERE balance<200) AS below_buy_in,
  sum(balance) FILTER (WHERE position<=ceil(total*0.01))/nullif(sum(balance),0) AS top_percent_share
FROM ordered;
