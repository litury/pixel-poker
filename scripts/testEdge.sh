set -euo pipefail
cd "$(dirname "$0")/.."
project=pp-edge-$(node -p "require('node:crypto').randomUUID()")
volume="$project-site"
first=1111111111111111111111111111111111111111
second=2222222222222222222222222222222222222222
cleanup() {
  docker rm -f "$project" >/dev/null 2>&1 || true
  docker volume rm "$volume" >/dev/null
  docker image rm "$project:$first" "$project:$second" >/dev/null 2>&1 || true
}
docker volume create "$volume" >/dev/null
trap cleanup EXIT
for sha in "$first" "$second"; do
  docker build --target web --build-arg SOURCE_COMMIT="$sha" --build-arg VITE_GAME_PLATFORM=telegram -t "$project:$sha" .
done
publish() {
  docker run --rm --network none -v "$volume:/srv" --entrypoint sh "$project:$1" -ec '
    echo "$1" > "/usr/share/nginx/html/assets/$1.js"
    sh /publish.sh
  ' sh "$1"
}
publish "$first"
docker run -d --name "$project" -p 127.0.0.1::80 -v "$volume:/srv:ro" \
  -v "$PWD/deploy/edge.conf:/etc/nginx/conf.d/default.conf:ro" \
  -v "$PWD/deploy/routes.inc:/etc/nginx/routes.inc:ro" nginx:1.28-alpine
url=http://$(docker port "$project" 80/tcp)
check() {
  local html
  html=$(curl --retry 5 --retry-connrefused --retry-delay 1 -fsS "$url/league")
  [[ $html == *"name=\"commit\" content=\"$1\""* ]]
  [[ $html == *'name="platform" content="telegram"'* ]]
  test "$(curl -fsS "$url/assets/$first.js")" = "$first"
}
check "$first"
publish "$second"
check "$second"
publish "$first"
check "$first"
test "$(curl -fsS "$url/assets/$second.js")" = "$second"
echo "Live edge switch and rollback passed"
