#!/bin/bash
# Cloud Assistant injects only validated, non-secret values and ciphertext here.
set +x
set -euo pipefail
umask 077
# DEPLOY_INPUTS
IMAGE="${IMAGE:?IMAGE is required}"
ENV_FILE="${ENV_FILE:-/etc/stationnas-docs.env}"
AI_FILE="${ENV_FILE%.env}-ai.env"
CONTAINER="${CONTAINER:-stationnas-docs}"
HOST_PORT="${HOST_PORT:-3000}"
REPO=ghcr.io/stationpc-technology/stationospro-docs
RELEASE="${IMAGE##*:}"
PREVIOUS="$CONTAINER-rollback"
PROBE="$CONTAINER-check-$$"
pending=''
renamed=0
replacing=0
committed=0
probe_started=0

fail() { echo "ERROR: $1" >&2; exit 1; }

remove_pair() {
  if [[ -n ${PAIR_ID:-} ]]; then
    aliyun-service data-encryption --remove-keypair -i "$PAIR_ID" >/dev/null 2>&1 || return 1
    PAIR_ID=''
  fi
}

cleanup() {
  local result=$?
  trap - EXIT INT TERM HUP
  set +e
  remove_pair
  [[ -z $pending ]] || rm -f -- "$pending"
  if (( probe_started )); then docker rm -f "$PROBE" >/dev/null 2>&1; fi
  if (( ! committed )); then
    if (( replacing )); then docker rm -f "$CONTAINER" >/dev/null 2>&1; fi
    if (( renamed )); then
      if docker rename "$PREVIOUS" "$CONTAINER" && docker start "$CONTAINER" >/dev/null; then
        echo "Previous container restored"
      else
        echo "ERROR: manual rollback required" >&2
      fi
    fi
  fi
  exit "$result"
}
trap cleanup EXIT
trap 'exit 1' INT TERM HUP

# The lock spans the complete handoff, including deployments still running after a CI timeout.
[[ -f $ENV_FILE && -r $ENV_FILE ]] || fail 'feedback config missing'
if [[ $ENV_FILE == /etc/stationnas-docs.env ]]; then
  [[ $EUID == 0 && ! -L $ENV_FILE && $(stat -c '%u:%a' "$ENV_FILE") == 0:600 ]] || fail 'unsafe production permissions'
fi
exec 9<"$ENV_FILE"
flock -n 9 || fail 'another deployment is running'
for key in FEEDBACK_API_URL FEEDBACK_API_TOKEN; do
  grep -Eq "^${key}=.*[^[:space:]]" "$ENV_FILE" || fail 'feedback config incomplete'
done
[[ ! -L $AI_FILE ]] || fail 'unsafe AI config path'
if [[ -e $AI_FILE ]]; then
  [[ -f $AI_FILE && $(stat -c '%u:%a' "$AI_FILE") == "$EUID:600" ]] || fail 'unsafe AI config permissions'
fi

env_args=(--env-file "$ENV_FILE")
if [[ -n ${PAIR_ID:-} || -n ${CIPHER:-} || -n ${AI_MODEL:-} ]]; then
  [[ -n ${PAIR_ID:-} && -n ${CIPHER:-} && ${AI_MODEL:-} =~ ^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$ ]] || fail 'invalid handoff'
  pending=$(mktemp "$AI_FILE.XXXXXXXX")
  # Decrypt before pulling the image. Plaintext travels only via this pipe to the 0600 file.
  if ! aliyun-service data-encryption -d -i "$PAIR_ID" -T "$CIPHER" 2>/dev/null |
    LC_ALL=C awk '
      NR != 1 || length < 8 || length > 190 || /[^A-Za-z0-9._=-]/ { exit 1 }
      { print "DEEPSEEK_API_KEY=" $0 }
      END { if (NR != 1) exit 1 }
    ' > "$pending" 2>/dev/null; then
    fail 'invalid or expired encrypted credential'
  fi
  remove_pair || fail 'temporary key removal failed'
  printf 'DEEPSEEK_MODEL=%s\n' "$AI_MODEL" >> "$pending"
  env_args+=(--env-file "$pending")
elif [[ -f $AI_FILE ]]; then
  env_args+=(--env-file "$AI_FILE")
fi

# Do not forward Docker errors, container logs or inspect output to Cloud Assistant.
leftover=$(docker ps -aq --filter "name=^/${PREVIOUS}$")
[[ -z $leftover ]] || fail 'unresolved rollback container'
timeout 1200 docker pull "$IMAGE" >/dev/null 2>&1 || fail 'image pull failed'
docker tag "$IMAGE" "$REPO:deployed-$RELEASE"
probe_started=1
docker run -d --name "$PROBE" "${env_args[@]}" "$IMAGE" >/dev/null 2>&1 || fail 'candidate failed to start'
ready=0
for ((i=0; i<20; i++)); do
  if docker exec "$PROBE" node -e '
    const check = async (path, method, expected) => {
      const res = await fetch("http://127.0.0.1:3000" + path, { method, redirect: "manual", signal: AbortSignal.timeout(3000) });
      if (res.status !== expected) throw new Error();
    };
    (async () => {
      await check("/zh/desktop", "GET", 200);
      if (process.argv[1] === "configured") await check("/api/chat", "HEAD", 204);
    })().catch(() => process.exit(1));
  ' "${pending:+configured}" >/dev/null 2>&1; then ready=1; break; fi
  sleep 2
done
(( ready )) || fail 'candidate health check failed'
docker rm -f "$PROBE" >/dev/null
probe_started=0

# Keep the exact previous container (image and all of its runtime settings) until commit.
old=$(docker ps -aq --filter "name=^/${CONTAINER}$")
if [[ -n $old ]]; then
  docker rename "$old" "$PREVIOUS"
  renamed=1
  docker stop "$PREVIOUS" >/dev/null
fi
replacing=1
docker run -d --name "$CONTAINER" --restart unless-stopped \
  -p "127.0.0.1:$HOST_PORT:3000" "${env_args[@]}" \
  --label "deploy.sha=$RELEASE" "$IMAGE" >/dev/null 2>&1 || fail 'replacement failed to start'
ready=0
for ((i=0; i<30; i++)); do
  if [[ $(curl --noproxy '*' -fs --max-time 5 -o /dev/null -w '%{http_code}' "http://127.0.0.1:$HOST_PORT/zh/desktop") == 200 ]]; then
    ready=1; break
  fi
  sleep 2
done
(( ready )) || fail 'replacement health check failed'

# Commit only after the actual bound service passes. Ignore interrupts during atomic rename.
trap '' INT TERM HUP
if [[ -n $pending ]]; then
  mv -fT -- "$pending" "$AI_FILE" || fail 'config commit failed'
  pending=''
fi
committed=1
if (( renamed )); then docker rm "$PREVIOUS" >/dev/null || echo 'WARNING: retained stopped container'; fi
docker image ls --filter "reference=$REPO:deployed-*" --format '{{.CreatedAt}}|{{.ID}}|{{.Tag}}' \
  | sort -r | tail -n +6 | cut -d'|' -f3 | sed "s#^#$REPO:#" | xargs -r -n1 docker rmi >/dev/null 2>&1 || true
echo 'Deployment healthy'
