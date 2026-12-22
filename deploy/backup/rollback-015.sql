BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE poker_migrations IN EXCLUSIVE MODE;
DO $$
BEGIN
  IF (SELECT max(name) FROM poker_migrations) IS DISTINCT FROM '015_profile_privacy.sql'
     OR (SELECT count(*) FROM poker_migrations) <> 15 THEN
    RAISE EXCEPTION 'Expected migration 015 at head';
  END IF;
END $$;
CREATE OR REPLACE VIEW poker_private_profiles AS
  SELECT id AS player, premium_until FROM poker_players
  WHERE private_profile AND premium_until > now();
DELETE FROM poker_migrations WHERE name='015_profile_privacy.sql';
COMMIT;
