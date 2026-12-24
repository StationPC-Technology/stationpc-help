#!/bin/sh
set +x
set -eu
export LC_ALL=C
[ "$CI_PIPELINE_SOURCE" = push ] && [ "$CI_COMMIT_BRANCH" = "$CI_DEFAULT_BRANCH" ] &&
  [ "$CI_COMMIT_REF_PROTECTED" = true ] && [ "$CI_ENVIRONMENT_NAME" = preview ] || exit 1
: "${PREVIEW_IP:?missing preview address}"
export PREVIEW_TAG="ci-${CI_PIPELINE_ID:?missing pipeline ID}"
export DEEPSEEK_MODEL="${DEEPSEEK_MODEL:-deepseek-flash}"
case "$DEEPSEEK_MODEL" in [!A-Za-z0-9]*|*[!A-Za-z0-9._-]*) exit 1 ;; esac
[ "${#DEEPSEEK_MODEL}" -le 64 ] || exit 1
case "${DEEPSEEK_API_KEY:-}" in
  '') echo 'Preview will run without Ask AI.' ;;
  *[!A-Za-z0-9._=-]*) exit 1 ;;
  *) [ "${#DEEPSEEK_API_KEY}" -ge 8 ] && [ "${#DEEPSEEK_API_KEY}" -le 190 ] || exit 1 ;;
esac

# The protected runner uses the same local daemon as build-preview. Alternate
# Compose projects so an unhealthy update never destroys the previous container.
a=stationpc-help-preview
b=stationpc-help-preview-next
compose() {
  docker compose -p "$target" -f compose.preview.yaml "$@"
}
container() {
  docker ps -aq --filter "label=com.docker.compose.project=$1" --filter label=com.docker.compose.service=docs
}
old=$(container "$a")
other=$(container "$b")
target=$b
if [ -z "$old" ]; then
  old=$other
  target=$a
elif [ -n "$other" ]; then
  echo 'Both preview slots exist. Resolve the previous deployment first.' >&2
  exit 1
fi
case "$old" in *[!0-9a-f]*) exit 1 ;; esac
docker image inspect --format '{{.Id}}' "stationpc-preview:$PREVIEW_TAG" >/dev/null
compose config --quiet >/dev/null 2>&1
old_image=''
if [ -n "$old" ]; then old_image=$(docker inspect --format '{{.Config.Image}}' "$old"); fi
rollback() {
  trap - EXIT INT TERM HUP
  set +e
  failed=$(container "$target")
  if [ -n "$failed" ]; then docker rm -f "$failed" >/dev/null 2>&1; fi
  if [ -n "$old" ]; then
    docker start "$old" >/dev/null 2>&1 || echo 'Previous container needs manual recovery.' >&2
  fi
  echo 'Preview deployment failed.' >&2
  exit 1
}
trap rollback EXIT
trap 'exit 1' HUP INT TERM
if [ -n "$old" ]; then docker stop "$old" >/dev/null; fi
compose up -d --no-build --pull never --wait --wait-timeout 90 >/dev/null 2>&1
trap - EXIT HUP INT TERM
if [ -n "$old" ]; then docker rm "$old" >/dev/null || echo 'Previous container retained.'; fi
case "$old_image" in
  stationpc-preview:ci-*) docker image rm "$old_image" >/dev/null 2>&1 || true ;;
esac
echo "Preview healthy ($target)"
