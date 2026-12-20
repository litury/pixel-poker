ALTER TABLE poker_wallets
  ADD COLUMN peak bigint NOT NULL DEFAULT 1000,
  ADD COLUMN biggest_pot bigint NOT NULL DEFAULT 0;

WITH running AS (
  SELECT player,sum(amount) OVER (PARTITION BY player ORDER BY id) AS total FROM poker_chip_log
)
UPDATE poker_wallets w SET peak=greatest(w.balance,high.total,1000)
FROM (SELECT player,max(total) AS total FROM running GROUP BY player) high
WHERE high.player=w.player;

CREATE INDEX poker_manual_week ON poker_quick_results(played_at,player) INCLUDE(net) WHERE NOT automatic;
