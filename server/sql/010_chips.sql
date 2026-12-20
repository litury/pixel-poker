CREATE TABLE poker_wallets (
  player uuid PRIMARY KEY REFERENCES poker_players(id),
  public_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  name text NOT NULL,
  balance bigint NOT NULL CHECK (balance >= 0),
  manual_net bigint NOT NULL DEFAULT 0,
  manual_hands integer NOT NULL DEFAULT 0,
  bonus_day date NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date
);
CREATE INDEX poker_wallet_top ON poker_wallets(manual_net DESC,public_id) WHERE manual_hands>0;

CREATE TABLE poker_chip_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player uuid NOT NULL REFERENCES poker_wallets(player),
  kind text NOT NULL CHECK (kind IN ('start','daily','refill','manual','auto','carry')),
  amount integer NOT NULL,
  hand integer,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX poker_chip_recent ON poker_chip_log(player,id DESC);
