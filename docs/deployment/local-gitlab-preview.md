# GitLab 内网预览站

推送或合并到内网 GitLab 的受保护默认分支后，预览服务器上的项目 Runner 构建镜像，并更新同一台服务器上的 Compose 服务。当前预览地址为 `http://172.16.0.251:3002`。产品和运营确认预览后，再把已评审的提交发布到 GitHub。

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

挂载 Docker socket 会授予作业宿主机 Docker 管理权限，因此此 Runner 仅用于本项目和受保护默认分支的可信作业。锁定项目 Runner，不同项目或不可信分支不得共享它的 Docker daemon。构建和部署必须调度到同一台主机。限制 CI 配置修改和流水线变量覆盖权限，禁止 MR 使用受保护的变量和 Runner。流水线使用 `docker:28-cli`，预览容器用自带的 Node.js 执行健康检查。

## 设置 GitLab 变量

管理员在 **Settings → CI/CD → Variables** 配置变量，使用普通 Variable 类型并开启 **Protect variable**。仅非敏感的构建参数允许使用通用范围。问答与反馈均限制环境范围为精确的 `preview`。审计项目、群组和实例级变量，移除更宽范围的同名密钥和可覆盖的流水线参数。

| 名称 | 环境范围 | 设置 |
| --- | --- | --- |
| `PREVIEW_IP` | `*` | 当前 `172.16.0.251`，用于构建站点 URL 与绑定端口 |
| `NPM_REGISTRY` | `*` | 可选，默认 npm 官方源，内网可用 `https://registry.npmmirror.com` |
| `FEEDBACK_API_URL` | `preview` | 反馈服务完整地址 |
| `FEEDBACK_API_TOKEN` | `preview` | 反馈令牌，启用掩码及隐藏 |
| `DEEPSEEK_API_KEY` | `preview` | 仅供内网预览的独立密钥。选择 **Masked and hidden**，启用 **Protect variable**，关闭 **Expand variable reference** |
| `DEEPSEEK_MODEL` | `preview` | 非敏感变量，默认 `deepseek-flash` |

[GitLab 隐藏变量](https://docs.gitlab.com/ci/variables/#hide-a-cicd-variable)需在创建时选择。旧变量无法直接改为隐藏，先准备独立新凭据并在维护窗口替换。若版本不支持隐藏或环境范围，先升级或保持预览问答未配置。禁止用通用范围的密钥代替。禁用 `CI_DEBUG_TRACE` 和 `CI_DEBUG_SERVICES`，不要打印环境、完整 Compose 配置、容器详情和日志。若版本与授权支持，保护 `preview` 环境并限制可部署成员。

在 **Settings → CI/CD → General pipelines** 开启 **Prevent outdated deployment jobs**。仅允许可信维护者合并 CI、构建或部署改动。为预览密钥独立设置预算及告警。Office LAN 的 HTTP 服务只适合受控网络和公开测试问题。

## 发布与验收

1. 推送或合并到受保护默认分支。工作流仅接受该分支的 push，未保护分支、MR 与调试流水线不运行。
2. `build-preview` 不引用环境，清除可能残留的服务端变量，仅构建本机镜像 `stationpc-preview:ci-<流水线 ID>`。两个作业之间不传递密钥、dotenv 或制品。构建失败时旧站保持运行。
3. `deploy-preview` 为唯一声明 `preview` 环境的作业。部署脚本复核分支与环境，对模型名和密钥格式做校验，检查镜像与 Compose 配置。Compose 从作业环境向运行容器注入服务端变量，不在部署作业构建、拉取镜像或输出配置。作业由 resource_group 串行化。
4. Compose 项目 `stationpc-help-preview` 和 `stationpc-help-preview-next` 交替接管端口，服务名均为 `docs`。单机切换端口会有短暂中断。旧容器保留至新实例中文文档返回 200 且 HEAD /api/chat 返回对应的 204 或 503，最长等待 90 秒。失败时删除失败容器并尝试重启保留了原镜像和变量的旧容器，成功才移除旧容器并清理其 CI 镜像标签。
5. 作业应输出 `Preview healthy` 和当前项目名。确认站点、搜索、反馈和密钥状态。HEAD 请求不消费模型额度，204 仅代表已注入，503 代表未配置。未设置密钥时新预览容器停用问答，文档和搜索仍可用。

```bash
docker ps -a --filter label=com.docker.compose.service=docs --format '{{.Names}} {{.Status}}'
curl --noproxy '*' -fsS -o /dev/null -w '%{http_code}\n' http://172.16.0.251:3002/zh/desktop
curl --noproxy '*' -sSI -o /dev/null -w '%{http_code}\n' http://172.16.0.251:3002/api/chat
```

## 轮换、重启与回滚

- 使用新的预览凭据更新受保护变量，通过受保护默认分支的新 push 发布。环境变量只在创建容器时读取。启动新流水线，避免使用旧流水线快照。确认服务可用后撤销旧凭据。禁用时删除变量、撤销凭据并重新发布。
- 单纯重启可对已核实的当前容器执行 `docker restart <容器名>`。如要回滚已成功发布的版本，通过评审回退对应应用提交，保留现有 CI 保护和可信部署脚本。
- 若 Runner 失联或强制取消导致两个槽位同时存在，脚本会停止后续切换。确认无部署运行，依据最后成功作业的项目名确定旧容器。停止失败的新容器，启动原容器，验证 HTTP 后仅删除确定废弃的容器。不要执行会同时删除两个项目或卷的清理命令。
- 不要用含密钥的手动构建替代 CI。旧 `scripts/deploy/preview-docker-deploy.sh` 属于独立手动链路，不在当前 GitLab 流水线中调用。数据范围和调用限制见[运行时配置](DEPLOYMENT.md#6-服务器运行时环境变量)。
