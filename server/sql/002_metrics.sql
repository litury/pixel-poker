CREATE TABLE poker_metrics (
  visitor uuid NOT NULL,
  day date NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date,
  event text NOT NULL,
  hits bigint NOT NULL DEFAULT 1,
  timed bigint NOT NULL DEFAULT 0,
  total_ms bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (visitor, day, event)
);
CREATE INDEX poker_metrics_day ON poker_metrics(day);

CREATE VIEW poker_retention AS
WITH activity AS (
  SELECT DISTINCT visitor, day FROM poker_metrics WHERE event='visit'
), cohorts AS (
  SELECT visitor, min(day) AS cohort FROM activity GROUP BY visitor
)
SELECT cohort, count(DISTINCT visitor) AS browsers,
  count(*) FILTER (WHERE day=cohort+1) AS d1,
  count(*) FILTER (WHERE day=cohort+7) AS d7
FROM cohorts JOIN activity USING (visitor)
GROUP BY cohort;
