CREATE TABLE poker_platform_profiles (
  player uuid PRIMARY KEY REFERENCES poker_players(id) ON DELETE CASCADE,
  login uuid NOT NULL REFERENCES poker_logins(id) ON DELETE CASCADE,
  display_name text,
  photo_id uuid UNIQUE,
  photo bytea,
  CHECK ((photo_id IS NULL) = (photo IS NULL))
);

CREATE VIEW poker_public_identity AS
  SELECT account.id AS player, account.pixel_id,
    jsonb_strip_nulls(jsonb_build_object(
      'platform', coalesce(active.provider, first_login.provider),
      'displayName', profile.display_name,
      'photo', '/api/portrait/' || profile.photo_id
    )) AS profile
  FROM poker_players account
  LEFT JOIN poker_platform_profiles profile ON profile.player=account.id
  LEFT JOIN poker_logins active ON active.id=profile.login AND active.player=account.id
  LEFT JOIN LATERAL (
    SELECT provider FROM poker_logins WHERE player=account.id ORDER BY linked_at,id LIMIT 1
  ) first_login ON active.id IS NULL
  WHERE active.id IS NOT NULL OR first_login.provider IS NOT NULL;
