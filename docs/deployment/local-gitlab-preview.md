# GitLab 内网预览站

推送或合并到内网 GitLab 的默认分支后，预览服务器上的项目 Runner 构建镜像，并更新同一台服务器上的 Compose 服务。当前预览地址为 `http://172.16.0.251:3002`。产品和运营确认预览后，再把已评审的提交发布到 GitHub。

## 在预览服务器配置 Runner

在预览服务器（当前为 `172.16.0.251`）用 Docker 运行 GitLab Runner。服务器需能访问内网 GitLab；镜像构建沿用这台机器的 Docker 镜像拉取配置。

1. 在 GitLab 项目进入 **Settings → CI/CD → Runners**，创建项目 Runner，标签填 `stationpc-preview`。启用 **Protected**，关闭 **Run untagged jobs**。确认项目默认分支也已保护，只允许有发布权限的成员推送或合并。
2. 在预览服务器启动 Runner 容器，再用 Docker executor 注册。按提示输入内网 GitLab 网页的实例地址和项目 Runner 的认证 token。

   ```bash
   docker run -d --name stationpc-preview-runner --restart unless-stopped \
     -v stationpc-preview-runner-config:/etc/gitlab-runner \
     -v /var/run/docker.sock:/var/run/docker.sock \
     gitlab/gitlab-runner:alpine

   docker exec -it stationpc-preview-runner gitlab-runner register \
     --executor docker \
     --docker-image docker:28-cli \
     --docker-volumes /var/run/docker.sock:/var/run/docker.sock
   ```

3. 在 GitLab 项目确认 Runner 显示在线，标签是 `stationpc-preview`。标签要填在 Runner 的 **Tags** 字段。

挂载 Docker socket 会授予作业宿主机 Docker 管理权限，因此此 Runner 仅用于本项目和受保护分支。流水线使用 `docker:28-cli`，预览容器用自带的 Node.js 执行健康检查。

## 设置 GitLab 变量

在项目 **Settings → CI/CD → Variables** 添加以下变量，启用 **Protect variable**。若预览服务器更换 IP，更新 `PREVIEW_IP` 后重新构建即可。

| 变量 | 当前值 | 用途 |
| --- | --- | --- |
| `PREVIEW_IP` | `172.16.0.251` | 端口绑定地址和站点 URL |
| `NPM_REGISTRY` | `https://registry.npmmirror.com` | Docker 构建时使用的 npm 源。留空时使用 npm 官方源 |
| `FEEDBACK_API_URL` | 反馈服务的完整接口 URL | 预览容器提交反馈时使用 |
| `FEEDBACK_API_TOKEN` | 反馈服务签发的令牌 | 预览容器请求反馈服务时鉴权。将可见性设为 **Masked** |
| `DEEPSEEK_API_KEY` | 可选，默认留空 | Ask AI 服务端凭据，设为 **Masked** 并限定到 `preview` 环境 |
| `DEEPSEEK_MODEL` | `deepseek-flash` | 可选，覆盖模型名称 |

Compose 只将问答变量传给运行中的服务。不要在构建参数、前端或作业日志中输出凭据。未配置密钥时，问答面板会提示尚未配置，文档和搜索不受影响。访问预览站的 `HEAD /api/chat` 可检查密钥是否已注入，204 表示已配置，503 表示留空。该请求不会调用模型。启用后只使用公开问题测试，详见[运行时配置与数据范围](DEPLOYMENT.md#6-服务器运行时环境变量)。

在项目的 **Settings → CI/CD → General pipelines** 中确认启用了 **Prevent outdated deployment jobs**，避免较旧的流水线晚到时覆盖已经发布的新版本。

## 验证首次部署

推送包含 `.gitlab-ci.yml` 的提交到**内网 GitLab 默认分支**。在 GitLab 的 **Build → Pipelines** 查看 `deploy-preview`。作业会先构建镜像，成功后再更新 `stationpc-help-preview` 项目下的 `docs` 服务。Compose 等待预览容器的 `/zh/desktop` 返回 HTTP 200，最长等待 90 秒。构建失败时，现有预览容器继续运行。

自动部署沿用手动部署的项目名 `stationpc-help-preview` 和服务名 `docs`。如果服务器上已有这个项目的手动实例，第一次作业会直接更新该实例。

预览容器通过健康检查后，流水线会按 Compose 项目标签清理本项目无标签且未被容器引用的旧镜像。手动部署后也可以查询和清理同一范围：

```bash
docker image ls --filter dangling=true --filter label=com.docker.compose.project=stationpc-help-preview
docker image prune --filter label=com.docker.compose.project=stationpc-help-preview
```

```bash
docker compose -p stationpc-help-preview -f compose.preview.yaml ps
curl --noproxy '*' -fsS -o /dev/null -w '%{http_code}\n' \
  http://172.16.0.251:3002/zh/desktop
```

从办公网电脑访问首页、中文文档并试一次搜索。反馈变量配置完成后，在文档页提交一次测试反馈，确认页面显示提交成功。作业待执行时先看 Runner 是否在线、标签是否匹配，以及默认分支是否受保护。构建停在 `npm ci` 时核对 `NPM_REGISTRY`，并检查构建容器能否连接该源。

## 手动部署

在服务器的仓库根目录 `.env` 设置 `PREVIEW_IP` 和可选的 `NPM_REGISTRY`。需要使用反馈时，在同一文件设置 `FEEDBACK_API_URL` 和 `FEEDBACK_API_TOKEN`。切到待评审提交后执行：

```bash
docker compose --progress plain -p stationpc-help-preview -f compose.preview.yaml build &&
docker compose -p stationpc-help-preview -f compose.preview.yaml up -d --no-build --pull never --wait --wait-timeout 90
```
