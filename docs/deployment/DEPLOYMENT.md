# StationOS Pro 帮助中心部署指南

> 本文档描述 `StationPC-Technology/stationpc-help` 帮助中心的自动化部署流程。
> 切换步骤见 [域名切换手册](../cutover-checklist.md)。目标站点：`https://help.stationpc.com`（域名 DNS 由阿里云/腾讯云管理）
>
> 内网预览站（GitLab CI，评审后再发布公网）见 [本地 GitLab 内网预览站](local-gitlab-preview.md)。

## 架构总览

```
GitHub（公开仓库 StationPC-Technology/stationpc-help）
  └── GitHub Actions
       ├── CI  quality.yml（typecheck + build）
       └── CD  deploy.yml（push main 触发）
            ├─ 构建 Docker 镜像（tag = commit sha）
            ├─ 推送 GHCR（ghcr.io/stationpc-technology/stationospro-docs）
            └─ GitHub OIDC → 阿里云 STS 临时凭证 → 云助手 RunCommand
                                                     ↓
阿里云 ECS（海外机房，已有 Docker；无需公网 SSH）
  ├─ 云助手 Agent（出站连接，执行 scripts/deploy-remote.sh）
  ├─ app 容器：Next.js standalone，监听 127.0.0.1:3000
  └─ 宿主机 nginx：反代 3000 + HTTPS（Let's Encrypt 自动续期）
```

- **部署形态必须是 Node.js 服务端**：站点依赖 `/api/search`、动态 OG 图、`llms.txt`、语言中间件（`proxy.ts`），不能纯静态托管。
- **海外机房 + 海外用户为主**，直连即可，无需 CDN。
- **部署链路不需要服务器开放入站 22**：GitHub Actions 用 OIDC 换取阿里云 STS 临时凭证，通过云助手 `RunCommand` 在 ECS 上执行部署脚本。

## 日常发布流程

| 变更 | 操作 | 效果 |
|---|---|---|
| 中文内容 | 编辑 `content/docs/zh/**` | — |
| 7 种译文 | 编辑 zh 后执行 `/translate-docs`（LLM 翻译流程，见 `docs/writing-workflow.md`）→ 中文与译文一起 push `main` | 自动构建发布 |
| 应急重新部署 | Actions → Deploy → Run workflow | 手动触发 |

## 前置条件

- 服务器：阿里云 ECS，海外机房，已安装 Docker。
- 云助手 Agent 在线（公共镜像默认安装），且 `SupportSessionManager = true`（会话管理兜底）。
- 阿里云 RAM 已创建 OIDC 身份提供商与部署角色。
- 域名 `help.stationpc.com` 的 DNS 已可管理。

## 一次性配置

### 1. DNS

在阿里云/腾讯云为 `help.stationpc.com` 添加 **A 记录**，指向服务器公网 IP。

### 2. 服务器准备（首次）

```bash
# 安装 nginx 与 certbot（Docker 已有则跳过安装步骤）
sudo apt update && sudo apt install -y nginx certbot

# 证书签发 webroot
sudo mkdir -p /var/www/certbot

# 安装 nginx 站点配置（配置文件见 nginx-host.example.conf）
sudo install -Dm644 docs/deployment/nginx-help-legacy-redirects.conf /etc/nginx/snippets/nginx-help-legacy-redirects.conf
sudo cp docs/deployment/nginx-host.example.conf /etc/nginx/sites-available/help.stationpc.com
sudo ln -sf /etc/nginx/sites-available/help.stationpc.com /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

### 3. 签发并续期证书

```bash
# 首次签发（需 DNS 已生效、80 端口公网可达）
sudo certbot certonly --webroot -w /var/www/certbot -d help.stationpc.com

# 验证自动续期已就绪
sudo systemctl list-timers | grep certbot
```

### 4. 阿里云云助手 + OIDC + RAM

> 以下 `<account-id>`、`<region-id>`、`<instance-id>` 需要替换为实际值。
> 账号 ID 可在阿里云控制台右上角或 `aliyun sts GetCallerIdentity` 获取；地域 ID 形如 `cn-hongkong`；实例 ID 形如 `i-xxxxxxxx`。

#### 4.1 预检云助手

```bash
aliyun ecs DescribeCloudAssistantStatus \
  --RegionId "<region-id>" \
  --InstanceId.1 "<instance-id>"
```

确认目标实例的 `CloudAssistantStatus` 为 `true`。启用问答前检查 `CloudAssistantVersion` 至少为 `2.x.3.398`，使用官方 Agent，并确认 root 可运行 `aliyun-service data-encryption --help`。服务器还需 Bash、flock、awk、GNU coreutils、Docker 和 curl，允许出站访问 GHCR、云助手与 api.deepseek.com 的 HTTPS 服务。如果 Agent 不在线，先在 ECS 控制台检查云助手，或在实例内确认 `systemctl status aliyun`（不同镜像服务名可能略有差异）。

#### 4.2 创建 OIDC 身份提供商

RAM 访问控制 → 集成管理 → OIDC 身份提供商 → 创建：

| 配置项 | 值 |
|---|---|
| 提供商名称 | `github-actions` |
| 提供商 URL / Issuer | `https://token.actions.githubusercontent.com` |
| Client ID / Audience | `sts.aliyuncs.com` |
| 描述 | GitHub Actions OIDC for stationpc-help deploy |

控制台通常可以自动拉取指纹；如需手动确认：

```bash
openssl s_client -connect token.actions.githubusercontent.com:443 \
  -servername token.actions.githubusercontent.com </dev/null 2>/dev/null \
  | openssl x509 -fingerprint -sha1 -noout
```

记录 Provider ARN：

```text
acs:ram::<account-id>:oidc-provider/github-actions
```

#### 4.3 创建 RAM 角色与信任策略

RAM 访问控制 → 角色 → 创建角色 → 信任主体类型选“OIDC 身份提供商”，选择上一步的 `github-actions`。

- 角色名称：`github-actions-deploy`
- 最大会话时间：`3600` 秒（与 workflow 的 `role-session-expiration` 一致）

**升级前先保护环境，再切换信任策略。** 在 GitHub 创建 `production` 并仅允许受保护的 `main` 分支部署，禁止同名标签。关联环境后，[GitHub OIDC 的默认主题](https://docs.github.com/en/actions/reference/security/oidc)从分支后缀 `:ref:refs/heads/main` 改为 `:environment:production`。原 RAM 信任策略需要由管理员更新，否则 STS 会拒绝新任务。环境主题本身不含分支，须同时落实第 5 节的环境保护。切换后移除旧分支主题授权，不接受任意环境。

信任策略：

```json
{
  "Version": "1",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "sts:AssumeRole",
      "Principal": {
        "Federated": [
          "acs:ram::<account-id>:oidc-provider/github-actions"
        ]
      },
      "Condition": {
        "StringEquals": {
          "oidc:iss": "https://token.actions.githubusercontent.com",
          "oidc:aud": "sts.aliyuncs.com",
          "oidc:sub": "repo:StationPC-Technology@340541337/stationpc-help@1330885082:environment:production"
        }
      }
    }
  ]
}
```

注意：

- 仓库规范全名是 `StationPC-Technology/stationpc-help`（组织 ID `340541337`；仓库 ID `1330885082`）。
- 该仓库创建于 2026-08-11，GitHub 使用含 owner ID / repo ID 的 immutable subject，因此 `sub` 必须写成上面的形式。
- **名称段可变、ID 段不可变**：immutable subject 只是把 owner/repo 的**当前名字**和永久 ID 拼在一起，仓库一改名或转移，`sub` 的名称段就跟着变。2026-12-10 仓库由 `stationospro-docs` 改名为 `stationpc-help`，部署因此失败过一次（workflow 与 RAM 角色其余配置都没动）。
- 想避免改名再次打断部署，可固定 ID 段、名称段用通配符，环境仍精确匹配：

  ```json
  "Condition": {
    "StringEquals": {
      "oidc:iss": "https://token.actions.githubusercontent.com",
      "oidc:aud": "sts.aliyuncs.com"
    },
    "StringLike": {
      "oidc:sub": "repo:*@340541337/*@1330885082:environment:production"
    }
  }
  ```

  这里的 `*` 只覆盖名字，owner ID `340541337`、仓库 ID `1330885082` 和环境 `production` 仍写死；不要放宽成 `repo:*`。
- 想确认当前实际 `sub`：`GET https://api.github.com/repos/<owner>/<repo>/actions/oidc/customization/sub` 返回的 `sub_claim_prefix`（如 `repo:StationPC-Technology@340541337/stationpc-help@1330885082`）加上 `:environment:production` 就是完整值。如配置了自定义模板，按实际模板匹配，禁止在日志中打印令牌。
- 仓库改名后必须同步更新信任策略，否则 STS 以 `AuthenticationFail.NoPermission`（`ImplicitDeny`）拒绝 AssumeRole。

记录 Role ARN：

```text
acs:ram::<account-id>:role/github-actions-deploy
```

#### 4.4 授予最小权限

创建自定义权限策略 `EcsCloudAssistantDeploy`：

```json
{
  "Version": "1",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "ecs:RunCommand",
        "ecs:DescribeInvocationResults",
        "ecs:DescribeCloudAssistantStatus"
      ],
      "Resource": [
        "acs:ecs:*:*:instance/*",
        "acs:ecs:*:*:command/*"
      ]
    }
  ]
}
```

把该策略附加到 `github-actions-deploy` 角色。

注意：云助手 API 的资源级授权按阿里云文档使用 `instance/*`。不要写成具体实例 `acs:ecs:*:*:instance/<instance-id>`，实测会在 `DescribeCloudAssistantStatus` 返回 `Forbidden.RAM`。该角色仍受 OIDC 信任策略限制（仅授权 production 环境，另由 GitHub 限制 main 分支），并且所有调用都可在 ActionTrail 中审计；如需进一步收紧，可后续改用资源组或标签条件，而不是收敛到单个实例 ARN。

如果附加策略后仍返回 `Forbidden.RAM`，依次检查：策略是否真的授予给了该角色、`ALIYUN_REGION` 是否为实例所在地域、`ECS_INSTANCE_ID` 是否与实例一致。

### 5. 配置 GitHub 环境与 Variables

1. 仓库管理员在 **Settings → Rules** 保护 `main`，要求评审并限制直接推送。重点审查部署工作流、脚本、Dockerfile 和第三方 Action。工作流仅允许受保护的 main 进入生产，候选镜像模式不会申请生产环境。
2. 在 **Settings → Environments → production** 的 Deployment branches and tags 中选 Selected branches and tags，仅添加分支 `main`，不授权标签。按仓库计划开启必要审核、禁止自行审批和绕过。只给发布管理员配置环境和运行生产任务的权限。核对第 4.3 节 OIDC 信任策略。
3. 在该环境的 **Environment secrets** 新建 `DEEPSEEK_API_KEY`，粘贴仅用于生产的单行值。**Environment variables** 可选填 `DEEPSEEK_MODEL`，留空使用 `deepseek-flash`。在批准后，只有部署作业最后一步显式接收问答密钥。构建、候选镜像、质量检查和前端均无需该值。
4. [环境级 Secret](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments#environment-secrets)将访问范围限于引用该环境并通过保护规则的作业。仓库级同名 Secret 可被仓库内其他合资格工作流引用，缺少环境级审批隔离，仅适合所有相关工作流均可信且管理员接受更大授权面的仓库。本方案使用环境级，移除仓库和组织层同名回退，尤其不要把密钥写入 Variables 或手动运行参数。

#### 公共配置与云资源标识

仓库 **Settings → Secrets and variables → Actions → Variables**：

| 名称 | 值 |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://help.stationpc.com` |
| `NEXT_PUBLIC_POSTHOG_KEY` | PostHog 项目 key（可选） |
| `NEXT_PUBLIC_POSTHOG_HOST` | PostHog host（可选） |
| `ALIYUN_OIDC_PROVIDER_ARN` | `acs:ram::<account-id>:oidc-provider/github-actions` |
| `ALIYUN_ROLE_ARN` | `acs:ram::<account-id>:role/github-actions-deploy` |
| `ALIYUN_REGION` | ECS 所在地域 ID，如 `cn-hongkong` |
| `ECS_INSTANCE_ID` | 目标 ECS 实例 ID |

> `NEXT_PUBLIC_*` 是**构建时内联**变量，改值后需触发一次部署才生效。

### 6. 服务器运行时环境变量

#### Ask AI（可选）

服务端直接调用 [DeepSeek Chat Completions](https://api-docs.deepseek.com/api/create-chat-completion/)，默认模型为 `deepseek-flash`，关闭思考模式并流式返回。设置 `DEEPSEEK_API_KEY` 后启用，可用 `DEEPSEEK_MODEL` 覆盖模型名。密钥留空时面板提示尚未配置，搜索和文档浏览照常工作。

- 本地开发将这两个变量写入忽略的 `.env.local`，再启动 `npm run dev`。本地生产预览只在启动 Node 服务时注入变量。
- 内网 GitLab 使用独立的 [preview 环境变量](local-gitlab-preview.md)。不要与生产共用密钥。
- 生产由 `scripts/deploy/cloud-assistant.mjs` 按[阿里云云助手命令内容加密](https://help.aliyun.com/zh/ecs/user-guide/cloud-assistant-command-content-encryption)执行。首次调用 `RunCommand` 在目标实例 Agent 内生成临时 RSA 密钥对，指定 300 秒有效期。Runner 校验实例、ID、公钥和时间戳，剩余不足约 45 秒时中止。Node 内置 crypto 使用 RSA-OAEP、SHA-256 和 MGF1-SHA-256 加密，只有密文、临时 ID、公开模型名和镜像摘要进入第二条命令。Base64 仅用于 API 编码。
- `scripts/deploy-remote.sh` 在拉镜像前解密，通过管道写入同目录的 600 临时文件，立即要求 Agent 清除密钥对。过期、无效、解密或清理失败均停止，绝不退回明文。未送达的命令依赖 Agent 到期销毁。管理员应检查 Agent 来源并限制实例登录权限和可运行命令的 RAM 身份。掌握宿主机 root、Docker 或 Runner 管理权限的人仍可读取运行时密钥。
- 生产使用独立的 `/etc/stationnas-docs-ai.env`，文件由 root 持有，权限 600。新值仅在候选容器与实际端口均通过检查后原子替换。基础配置 `/etc/stationnas-docs.env` 不由脚本改写。原先手工放在基础文件中的 AI 值仍可兼容，后加载的独立文件优先，首次迁移成功后用安全编辑器仅移除旧 AI 两行，保留反馈等其他值。
- **未设密钥**时跳过加密流程并沿用已有服务器配置，模型变量也不会单独覆盖旧配置。首次未配置时问答不可用，文档、反馈和搜索照常工作。若要主动停用，先在服务商撤销旧密钥，删除 GitHub 同名 Secret 和任何回退，确认无部署运行后在主机删除独立文件及基础文件中的旧 AI 两行，再执行一次无密钥部署。不要把密钥写入 CLI 参数、日志、镜像或制品，不要打开调试跟踪。
- **轮换**时先创建新密钥并更新 production Secret，再从受保护 main 启动一次新的 Deploy，关闭 build_only。健康检查仅用 HEAD 验证注入，不能判断余额和有效性。用公开问题核对流式回答和站内引用后再撤销旧密钥。若认证或余额异常，重新设置仍有效的密钥再发布。服务端兼容 8 至 190 字节的单行密钥，字符限 ASCII 字母、数字及 `._=-`，模型名限 64 个字符，以字母或数字开头，其余允许字母数字及 `._-`。

提问时会发送当前问题、最多三个已回答的历史问题、本站公开文档片段和页面标识。请勿提交个人数据或凭据。对话保存在当前浏览器页面内存中，切换产品或语言时清空。来源由站内检索结果生成，重要操作请核对原文。

反向代理应保留原始 Host（非默认端口需保留端口），覆盖客户端传来的 `X-Real-IP`，允许 `X-Accel-Buffering: no`，读取超时应大于 45 秒。每个进程每分钟最多 60 次请求，同一来源最多 10 次，同时最多 8 个请求。无可信代理的直连预览会共享默认计数，不能依靠客户端提供的 IP 作身份验证。多副本部署需在入口统一限流并设置费用告警。

#### 反馈服务

`FEEDBACK_API_URL`、`FEEDBACK_API_TOKEN` 不再放在 GitHub Secrets，也不放进云助手命令内容。它们在服务器上以 root 600 的 env 文件保存：

```bash
# 首次在受控的 ECS 会话中准备。已有文件时保留其他配置，禁止直接覆盖。
sudo sh -c 'test -e /etc/stationnas-docs.env || install -m 600 /dev/null /etc/stationnas-docs.env'
sudoedit /etc/stationnas-docs.env

sudo chown root:root /etc/stationnas-docs.env
sudo chmod 600 /etc/stationnas-docs.env

# 只检查键数量，不要打印值；应为 2
sudo grep -c '^FEEDBACK_API_' /etc/stationnas-docs.env
```

格式要求：

- 每行 `KEY=VALUE`，等号两边不要加空格。
- 不要给值加引号（`docker run --env-file` 不会去掉引号）。
- 使用 LF 行尾；从 Windows 复制过可执行 `sudo dos2unix /etc/stationnas-docs.env`。
- 文件权限必须是 `600 root:root`。

如果旧容器里没有这两个变量（例如容器启动早于密钥配置），注意 GitHub Secrets 创建后无法回显，不能作为取值来源。请向反馈服务提供方重新获取，或在服务端轮换出新的 URL/TOKEN，再用编辑器写入 `/etc/stationnas-docs.env`；不要用 `echo` 把值留在 shell history。

#### 帮助中心反馈接口契约

`/api/feedback` 只做转发，真正落库的是 `stationpc_admin_pro`：

- 地址：`https://api.spcnasos.com/open-api/v1/feedback/help-center`（`server/router/device/public_feedback.go`，`help-center` 子路由挂在 `/open-api/v1/feedback` 下）。
- 请求体：`{path, locale, title, vote, comment?}`，`vote` 取 `helpful` / `not_helpful`。
- 鉴权：`Authorization: Bearer <token>`，后端比对 `open-api.feedback-token`；该值为空时后端 fail-closed，对所有请求返回 `{"code":7,"msg":"反馈服务未启用"}`。
- 后端业务失败也返回 HTTP 200（`response.Result` 统一 `c.JSON(http.StatusOK, …)`），所以 `/api/feedback` 必须再看 body 里的 `code`，非 0 记为失败，否则用户会看到"提交成功"而没有入库。
- `docker run --env-file` 本身不校验值；空值由后端 fail-closed 和 `scripts/deploy-remote.sh` 的检查兜底（键或值缺失都直接拒绝部署）。

两端共用同一枚 token：

```bash
TOKEN="$(openssl rand -hex 32)"

# 后端：/var/www/docker/station_admin/config/config.prod.yaml
#   open-api:
#     feedback-token: "<TOKEN>"
#     feedback-limit: 30
sudo vi /var/www/docker/station_admin/config/config.prod.yaml

# 帮助中心
sudo vi /etc/stationnas-docs.env
#   FEEDBACK_API_URL=https://api.spcnasos.com/open-api/v1/feedback/help-center
#   FEEDBACK_API_TOKEN=<TOKEN>
```

后端 Viper 开启了 `WatchConfig`，一般会热加载新值；若仍返回"无权访问"，`docker restart station-admin-prod-us-server` 后再试。`--env-file` 的变量在容器创建时固化，改完 env 文件必须重建 `stationnas-docs` 容器（重跑一次部署，或按上一节手动 `docker run`）。

### 7. GHCR 镜像访问

服务器执行 `docker pull ghcr.io/...` 需要认证，二选一：

- **方式 A（推荐）**：GitHub 包页面将 `stationnas-docs` 包设为 **public**（内容本就公开，服务器拉取无需认证）。
- **方式 B**：服务器登录一次：
  ```bash
  echo "$PAT" | docker login ghcr.io -u <github用户名> --password-stdin
  ```
  PAT 需 `read:packages` 权限。

### 8. 网络安全组与会话管理

1. 查当前管理出口 IP：`curl -s https://api.ipify.org`（或团队固定出口 IP/CIDR）。
2. 安全组入方向：
   - 保留 `22/TCP`，授权对象改为 `<管理IP>/32`（如有 IPv6 再加一条）。
   - **删除** `0.0.0.0/0` 和 `::/0` 的 22 规则。
   - 保留 `80/443` 对公网开放（nginx + Let's Encrypt）。
   - 出方向放行 443（云助手、GHCR 拉取）。
3. 会话管理兜底：ECS 控制台 → 实例 → 远程连接 → 会话管理。它走云助手 Agent 的出站通道，不需要入站 22。
4. 如果使用 RAM 子账号做日常运维，给该子账号最小会话管理权限（`ecs:StartSession`、`ecs:DescribeInstances`、`ecs:DescribeCloudAssistantStatus`）。
5. 最后兜底：ECS 控制台的 VNC 远程连接不依赖任何网络端口。

## 发布前离线验证

在安装项目依赖后运行 `node --test scripts/deploy.test.mjs`。测试使用临时目录、虚构凭据和模拟的云助手、Docker 与 Compose，不读取工作站的真实密钥，也不请求云端。可另用 `actionlint`、`shellcheck scripts/deploy-remote.sh scripts/deploy/preview-compose.sh` 检查脚本与工作流，用 `docker compose -f compose.preview.yaml config --quiet` 检查预览配置，需预先设置非敏感的 PREVIEW_IP。不要使用会输出解析后变量的完整 config。

## 触发部署

- **自动**：推送 `main`（含翻译 PR 合并）即自动部署。
- **手动**：仓库 Actions 页 → **Deploy** → **Run workflow**（请从 `main` 运行；环境保护与工作流均要求受保护的 main）。

`production` 作业通过 OIDC 获取短期凭证，依次检查 Agent、按需交换临时公钥并下发加密部署命令。实例用 flock 串行化更新，按摘要拉镜像，先启动不对外发布端口的候选容器，检查中文文档及新密钥注入状态。随后短暂切换 127.0.0.1:3000 的容器并检查文档，成功后提交新配置。失败时保留原文件，使用原容器恢复镜像和完整运行参数。单机换端口期间会有短暂中断，预检失败不会停止旧容器。

## 部署后验证

Actions 最后一步应显示 `Production health check passed.`。只看阶段、状态码和结果，禁止把云助手原始返回、容器环境、调试日志或未过滤的 inspect 输出复制到 CI。

```bash
# 容器状态与标签
docker ps
docker inspect stationnas-docs --format '{{index .Config.Labels "deploy.sha"}}'

# 204 表示已注入，503 表示未配置。此检查不发起模型调用。
curl -sS -I -o /dev/null -w '%{http_code}\n' https://help.stationpc.com/api/chat

# 站点
curl -I https://help.stationpc.com/            # 200
curl -I https://help.stationpc.com/zh     # 200（中文）
curl -s https://help.stationpc.com/api/search   # 返回 JSON，搜索可用
curl -I https://help.stationpc.com/llms.txt    # 200
```

- 浏览器提交一次文档反馈，确认 `FEEDBACK_API_*` 生效。
- 使用公开文档验证搜索；确认有调用预算后再测试一次问答，检查回答和可点击引用。
- 从管理 IP 之外执行 `nc -vz -w 5 help.stationpc.com 22` 应超时/拒绝；管理 IP 仍可 SSH。
- ECS 控制台“会话管理”可登录，`SupportSessionManager=true`。
- ActionTrail 能看到 `AssumeRoleWithOIDC` 和 `RunCommand` 事件。

## 回滚

镜像 tag 即 commit sha，回滚 = 部署旧 sha。服务器本地只保留最近 5 个镜像（部署时自动清理），**更旧的镜像已从本地删除**，但 GHCR 上仍完整保留，可直接重新拉取。

### 应用版本回滚

单纯重启 `docker restart stationnas-docs` 会沿用容器原有配置。更新配置必须重建。在可信管理会话中使用已评审的当前脚本和旧镜像摘要回滚，沿用现有有效的配置。请先从 GHCR 核实摘要，确认没有部署正在运行。

```bash
sudo env IMAGE='ghcr.io/stationpc-technology/stationospro-docs@sha256:<旧镜像摘要>' bash scripts/deploy-remote.sh
```

若 CI 超时或失联，先在云助手确认命令是否已完成，禁止盲目重放密文。强制中止、实例断电等可能绕过退出清理。核对容器名、运行状态和部署标签；若旧容器仍为 `stationnas-docs-rollback` 且新容器不健康，在停止新容器并腾出原名称后将旧容器改回 `stationnas-docs` 并启动。验证 HTTP 后再清理确认废弃的候选容器和 600 临时文件。若没有旧容器，用上面的已知良好摘要重新部署。

### 部署链路回滚

保留环境保护和加密链路；优先回滚镜像。不要重放已过期的临时密钥，也不要把密钥放进云助手命令。需要人工登录时使用以下方式。

- 优先 ECS 控制台“会话管理”（无需 22）。
- 其次 ECS 控制台 VNC 远程连接（无需任何入站端口）。
- 最后临时把管理 IP 加入安全组 22（仅 `/32`），处理完立即收回。

## 常见问题

- **OIDC AssumeRole 失败**：先核对 `iss`、`aud`、`sub` 三处。`aud` 必须在 action、OIDC 提供商 Client ID、信任策略中一致；`sub` 使用 immutable 格式。检查 production 环境保护及第 4.3 节的环境主题。
- **仓库改名/转移后 AssumeRole 报 `AuthenticationFail.NoPermission`（`ImplicitDeny`）**：OIDC `sub` 的名称段随仓库当前名字变化，信任策略里写死的旧名不再匹配；`AccessDeniedDetail` 会显示 `PolicyType: AssumeRolePolicy`、`AuthPrincipalDisplayName: oidc-provider/github-actions`。用 `GET /repos/<owner>/<repo>/actions/oidc/customization/sub` 取当前 `sub_claim_prefix`，按第 4.3 节改成新名字或改用 ID 锚定的 `StringLike` 形式，然后重跑失败的 Deploy job（镜像已构建成功，不必重新构建）。
- **云助手 Agent 离线**：控制台检查云助手状态；会话管理/VNC 可兜底。Agent 恢复在线后再部署。
- **命令内容超过 24KB**：`RunCommand` 的 Base64 命令内容上限为 24KB。Runner 会在发送前检查编码后长度，脚本显著变大时需拆分或改用 `InvokeCommand` 引用。
- **env 文件不生效**：确认 `/etc/stationnas-docs.env` 为 `600 root:root`、LF 行尾、值没有多余引号；仅检查指定键是否存在，禁止输出环境。
- **GHCR 拉取失败**：确认包为 public，或服务器已用只读 PAT 登录 GHCR。
- **端口冲突**：容器只绑 `127.0.0.1:3000`，如需改端口需同步 nginx 配置。
- **NEXT_PUBLIC_SITE_URL 不生效**：它是构建时内联的，改 GitHub 变量后需触发一次部署。
- **证书续期失败**：确认 80 端口 `/.well-known/acme-challenge/` 可达、certbot 的 systemd timer 已启用。
- **部署后页面异常**：先检查 HTTP 状态码、容器状态和部署标签。脚本健康检查失败时会尝试恢复旧容器。

## 备选方案：容器内 nginx 一体化

不想维护宿主机 nginx 时，可将反代一并放入 Docker（配置见 `docker-compose.nginx.yml.example` + `nginx-container.conf`）：

```bash
cp docs/deployment/docker-compose.nginx.yml.example docker-compose.yml
cp docs/deployment/nginx-container.conf nginx.conf
docker compose up -d
```

证书仍由宿主机 certbot 签发，挂载 `/etc/letsencrypt` 给 nginx 容器只读。应用镜像与构建流程完全不变，两方案可随时切换。
