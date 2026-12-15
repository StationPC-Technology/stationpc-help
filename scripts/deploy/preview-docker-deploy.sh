#!/bin/sh
# 内网预览站 Docker 部署脚本（服务器侧）。
#
# 由 GitLab CI 通过 SSH 调用，不直接手工执行：
#   IMAGE=... CONTAINER=... HOST_PORT=... ENV_FILE=... \
#     sh preview-docker-deploy.sh
#
# 设计目标：只操作自己的容器和镜像标签，不影响机器上其他服务：
#   - 不修改 /etc/docker/daemon.json
#   - 不使用 docker system prune / image prune
#   - 独立容器名、端口、env 文件；cgroup 内存上限；日志大小轮转
#
# 环境变量：
#   IMAGE             必填。完整镜像地址（含 tag）。
#   CONTAINER         容器名，默认 stationnas-docs-preview。
#   HOST_PORT         宿主机端口，默认 3001（容器内固定 3000）。
#   ENV_FILE          运行时环境变量文件，默认 /opt/stationnas-docs-preview/preview.env。
#   CONTAINER_MEMORY  容器内存上限，默认 768m。
#   LOCAL_REPO        服务器本地归档 tag 前缀，默认 ${CONTAINER}-image。
#   PREVIEW_KEEP      本地归档保留数量，默认 3。
set -eu

IMAGE="${IMAGE:?IMAGE is required}"
CONTAINER="${CONTAINER:-stationnas-docs-preview}"
HOST_PORT="${HOST_PORT:-3001}"
ENV_FILE="${ENV_FILE:-/opt/stationnas-docs-preview/preview.env}"
CONTAINER_MEMORY="${CONTAINER_MEMORY:-768m}"
LOCAL_REPO="${LOCAL_REPO:-${CONTAINER}-image}"
KEEP="${PREVIEW_KEEP:-3}"

HEALTH_URL="http://127.0.0.1:$HOST_PORT/"
RELEASE="${IMAGE##*:}"

command -v docker >/dev/null 2>&1 || { echo "ERROR: docker not found"; exit 1; }
command -v curl >/dev/null 2>&1 || { echo "ERROR: curl not found"; exit 1; }
[ -r "$ENV_FILE" ] || { echo "ERROR: $ENV_FILE not readable"; exit 1; }

# 反馈转发是 fail-closed 的：变量缺失或为空会导致 /api/feedback 一律 502，
# 只有用户点击提交时才暴露，所以在部署时就拦下来。
for key in FEEDBACK_API_URL FEEDBACK_API_TOKEN; do
  grep -Eq "^${key}=" "$ENV_FILE" || { echo "ERROR: missing $key in $ENV_FILE"; exit 1; }
  grep -Eq "^${key}=.+[^[:space:]]" "$ENV_FILE" || { echo "ERROR: $key is empty in $ENV_FILE"; exit 1; }
done

# 记录旧容器的实际运行镜像，重建同一 tag 后仍能恢复其版本。
PREV_IMAGE="$(docker inspect -f '{{.Image}}' "$CONTAINER" 2>/dev/null || true)"
PREV_RELEASE="$(docker inspect -f '{{index .Config.Labels "deploy.sha"}}' "$CONTAINER" 2>/dev/null || true)"

echo "==> Pulling $IMAGE"
docker pull "$IMAGE"
docker tag "$IMAGE" "$LOCAL_REPO:deployed-$RELEASE"

start_container() {
  docker run -d --name "$CONTAINER" \
    --restart unless-stopped \
    -p "0.0.0.0:$HOST_PORT:3000" \
    --env-file "$ENV_FILE" \
    --label "deploy.sha=$1" \
    --label "app=stationnas-docs-preview" \
    --memory "$CONTAINER_MEMORY" \
    --log-opt max-size=10m \
    --log-opt max-file=3 \
    "$2" >/dev/null
}

echo "==> Replacing container"
docker rm -f "$CONTAINER" >/dev/null 2>&1 || true

if ! start_container "$RELEASE" "$IMAGE"; then
  echo "ERROR: failed to start $IMAGE"
  if [ -n "$PREV_IMAGE" ]; then
    echo "==> Rolling back to $PREV_IMAGE"
    docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
    start_container "$PREV_RELEASE" "$PREV_IMAGE" || true
  fi
  exit 1
fi

echo "==> Waiting for health check"
OK=0
i=1
while [ "$i" -le 30 ]; do
  if curl -fsS --noproxy '*' --max-time 5 -o /dev/null "$HEALTH_URL" 2>/dev/null; then
    OK=1
    break
  fi
  sleep 2
  i=$((i + 1))
done

if [ "$OK" -ne 1 ]; then
  echo "ERROR: health check failed after 60s"
  docker logs --tail 100 "$CONTAINER" 2>&1 || true
  if [ -n "$PREV_IMAGE" ]; then
    echo "==> Rolling back to $PREV_IMAGE"
    docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
    start_container "$PREV_RELEASE" "$PREV_IMAGE" || true
    sleep 5
    if curl -fsS --noproxy '*' --max-time 5 -o /dev/null "$HEALTH_URL" 2>/dev/null; then
      echo "Rollback container is healthy"
    else
      echo "WARNING: rollback container is not healthy"
    fi
  else
    echo "WARNING: no previous image to roll back to"
  fi
  exit 1
fi

echo "Health check passed"
docker ps --filter "name=^/${CONTAINER}$" --format '{{.Status}}' || true

# 只清理本脚本维护的归档标签，其他服务的镜像标签不受影响。
docker image ls --filter "reference=$LOCAL_REPO:deployed-*" --format '{{.CreatedAt}}|{{.ID}}|{{.Tag}}' \
  | sort -r \
  | tail -n +$((KEEP + 1)) \
  | cut -d'|' -f3 \
  | sed "s#^#$LOCAL_REPO:#" \
  | xargs -r -n1 docker rmi || true

echo "Deploy finished: $IMAGE"
