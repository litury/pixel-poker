set -euo pipefail
web=https://pixelpoker.online
registry=ghcr.io/litury/pixel-poker
sha=${GITHUB_SHA:?}
[[ $sha =~ ^[0-9a-f]{40}$ ]]
revision=$(sh scripts/revision.sh)
images=(api web telegram vk)
push_image() {
  for delay in 2 5 10; do
    docker push --platform linux/amd64 "$1" && return 0
    sleep "$delay"
  done
  return 1
}
ensure_head() {
  test "$(gh api "repos/$GITHUB_REPOSITORY/commits/main" --jq .sha)" = "$sha"
}
trigger() {
  local payload status
  payload=$(jq -nc --arg sha "$sha" '{ref:"refs/heads/main",after:$sha,head_commit:{id:$sha,message:"Verified main"},commits:[]}')
  status=$(curl --silent --show-error --max-time 60 -o /dev/null -w '%{http_code}' \
    -H 'Content-Type: application/json' -H 'X-GitHub-Event: push' --data "$payload" "${1:?}") || return 1
  [[ $status == 2* ]]
}
verify() {
  local target=$1 platform=$2 expected=$3
  for attempt in {1..75}; do
    if EXPECTED_COMMIT="$expected" EXPECTED_PLATFORM="$platform" EXPECTED_REVISION="$4" node scripts/monitor.mjs "$target"; then
      return 0
    fi
    sleep 5
  done
  return 1
}
if [[ ${1:?} == legacy ]]; then
  ensure_head
  trigger "$WEBHOOK"
  verify "$web" web "" "$revision"
  exit
fi
[[ $TELEGRAM_URL =~ ^https://[a-zA-Z0-9.-]+$ && $TELEGRAM_BOT =~ ^[a-zA-Z0-9_]+$ ]]
[[ $VK_URL =~ ^https://[a-zA-Z0-9.-]+$ && $VK_APP_ID =~ ^[0-9]+$ ]]
if [[ $1 == build || $1 == test ]]; then
  if [[ $1 == test ]]; then
    registry="pp-registry-test-$$"
    trap 'for image in "${images[@]}"; do docker image rm "$registry-$image:$sha" >/dev/null 2>&1 || true; done' EXIT
  fi
  for image in "${images[@]}"; do
    target=web
    platform=web
    site=$web
    if [[ $image == api ]]; then target=api; fi
    if [[ $image == telegram ]]; then platform=telegram; site=$TELEGRAM_URL; fi
    if [[ $image == vk ]]; then platform=vk; site=$VK_URL; fi
    tag="$registry-$image:$sha"
    docker build --target "$target" --build-arg SOURCE_COMMIT="$sha" \
      --build-arg VITE_GAME_PLATFORM="$platform" --build-arg VITE_SITE_URL="$site" \
      --build-arg VITE_VK_APP_ID="$VK_APP_ID" \
      --build-arg VITE_PAIRING_ORIGIN="$web" --build-arg VITE_TELEGRAM_BOT="$TELEGRAM_BOT" \
      --label "org.opencontainers.image.source=https://github.com/$GITHUB_REPOSITORY" \
      --label "org.opencontainers.image.revision=$sha" -t "$tag" .
    if [[ $image == api ]]; then
      test "$(docker run --rm --entrypoint cat "$tag" /app/commit.txt)" = "$sha"
      test "$(docker run --rm --entrypoint cat "$tag" /app/revision.txt)" = "$revision"
    else
      docker run --rm --entrypoint nginx "$tag" -t
      docker run --rm --entrypoint sh "$tag" -ec 'sh /publish.sh; cat /srv/current/index.html' |
        grep -F "name=\"platform\" content=\"$platform\"" >/dev/null
    fi
  done
  bash scripts/testRegistry.sh "$registry"
  if [[ $1 == build ]]; then
    for image in "${images[@]}"; do push_image "$registry-$image:$sha"; done
  fi
  exit
fi
[[ $1 == release && $WEBHOOK == https://* && $TELEGRAM_WEBHOOK == https://* && $TELEGRAM_WEBHOOK != "$WEBHOOK" ]]
[[ $VK_WEBHOOK == https://* && $VK_WEBHOOK != "$WEBHOOK" && $VK_WEBHOOK != "$TELEGRAM_WEBHOOK" ]]
ensure_head
previous=$(curl -fsS --max-time 10 "$web/health" | jq -er '.commit // ""')
rollback=false
if [[ ${COMPATIBLE_SHA:-} == "$sha" && $previous =~ ^[a-f0-9]{40}$ && $previous != "$sha" ]]; then
  git fetch --depth=1 origin "$previous"
  if git diff --quiet "$previous" "$sha" -- server/sql deploy compose.registry.yml compose.telegram.yml compose.vk.yml; then
    for image in "${images[@]}"; do docker pull "$registry-$image:$previous"; done
    rollback=true
  fi
fi
promote() {
  local version=$1 expected_revision=$2
  for image in "${images[@]}"; do
    docker image inspect "$registry-$image:$version" >/dev/null || docker pull "$registry-$image:$version" || return 1
    docker tag "$registry-$image:$version" "$registry-$image:production" || return 1
    push_image "$registry-$image:production" || return 1
  done
  trigger "$WEBHOOK" || return 1
  verify "$web" web "$version" "$expected_revision" || return 1
  trigger "$TELEGRAM_WEBHOOK" || return 1
  trigger "$VK_WEBHOOK" || return 1
  verify "$TELEGRAM_URL" telegram "$version" "$expected_revision" || return 1
  verify "$VK_URL" vk "$version" "$expected_revision"
}
ensure_head
if ! promote "$sha" "$revision"; then
  if $rollback; then
    ensure_head
    echo "::warning::Restoring approved compatible images $previous"
    promote "$previous" ""
  fi
  exit 1
fi
