CREATE TABLE poker_counters (
  day date NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date,
  platform text NOT NULL CHECK (platform IN ('web','telegram','vk','server')),
  event text NOT NULL,
  hits bigint NOT NULL CHECK (hits > 0),
  timed bigint NOT NULL DEFAULT 0,
  total_ms bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (day, platform, event)
);

CREATE VIEW poker_daily AS
SELECT day, platform, event, hits,
       round(total_ms::numeric/nullif(timed,0)/1000,1) AS avg_seconds
FROM poker_counters;
