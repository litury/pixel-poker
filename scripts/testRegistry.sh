set -euo pipefail
registry=${1:?}
export RELEASE_TAG=${GITHUB_SHA:?}
export POSTGRES_PASSWORD=$(openssl rand -hex 18)
export TELEGRAM_BOT_TOKEN='' VK_APP_SECRET='' VK_APP_ID='' VK_SERVICE_TOKEN='' OWNER_PASSCODE='' POKER_REVIEW_KEY=''
export POKER_HOST=web.example.org TELEGRAM_HOST=tg.example.org VK_HOST=vk.example.org ALLOW_GUESTS=true
project="pp-test-$(openssl rand -hex 6)"
docker network create --internal "$project" >/dev/null
configs=$(mktemp -d)
compose() {
  local variant=$1
  shift
  docker compose -p "$project-$variant" -f "$configs/$variant.json" "$@"
}
cleanup() {
  for variant in vk telegram registry; do
    if [[ -s $configs/$variant.json ]]; then compose "$variant" down -v; fi
  done
  rm -rf "$configs"
  docker network rm "$project" >/dev/null
}
trap cleanup EXIT
for variant in registry telegram vk; do
  docker compose -p "$project-$variant" -f "compose.$variant.yml" config --format json |
    jq --arg registry "$registry" --arg network "$project" '
      del(.networks["dokploy-network"], .services.proxy.networks["dokploy-network"], .services.proxy.labels) |
      .networks.game.name=$network |
      .services.proxy.ports=["127.0.0.1::80"] |
      .services |= with_entries(if (.value.image | startswith("ghcr.io/litury/pixel-poker-"))
        then .value.image |= sub("^ghcr.io/litury/pixel-poker";$registry) | .value.pull_policy="never" else . end)' > "$configs/$variant.json"
  compose "$variant" up -d
  platform=web
  origin=$POKER_HOST
  if [[ $variant == telegram ]]; then platform=telegram; origin=$TELEGRAM_HOST; fi
  if [[ $variant == vk ]]; then platform=vk; origin=$VK_HOST; fi
  url=http://$(compose "$variant" port proxy 80)
  for attempt in {1..20}; do
    if EXPECTED_PLATFORM=$platform EXPECTED_COMMIT=$RELEASE_TAG node scripts/monitor.mjs "$url"; then break; fi
    sleep 1
  done
  EXPECTED_PLATFORM=$platform EXPECTED_COMMIT=$RELEASE_TAG node scripts/monitor.mjs "$url"
  curl -fsS -H "Origin: https://$origin" "$url/health" >/dev/null
  test "$(curl -sS -o /dev/null -w '%{http_code}' -H 'Origin: https://invalid.example' "$url/api/ticket")" = 403
done
echo "Shared API, Web, Telegram and VK verified"
