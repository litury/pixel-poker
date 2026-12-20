CREATE TABLE poker_profiles (
  id uuid PRIMARY KEY,
  player uuid NOT NULL UNIQUE REFERENCES poker_players(id),
  name text NOT NULL,
  avatar smallint,
  hidden boolean NOT NULL DEFAULT false,
  form real[] NOT NULL DEFAULT '{}'
);

CREATE TABLE poker_ratings (
  profile uuid PRIMARY KEY REFERENCES poker_profiles(id),
  rating integer NOT NULL,
  games integer NOT NULL CHECK (games >= 0),
  wins integer NOT NULL CHECK (wins BETWEEN 0 AND games)
);
CREATE INDEX poker_top ON poker_ratings(rating DESC,wins DESC,profile) WHERE games>0;

CREATE TABLE poker_seasons (
  profile uuid REFERENCES poker_profiles(id),
  month text CHECK (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  points integer NOT NULL CHECK (points>=0),
  PRIMARY KEY(profile,month)
);
CREATE INDEX poker_season_top ON poker_seasons(month,points DESC);

CREATE TABLE poker_relations (
  owner uuid REFERENCES poker_profiles(id),
  target uuid REFERENCES poker_profiles(id),
  kind text CHECK (kind IN ('contacts','blocked','pending','follows')),
  position integer NOT NULL,
  PRIMARY KEY(owner,kind,target),
  CHECK (owner<>target)
);

CREATE TABLE poker_meetings (
  owner uuid REFERENCES poker_profiles(id),
  opponent uuid REFERENCES poker_profiles(id),
  position integer NOT NULL,
  wins integer NOT NULL,
  losses integer NOT NULL,
  ties integer NOT NULL,
  PRIMARY KEY(owner,opponent)
);

CREATE TABLE poker_duels (
  id uuid PRIMARY KEY,
  first_player uuid NOT NULL REFERENCES poker_players(id),
  second_player uuid NOT NULL REFERENCES poker_players(id),
  friendly boolean NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  runtime jsonb,
  CHECK (first_player<>second_player),
  CHECK ((ended_at IS NULL) = (runtime IS NOT NULL))
);
CREATE INDEX poker_open_duels ON poker_duels(id) WHERE ended_at IS NULL;

CREATE TABLE poker_outcomes (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  duel uuid REFERENCES poker_duels(id),
  profile uuid NOT NULL REFERENCES poker_profiles(id),
  opponent uuid REFERENCES poker_profiles(id),
  CHECK (duel IS NULL OR opponent IS NOT NULL),
  opponent_name text NOT NULL,
  friendly boolean NOT NULL,
  score real NOT NULL CHECK (score IN (0,0.5,1)),
  delta integer NOT NULL,
  rating_after integer NOT NULL,
  reason text NOT NULL CHECK (reason IN ('chips','timeout','quit')),
  stacks integer[],
  review jsonb,
  current_result boolean NOT NULL DEFAULT true,
  UNIQUE(duel,profile)
);
CREATE UNIQUE INDEX poker_current_result ON poker_outcomes(profile) WHERE current_result;
CREATE INDEX poker_player_history ON poker_outcomes(profile,id DESC);

CREATE TEMP TABLE legacy_league ON COMMIT DROP AS
  SELECT state FROM poker_rooms WHERE code='ranked-v1';

INSERT INTO poker_profiles(id,player,name,avatar)
SELECT (entry->1->>'id')::uuid,(entry->>0)::uuid,entry->1->>'name',(entry->1->>'avatar')::smallint
FROM legacy_league,jsonb_array_elements(state->'users') entry;

INSERT INTO poker_ratings
SELECT (entry->1->>'id')::uuid,(entry->1->>'rating')::int,(entry->1->>'games')::int,(entry->1->>'wins')::int
FROM legacy_league,jsonb_array_elements(state->'users') entry;

INSERT INTO poker_seasons
SELECT (entry->1->>'id')::uuid,entry->1->>'month',coalesce((entry->1->>'points')::int,0)
FROM legacy_league,jsonb_array_elements(state->'users') entry WHERE entry->1->>'month' IS NOT NULL;

UPDATE poker_profiles SET hidden=coalesce((entry->1->>'hidden')::boolean,false),
  form=ARRAY(SELECT value::real FROM jsonb_array_elements_text(entry->1->'form'))
FROM legacy_league,jsonb_array_elements(state->'network') entry WHERE id=(entry->>0)::uuid;

INSERT INTO poker_relations
SELECT (entry->>0)::uuid,target::uuid,kind,position
FROM legacy_league,jsonb_array_elements(state->'network') entry,
  unnest(ARRAY['contacts','pending','blocked']) kind,
  jsonb_array_elements_text(entry->1->kind) WITH ORDINALITY AS links(target,position)
UNION ALL
SELECT (entry->>0)::uuid,target::uuid,'follows',position
FROM legacy_league,jsonb_array_elements(state->'follows') entry,
  jsonb_array_elements_text(entry->1) WITH ORDINALITY AS links(target,position);

INSERT INTO poker_meetings
SELECT (entry->>0)::uuid,(item->>'id')::uuid,position,
  (item->>'wins')::int,(item->>'losses')::int,(item->>'ties')::int
FROM legacy_league,jsonb_array_elements(state->'network') entry,
  jsonb_array_elements(entry->1->'recent') WITH ORDINALITY AS recent(item,position);

INSERT INTO poker_duels(id,first_player,second_player,friendly,runtime)
SELECT coalesce((item->>'id')::uuid,gen_random_uuid()),(item->'ids'->>0)::uuid,(item->'ids'->>1)::uuid,
  coalesce((item->>'friendly')::boolean,false),item-'id'-'ids'-'friendly'
FROM legacy_league,jsonb_array_elements(state->'matches') item;

INSERT INTO poker_outcomes(profile,opponent,opponent_name,friendly,score,delta,rating_after,reason,stacks,review)
SELECT (entry->>0)::uuid,(entry->1->>'opponentId')::uuid,entry->1->>'opponent',
  coalesce((entry->1->>'friendly')::boolean,false),(entry->1->>'score')::real,(entry->1->>'delta')::int,
  (SELECT rating FROM poker_ratings WHERE profile=(entry->>0)::uuid),entry->1->>'reason',
  CASE WHEN jsonb_typeof(entry->1->'stacks')='array'
    THEN ARRAY(SELECT value::int FROM jsonb_array_elements_text(entry->1->'stacks')) END,entry->1->'review'
FROM legacy_league,jsonb_array_elements(state->'results') entry;

DO $$
BEGIN
  IF EXISTS (SELECT FROM legacy_league WHERE jsonb_typeof(state->'users') IS DISTINCT FROM 'array'
      OR jsonb_array_length(state->'users')<>(SELECT count(*) FROM poker_ratings)
      OR jsonb_array_length(state->'results')<>(SELECT count(*) FROM poker_outcomes)
      OR jsonb_array_length(state->'matches')<>(SELECT count(*) FROM poker_duels)) THEN
    RAISE EXCEPTION 'Incomplete league migration';
  END IF;
END $$;

DELETE FROM poker_rooms WHERE code='ranked-v1';
ALTER TABLE poker_rooms ADD CONSTRAINT league_is_relational CHECK (code<>'ranked-v1');
