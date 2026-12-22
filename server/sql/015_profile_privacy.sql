CREATE OR REPLACE VIEW poker_private_profiles AS
  SELECT id AS player, premium_until FROM poker_players WHERE private_profile;
