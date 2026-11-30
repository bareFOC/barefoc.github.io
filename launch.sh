#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

PORT="${PORT:-4000}"
HOST="${HOST:-127.0.0.1}"

if command -v bundle >/dev/null 2>&1; then
  bundle check >/dev/null 2>&1 || bundle install
  exec bundle exec jekyll serve --livereload --host "$HOST" --port "$PORT" "$@"
fi

CONTAINER_CMD=""
if command -v podman >/dev/null 2>&1; then
  CONTAINER_CMD="podman"
elif command -v docker >/dev/null 2>&1; then
  CONTAINER_CMD="docker"
fi

if [[ -n "$CONTAINER_CMD" ]]; then
  VOLUME_OPTS=":Z"
  if [[ "$CONTAINER_CMD" == "docker" ]]; then
    VOLUME_OPTS=""
  fi
  TTY_FLAGS=()
  if [[ -t 0 && -t 1 ]]; then
    TTY_FLAGS=(-it)
  fi
  echo "Bundler not found on host; starting Jekyll dev server via $CONTAINER_CMD on http://$HOST:$PORT"
  exec "$CONTAINER_CMD" run --rm "${TTY_FLAGS[@]}" \
    -p "$PORT:4000" \
    -p 35729:35729 \
    -v "$SCRIPT_DIR:/srv/jekyll$VOLUME_OPTS" \
    -v "barefoc-docs-bundle:/usr/local/bundle" \
    -w /srv/jekyll \
    docker.io/library/ruby:3.3 \
    bash -lc "bundle check >/dev/null 2>&1 || bundle install; exec bundle exec jekyll serve --livereload --host 0.0.0.0 --port 4000 $*"
fi

echo "Error: neither 'bundle' (Ruby/Bundler) nor 'podman'/'docker' was found in PATH." >&2
echo "Install Ruby + Bundler and run 'bundle install && bundle exec jekyll serve', or install Podman/Docker." >&2
exit 1
