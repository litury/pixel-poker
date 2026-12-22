#!/bin/sh
set -eu
cd /srv
source=/usr/share/nginx/html
release=$(cat /release-id)
test "${#release}" -eq 40
case "$release" in *[!0-9a-f]*) exit 1 ;; esac
test -s "$source/index.html"
grep -q "name=\"commit\" content=\"$release\"" "$source/index.html"
mkdir -p releases assets
cp -R "$source/assets/." assets/
if [ ! -d "releases/$release" ]; then
  temp=$(mktemp -d .stage-XXXXXX)
  trap 'rm -rf "$temp"' EXIT
  cp -R "$source/." "$temp/"
  chmod 755 "$temp"
  mv "$temp" "releases/$release"
fi
touch "releases/$release"
ln -sfn "releases/$release" next
mv -Tf next current
ls -1t releases | tail -n +4 | while read -r old; do
  [ "$old" = "$release" ] || rm -rf "releases/$old"
done
find assets -type f -mtime +7 | while read -r file; do
  keep=false
  for directory in releases/*; do
    if [ -f "$directory/$file" ]; then keep=true; break; fi
  done
  if [ "$keep" = false ]; then rm -f "$file"; fi
done
