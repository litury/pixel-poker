#!/bin/bash
set -euo pipefail
umask 077
snapshot=${1:?Encrypted snapshot required}
sql=$(cd "${2:?Directory with SQL from the snapshot release required}" && pwd)
key=${BACKUP_KEY:-/etc/pixel-poker/backup.key}
test -r "$snapshot" && test -r "$key"
schema=$(cd "$sql" && export LC_ALL=C && sha256sum [0-9][0-9][0-9]_*.sql | sha256sum | cut -d' ' -f1)
instance=$(docker run --network none --memory 224m --cpus .5 -d -e POSTGRES_USER=poker -e POSTGRES_DB=poker -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16-alpine)
trap 'docker rm -fv "$instance" >/dev/null' EXIT
for attempt in {1..60}; do
  if docker exec "$instance" pg_isready -h 127.0.0.1 -U poker -d poker >/dev/null; then break; fi
  sleep 1
done
gpg --batch --pinentry-mode loopback --passphrase-file "$key" --decrypt "$snapshot" |
  docker exec -i "$instance" pg_restore --exit-on-error --no-owner --no-acl -U poker -d poker
docker exec -i "$instance" psql -X -U poker -d poker -v ON_ERROR_STOP=1 -v schema_hash="$schema" < "$(dirname "$0")/verify.sql"
if [[ -n ${3:-} ]]; then
  target=$(cd "$3" && pwd)
  export LC_ALL=C
  for file in "$sql"/[0-9][0-9][0-9]_*.sql; do cmp "$file" "$target/$(basename "$file")"; done
  signature() {
    docker exec "$instance" psql -XAt -U poker -d poker -c 'SELECT (SELECT count(*) FROM poker_players),(SELECT count(*) FROM poker_logins),(SELECT sum(balance) FROM poker_wallets),(SELECT sum(rating) FROM poker_ratings)'
  }
  before=$(signature)
  (
    cd "$target"
    echo 'BEGIN;'
    for file in [0-9][0-9][0-9]_*.sql; do
      [[ $file =~ ^[0-9]{3}_[a-z0-9_]+\.sql$ ]] || exit 1
      [[ ! -e "$sql/$file" ]] || continue
      cat "$file"
      printf "\nINSERT INTO poker_migrations(name,checksum,applied_at) VALUES('%s','%s',now());\n" "$file" "$(sha256sum "$file" | cut -d' ' -f1)"
    done
    echo 'COMMIT;'
  ) | docker exec -i "$instance" psql -Xq -U poker -d poker -v ON_ERROR_STOP=1
  schema=$(cd "$target" && sha256sum [0-9][0-9][0-9]_*.sql | sha256sum | cut -d' ' -f1)
  docker exec -i "$instance" psql -X -U poker -d poker -v ON_ERROR_STOP=1 -v schema_hash="$schema" < "$(dirname "$0")/verify.sql"
  [[ $(signature) == "$before" ]]
  echo "Upgrade verified. Account counts, balances and rating totals match."
fi
echo "Verified isolated restore. Production unchanged."
