CREATE SEQUENCE poker_character_seq;
CREATE FUNCTION poker_alias(serial_number bigint) RETURNS text
LANGUAGE sql IMMUTABLE STRICT AS $$
  WITH parts AS (
    SELECT ARRAY['А','Бе','Ви','Га','Да','Жа','За','И','Ка','Лу','Ми','Но','О','Фа','Ра','Са','Ти','У','Фи','Ру','Ша','Э','Ю','Я','Ле','Ма','Ри','Си','То','Ки','Ва','Де'] AS starts,
      ARRAY['рон','лин','ви','ри','но','лис','на','кс','ро','нокс','мар','нто','нни','мо','лан','рис','ник','рио','ми','ла'] AS endings,
      (serial_number-1)*173%640 AS slot
  )
  SELECT starts[1+slot%32] || endings[1+slot/32] ||
    CASE WHEN serial_number>640 THEN ((serial_number-1)/640)::text ELSE '' END FROM parts
$$;

ALTER TABLE poker_players
  ADD COLUMN character_no bigint NOT NULL UNIQUE DEFAULT nextval('poker_character_seq'),
  ADD COLUMN erase_requested_at timestamptz;
ALTER SEQUENCE poker_character_seq OWNED BY poker_players.character_no;

CREATE TABLE poker_disclosure (
  login uuid PRIMARY KEY REFERENCES poker_logins(id) ON DELETE CASCADE,
  version text NOT NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);

UPDATE poker_platform_profiles SET display_name=NULL,photo=NULL,photo_id=NULL;
UPDATE poker_profiles SET name=poker_alias(character_no) FROM poker_players WHERE player=poker_players.id;
UPDATE poker_wallets SET name=poker_alias(character_no) FROM poker_players WHERE player=poker_players.id;
UPDATE poker_outcomes SET opponent_name=coalesce((SELECT name FROM poker_profiles WHERE id=opponent),'Игрок');
DELETE FROM poker_metrics;

CREATE OR REPLACE VIEW poker_public_identity AS
  SELECT account.id AS player,account.pixel_id,
    jsonb_strip_nulls(jsonb_build_object(
      'platform',coalesce(account.guest_platform,active.provider,first_login.provider),
      'displayName',coalesce(CASE WHEN account.guest_platform IS NULL AND permission.login IS NOT NULL
        THEN profile.display_name END,poker_alias(account.character_no)),
      'photo',CASE WHEN account.guest_platform IS NULL AND permission.login IS NOT NULL
        THEN '/api/portrait/' || profile.photo_id END
    )) AS profile
  FROM poker_players account
  LEFT JOIN poker_platform_profiles profile ON profile.player=account.id
  LEFT JOIN poker_logins active ON active.id=profile.login AND active.player=account.id
  LEFT JOIN poker_disclosure permission ON permission.login=active.id AND permission.revoked_at IS NULL AND permission.version='1'
  LEFT JOIN LATERAL (
    SELECT provider FROM poker_logins WHERE player=account.id ORDER BY linked_at,id LIMIT 1
  ) first_login ON active.id IS NULL
  WHERE active.id IS NOT NULL OR first_login.provider IS NOT NULL;

CREATE FUNCTION pg_temp.sanitize_game(doc jsonb,aliases jsonb) RETURNS jsonb
LANGUAGE plpgsql AS $$
DECLARE result jsonb;
BEGIN
  CASE jsonb_typeof(doc)
    WHEN 'array' THEN
      SELECT coalesce(jsonb_agg(pg_temp.sanitize_game(value,aliases) ORDER BY ordinality),'[]')
        INTO result FROM jsonb_array_elements(doc) WITH ORDINALITY;
    WHEN 'object' THEN
      SELECT coalesce(jsonb_object_agg(key,pg_temp.sanitize_game(value,aliases)),'{}')
        INTO result FROM jsonb_each(doc) WHERE key NOT IN ('displayName','photo','telegramUsername');
      IF doc ? 'name' AND NOT coalesce((doc->>'isBot')::boolean,false) THEN
        result=jsonb_set(result,'{name}',coalesce(aliases->coalesce(doc->>'seatId',doc->>'id'),'"Игрок"'));
      END IF;
    ELSE RETURN doc;
  END CASE;
  RETURN result;
END $$;
UPDATE poker_rooms SET state=pg_temp.sanitize_game(state,(
  SELECT jsonb_object_agg(value,poker_alias(character_no)) FROM jsonb_each_text(state->'tokens')
  JOIN poker_players ON id::text=key
));
UPDATE poker_duels SET runtime=pg_temp.sanitize_game(runtime,(
  SELECT jsonb_object_agg(pixel_id::text,poker_alias(character_no)) FROM poker_players WHERE id IN (first_player,second_player)
)) WHERE runtime IS NOT NULL;
UPDATE poker_outcomes SET review=pg_temp.sanitize_game(review,NULL) WHERE review IS NOT NULL;

CREATE FUNCTION poker_erase_pending() RETURNS integer LANGUAGE plpgsql AS $$
DECLARE
  account_id uuid;
  profile_id uuid;
  removed integer := 0;
BEGIN
  IF NOT pg_try_advisory_xact_lock(91350211) THEN
    RAISE EXCEPTION 'Stop the game server before deletion';
  END IF;
  FOR account_id IN SELECT id FROM poker_players WHERE erase_requested_at IS NOT NULL FOR UPDATE LOOP
    WITH abandoned AS (
      SELECT code,state->'tokens'->>account_id::text AS seat_id
      FROM poker_rooms WHERE code NOT LIKE 'quick:%' AND state->'tokens' ? account_id::text
    ), cleaned AS (
      SELECT room.code,seat_id,jsonb_agg(
        CASE WHEN seat->>'seatId' IS DISTINCT FROM seat_id THEN seat
          WHEN room.state->'game'->>'handOver'='false' THEN
            seat || '{"name":"Игрок","connected":false,"auto":false,"leaving":true,"away":true}'::jsonb
          ELSE 'null'::jsonb END ORDER BY ordinality
      ) AS seats
      FROM abandoned JOIN poker_rooms room USING(code)
      CROSS JOIN LATERAL jsonb_array_elements(room.state->'seats') WITH ORDINALITY AS entries(seat,ordinality)
      GROUP BY room.code,seat_id
    )
    UPDATE poker_rooms room SET state=(room.state #- ARRAY['tokens',account_id::text]) ||
      jsonb_build_object('seats',cleaned.seats,
        'readyIds',coalesce(room.state->'readyIds','[]'::jsonb)-cleaned.seat_id,
        'hostSeatId',CASE WHEN room.state->>'hostSeatId'=cleaned.seat_id THEN
          (SELECT seat->>'seatId' FROM jsonb_array_elements(cleaned.seats) seat
            WHERE seat->>'isBot'='false' AND seat->>'seatId'<>cleaned.seat_id LIMIT 1)
          ELSE room.state->>'hostSeatId' END)
      FROM cleaned WHERE room.code=cleaned.code;
    IF EXISTS(SELECT FROM poker_stakes WHERE player=account_id)
      OR EXISTS(SELECT FROM poker_rooms WHERE state->'tokens' ? account_id::text)
      OR EXISTS(SELECT FROM poker_duels WHERE ended_at IS NULL AND account_id IN (first_player,second_player))
    THEN CONTINUE; END IF;
    SELECT id INTO profile_id FROM poker_profiles WHERE player=account_id;
    DELETE FROM poker_sessions s USING poker_logins l WHERE l.player=account_id AND s.provider=l.provider AND s.subject=l.subject;
    DELETE FROM poker_logins WHERE player=account_id;
    DELETE FROM poker_relations WHERE profile_id IN (owner,target);
    DELETE FROM poker_meetings WHERE profile_id IN (owner,opponent);
    DELETE FROM poker_ratings WHERE profile=profile_id;
    DELETE FROM poker_seasons WHERE profile=profile_id;
    DELETE FROM poker_outcomes WHERE profile=profile_id;
    UPDATE poker_outcomes SET opponent=NULL,opponent_name='Игрок',review=NULL,duel=NULL
      WHERE opponent=profile_id OR duel IN (SELECT id FROM poker_duels WHERE account_id IN (first_player,second_player));
    DELETE FROM poker_profiles WHERE player=account_id;
    DELETE FROM poker_chip_log WHERE player=account_id;
    UPDATE poker_chip_log SET duel=NULL WHERE duel IN (SELECT id FROM poker_duels WHERE account_id IN (first_player,second_player));
    DELETE FROM poker_duels WHERE account_id IN (first_player,second_player);
    DELETE FROM poker_wallets WHERE player=account_id;
    DELETE FROM poker_training_receipts WHERE player=account_id;
    DELETE FROM poker_training WHERE player=account_id;
    DELETE FROM poker_demo_orders WHERE player=account_id;
    DELETE FROM poker_review_usage WHERE player=account_id;
    DELETE FROM poker_play_stats WHERE player=account_id;
    DELETE FROM poker_daily_answers WHERE player=account_id;
    DELETE FROM poker_quick_results WHERE player=account_id;
    DELETE FROM poker_players WHERE id=account_id;
    removed := removed+1;
  END LOOP;
  RETURN removed;
END $$;
