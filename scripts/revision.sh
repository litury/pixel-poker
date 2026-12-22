set -eu
export LC_ALL=C
find app client components lib public server/src server/sql store deploy/nginx.conf deploy/traefik.conf deploy/frontend.conf deploy/routes.inc deploy/edge.conf deploy/publish.sh index.html package.json package-lock.json vite.config.ts tsconfig.json postcss.config.mjs Dockerfile docker-compose.yml compose.production.yml scripts/revision.sh -type f ! -name '*.test.ts' ! -path '*/__tests__/*' | sort | while read -r file; do
  sha256sum "$file"
done | sha256sum | cut -d' ' -f1
