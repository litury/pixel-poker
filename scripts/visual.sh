set -euo pipefail

export POKER_PORT="${VISUAL_PORT:-18085}"
export APP_ORIGINS="http://127.0.0.1:$POKER_PORT"
export POSTGRES_PASSWORD="$(node -p "require('node:crypto').randomBytes(24).toString('hex')")"
export ALLOW_GUESTS=true QUICK_PROGRESS=true NEXT_PUBLIC_GAME_PLATFORM=web
export TELEGRAM_BOT_TOKEN='' VK_APP_ID='' VK_APP_SECRET='' OWNER_PASSCODE='' TYPESAFE_API_KEY='' POKER_REVIEW_KEY=''
project="pp-visual-$(node -p "require('node:crypto').randomUUID()")"
compose() {
  docker compose -p "$project" -f docker-compose.yml "$@"
}
trap 'compose down --volumes --rmi local' EXIT
compose up --build --wait -d
node scripts/visual.mjs "$POKER_PORT"
node scripts/previewEffects.mjs "$POKER_PORT"
