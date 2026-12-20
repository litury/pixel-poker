\set ON_ERROR_STOP on
\getenv app_password METABASE_PASSWORD
\getenv reader_password REPORT_PASSWORD
CREATE ROLE metabase_app LOGIN PASSWORD :'app_password';
CREATE DATABASE metabase OWNER metabase_app;
CREATE ROLE poker_reports LOGIN PASSWORD :'reader_password';
GRANT CONNECT ON DATABASE poker TO poker_reports;
GRANT USAGE ON SCHEMA public TO poker_reports;
GRANT SELECT ON poker_daily,poker_retention,poker_quick_daily TO poker_reports;
ALTER ROLE poker_reports SET default_transaction_read_only = on;
