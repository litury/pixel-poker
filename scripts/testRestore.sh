set -euo pipefail
container=${1:?PostgreSQL test container required}
db() { docker exec -i "$container" "$@"; }
schema=$(cd server/sql && LC_ALL=C sha256sum [0-9][0-9][0-9]_*.sql | sha256sum | cut -d' ' -f1)
db createdb -U postgres restore_test
db pg_dump -U postgres -Fc poker_test | db pg_restore -U postgres --exit-on-error -d restore_test
verify() {
  db psql -X -U postgres -d restore_test -v ON_ERROR_STOP=1 -v schema_hash="$schema" < deploy/backup/verify.sql
}
verify
db psql -X -U postgres -d restore_test -v ON_ERROR_STOP=1 -c "UPDATE poker_migrations SET checksum='invalid' WHERE name='015_profile_privacy.sql'"
if verify 2>/dev/null; then
  echo "Unexpected acceptance of a changed migration" >&2
  exit 1
fi
echo "Restore and migration checks passed"
