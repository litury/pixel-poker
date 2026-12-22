set -euo pipefail
cd "$(dirname "$0")/.."
cleanup() {
  if [[ -n ${child:-} ]]; then kill "$child" 2>/dev/null || true; wait "$child" || true; fi
  if [[ -n ${container:-} ]]; then docker stop "$container" >/dev/null; fi
}
trap cleanup EXIT
trap 'exit 130' INT TERM
envflag=--no-env-file
if [[ ${1:-} == local ]]; then
  envflag=--env-file=.env.local
else
  container=$(docker run --rm -d -e POSTGRES_PASSWORD=preview -e POSTGRES_DB=poker_test -p 127.0.0.1::5432 postgres:16-alpine)
  for attempt in {1..60}; do
    if docker exec "$container" pg_isready -h 127.0.0.1 -U postgres >/dev/null; then break; fi
    sleep .5
  done
  port=$(docker port "$container" 5432/tcp | cut -d: -f2)
  export DATABASE_URL="postgres://postgres:preview@127.0.0.1:$port/poker_test"
  export ALLOW_GUESTS=true QUICK_PROGRESS=true
fi
if [[ ${1:-} == test ]]; then
  TEST_DATABASE_URL="$DATABASE_URL" npm run test:server
  bash scripts/testRestore.sh "$container"
  exit
fi
export API_HOST=127.0.0.1 API_PORT=8790 APP_ORIGINS=http://127.0.0.1:${DEV_PORT:-5191}
if [[ ${1:-} == load ]]; then
  export API_PORT=18791 LOAD_PORT=18791 APP_ORIGINS=http://127.0.0.1:18791 NODE_ENV=production
  export LOAD_CONNECTIONS="${2:-100}"
  bun --no-env-file server/src/index.ts &
else
  export NODE_ENV=development
  bun "$envflag" --watch server/src/index.ts &
fi
child=$!
for attempt in {1..60}; do
  kill -0 "$child"
  if curl -fs --max-time 1 "http://127.0.0.1:$API_PORT/health" >/dev/null; then break; fi
  sleep .5
done
kill -0 "$child"
curl -fsS "http://127.0.0.1:$API_PORT/health" >/dev/null
if [[ ${1:-} == load ]]; then
  node --import tsx server/tests/load.ts
  ps -o rss= -p "$child"
else
  vite
fi
