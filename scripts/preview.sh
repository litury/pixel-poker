set -euo pipefail
cd "$(dirname "$0")/.."
if [[ ${1:-} != test ]]; then npm run build; fi
container=$(docker run --rm -d -e POSTGRES_PASSWORD=preview -e POSTGRES_DB=poker_test -p 127.0.0.1::5432 postgres:16-alpine)
trap 'if [[ -n ${child:-} ]]; then kill "$child" 2>/dev/null || true; wait "$child" || true; fi; docker stop "$container" >/dev/null' EXIT
trap 'exit 130' INT TERM
for attempt in {1..60}; do
  if docker exec "$container" pg_isready -h 127.0.0.1 -U postgres >/dev/null; then break; fi
  sleep .5
done
port=$(docker port "$container" 5432/tcp | cut -d: -f2)
export DATABASE_URL="postgres://postgres:preview@127.0.0.1:$port/poker_test"
if [[ ${1:-} == test ]]; then
  TEST_DATABASE_URL="$DATABASE_URL" npm run test:server
  exit
fi
export API_PORT=5191 APP_ORIGINS=http://127.0.0.1:5191 NODE_ENV=production
export PLUS_SANDBOX=false ALLOW_GUESTS=true QUICK_PROGRESS=true
bun --no-env-file server/src/index.ts &
child=$!
wait "$child"
