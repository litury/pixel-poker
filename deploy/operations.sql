BEGIN READ ONLY;
SET LOCAL statement_timeout = '10s';
SELECT now(), pg_size_pretty(pg_database_size(current_database())) AS database_size;
SELECT relname, n_live_tup, n_dead_tup, pg_size_pretty(pg_total_relation_size(relid)) AS size
FROM pg_stat_user_tables ORDER BY pg_total_relation_size(relid) DESC LIMIT 10;
SELECT id, created_at, kind, target FROM poker_feedback WHERE resolved_at IS NULL ORDER BY created_at LIMIT 100;
SELECT least(first_player,second_player) AS player_a, greatest(first_player,second_player) AS player_b,
       count(*) AS ranked_duels
FROM poker_duels WHERE NOT friendly AND ended_at > now()-interval '24 hours'
GROUP BY 1,2 HAVING count(*)>=5 ORDER BY ranked_duels DESC LIMIT 100;
COMMIT;
