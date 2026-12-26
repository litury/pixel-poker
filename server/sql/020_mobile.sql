ALTER TABLE poker_counters DROP CONSTRAINT poker_counters_platform_check,
  ADD CHECK (platform IN ('web','telegram','vk','server','android','ios'));

ALTER TABLE poker_players ADD COLUMN guest_platform text
  CHECK (guest_platform IN ('web','android','ios'));

CREATE OR REPLACE VIEW poker_public_identity AS
  SELECT account.id AS player, account.pixel_id,
    jsonb_strip_nulls(jsonb_build_object(
      'platform', coalesce(account.guest_platform, active.provider, first_login.provider),
      'displayName', CASE WHEN account.guest_platform IS DISTINCT FROM 'web' THEN profile.display_name END,
      'photo', CASE WHEN account.guest_platform IS DISTINCT FROM 'web' THEN '/api/portrait/' || profile.photo_id END
    )) AS profile
  FROM poker_players account
  LEFT JOIN poker_platform_profiles profile ON profile.player=account.id
  LEFT JOIN poker_logins active ON active.id=profile.login AND active.player=account.id
  LEFT JOIN LATERAL (
    SELECT provider FROM poker_logins WHERE player=account.id ORDER BY linked_at,id LIMIT 1
  ) first_login ON active.id IS NULL
  WHERE active.id IS NOT NULL OR first_login.provider IS NOT NULL;
