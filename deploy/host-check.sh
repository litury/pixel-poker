set -euo pipefail
disk=$(df -Pk /var/lib/docker | awk 'NR==2 {print $4}')
memory=$(awk '/^MemAvailable:/ {print $2}' /proc/meminfo)
issues=()
((disk>=2097152)) || issues+=(disk)
((memory>=153600)) || issues+=(memory)
systemctl is-active --quiet pixel-poker-backup.timer || issues+=(timer)
test "$(systemctl show pixel-poker-backup.service -p Result --value)" = success || issues+=(backup)
test -n "$(find /var/backups/pixel-poker -name 'poker-*.dump.gpg' -type f -size +0c -mmin -1800 -print -quit)" || issues+=(snapshot)
for service in "${WEB_PROJECT:?}-api" "$WEB_PROJECT-db" "$WEB_PROJECT-proxy" "${TG_PROJECT:?}-proxy" "${VK_PROJECT:?}-proxy"; do
  status=$(docker inspect "$service-1" 2>/dev/null | jq -r '.[] | [.Id,.State.Running,.RestartCount,(.State.Health.Status // "none")] | @tsv' || true)
  read -r container running restarts health <<< "$status"
  if [[ $running != true || $health == unhealthy ]]; then issues+=("$service"); continue; fi
  file="$STATE_DIRECTORY/$service"
  if [[ -f $file ]]; then
    read -r prior count < "$file"
    if [[ $container == "$prior" && $restarts -gt $count ]]; then issues+=("$service-restart"); fi
  fi
  echo "$container $restarts" > "$file"
done
echo "diskFreeKiB=$disk memoryAvailableKiB=$memory issues=${issues[*]:-none}"
current="${issues[*]:-ok}"
previous=$(cat "$STATE_DIRECTORY/last" 2>/dev/null || echo ok)
if [[ $previous != "$current" && -n ${ALERT_BOT_TOKEN:-} && -n ${ALERT_CHAT_ID:-} ]]; then
  [[ $ALERT_BOT_TOKEN =~ ^[0-9]+:[a-zA-Z0-9_-]+$ ]]
  printf 'url = "https://api.telegram.org/bot%s/sendMessage"\n' "$ALERT_BOT_TOKEN" |
    curl --config - --silent --fail --max-time 8 -o /dev/null --data-urlencode "chat_id=$ALERT_CHAT_ID" --data-urlencode "text=Pixel Poker VPS: $current"
fi
if [[ $previous != "$current" && -n ${ALERT_WEBHOOK:-} ]]; then
  jq -nc --arg state "$current" '{event:"pixel_poker_host",state:$state}' |
    curl --silent --fail --proto '=https' --max-time 8 -o /dev/null -H 'Content-Type: application/json' --data-binary @- "$ALERT_WEBHOOK"
fi
echo "$current" > "$STATE_DIRECTORY/last"
[[ $current == ok ]]
