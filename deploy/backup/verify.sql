BEGIN READ ONLY;
SET LOCAL statement_timeout = '60s';
SET LOCAL poker.expected_schema = :'schema_hash';
DO $$
BEGIN
  IF EXISTS (SELECT FROM poker_migrations WHERE checksum IS NULL)
     OR (SELECT encode(sha256(convert_to(string_agg(checksum || '  ' || name || chr(10), '' ORDER BY name COLLATE "C"), 'UTF8')), 'hex')
         FROM poker_migrations) IS DISTINCT FROM current_setting('poker.expected_schema') THEN
    RAISE EXCEPTION 'Unexpected migration names or checksums';
  END IF;
  IF EXISTS (
    SELECT 1 FROM poker_wallets w
    LEFT JOIN (
      SELECT player, sum(amount) AS total, count(*) FILTER (WHERE kind='start') AS starts,
        coalesce(sum(amount) FILTER (WHERE kind='manual'),0) AS manual
      FROM poker_chip_log GROUP BY player
    ) entries USING (player)
    WHERE w.balance IS DISTINCT FROM entries.total OR w.balance < 0
      OR w.manual_net <> entries.manual OR entries.starts <> 1
  ) THEN
    RAISE EXCEPTION 'Wallet reconciliation failed';
  END IF;
END $$;
COMMIT;
