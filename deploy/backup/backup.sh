#!/bin/bash
set -euo pipefail
umask 077
cd /var/backups/pixel-poker
exec 9>.lock
flock -n 9
database="${POKER_DB_CONTAINER:?}"
key=/etc/pixel-poker/backup.key
check=/etc/pixel-poker/verify.sql
schema=$(cd /etc/pixel-poker/sql && LC_ALL=C sha256sum [0-9][0-9][0-9]_*.sql | sha256sum | cut -d' ' -f1)
name="poker-$(date -u +%Y%m%dT%H%M%SZ).dump.gpg"
instance=""
cleanup() {
  rm -f -- "$name.partial"
  if [[ -n "$instance" ]]; then docker rm -fv "$instance" >/dev/null; fi
}
trap cleanup EXIT
verify() {
  docker exec -i "$1" psql -X -q -v ON_ERROR_STOP=1 -v schema_hash="$schema" -U poker -d poker < "$check"
}
docker exec "$database" pg_dump -U poker -d poker -Fc --no-owner --no-acl |
  gpg --batch --pinentry-mode loopback --passphrase-file "$key" --symmetric --cipher-algo AES256 --output "$name.partial"
mv "$name.partial" "$name"
verify "$database"
if [[ ! -f .verified || -n "$(find .verified -mmin +10000)" || ${1:-} == verify ]]; then
  image=$(docker inspect --format '{{.Image}}' "$database")
  instance=$(docker run --network none --memory 224m --cpus .5 -d -e POSTGRES_USER=poker -e POSTGRES_DB=poker -e POSTGRES_HOST_AUTH_METHOD=trust "$image")
  for attempt in {1..60}; do
    if docker exec "$instance" pg_isready -h 127.0.0.1 -U poker -d poker >/dev/null; then break; fi
    sleep 1
  done
  gpg --batch --pinentry-mode loopback --passphrase-file "$key" --decrypt "$name" |
    docker exec -i "$instance" pg_restore --exit-on-error --no-owner --no-acl -U poker -d poker
  verify "$instance"
  touch .verified
  echo "Restore and wallet checks passed"
fi
find . -maxdepth 1 -type f -name 'poker-*.dump.gpg' -mmin +20160 -delete
echo "Encrypted backup ready: $name"
