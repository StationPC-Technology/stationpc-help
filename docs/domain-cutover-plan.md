# 将帮助中心切换到 help.stationpc.com

> 状态 · 2026-12-03 修订。域名、旧链接范围、跳转方式和退役页的处理方式已确认。本文用于后续实施和编写 [切换手册](./cutover-checklist.md)。

## 目标和范围

- `help.stationpc.com` 直接提供新的 Next.js 帮助中心。便携式文档继续使用 `/portable`。`help.stationpc.cn` 继续由旧站提供服务。
- 兼容范围是 `help.stationpc.com` 的旧首页和已登记的无语言前缀 `/pocketcloud/…` 页面。包装二维码、搜索结果、站外帖子里的已知链接都纳入清单。带旧语言前缀的页面、旧图片直链、旧页面锚点定位和 `/v2/` 属于范围外。
- 已迁移页面由 `help.stationpc.com` 的 Nginx 精确匹配，一次跳到同域的对应文档。经逐条确认已退役且确无替代内容的页面返回 `410`，发布记录保留退役原因。
- `docs.stationpc.com` 在切换期间继续承载原生产服务。新域名公网验收和观察期通过后，更新可维护的链接，再移除 `docs` 的公开 DNS 和站点配置。仍指向 `docs` 的外部链接届时会失效。

## 已查到的迁移风险

| 旧站或新站行为 | 对切换的影响 |
| --- | --- |
| 旧站同时发布目录页和扁平 `.html` 文件。例如 `faq/support-max-sd/` 和 `video_tutorial/installation/pocketcloud.html`。找不到页面时也可能返回首页 HTML 和 `200` | 结合发布文件和响应内容辨认真正的页面，分别处理 `/`、`/index.html` 与首页回退 |
| 新站现有通配规则会把示例旧链接跳到带 `.html` 的新路径，最终返回 `404` | 线上规则应直接跳到无后缀目标 |
| 现有 [映射表](../reports/url-map-full.csv) 有 122 条无语言前缀记录。旧 Nginx 产物指向 `docs.stationpc.com`，并缺少 `.html` 变体 | 以 CSV 为盘点起点，重新生成 `help` 专用配置，逐条复核特殊落点 |
| 旧站已发布 `/pocketcloud/changelog/2026-11-27`，新站存在内容缺口 | 先补迁，再验收跳转。最新旧站发布版本以切换前的核查结果为准 |
| 草案 12 月 2 日记录显示，新 ECS 接收 `help.stationpc.com` 请求时已能返回旧站内容 | 用 `nginx -T` 确认实际监听和虚拟主机归属，并在同一次配置发布中完成替换 |

## 实施内容

### 1. 补齐内容和旧 URL 清单

1. 确认生产旧站的发布产物或对应提交。使用迁移工作区 `../stationpc_help_new/stationpc_nas_help` 核对自基线 `672ff1e` 以来的改动。12 月 2 日记录的远端提交为 `fd6bf70`，以实际发布结果校验。切换前再盘点一次旧站新发布的内容。
2. 补迁已知的 11 月 27 日更新日志及其他已发布增量。先更新中文源和相邻导航，再用 `translate-docs` 同步七种译文和 `sourceHash`，运行仓库内容检查。
3. 用已部署的 VuePress 文件、旧站 HTML 和路由资源发现链接。加入近期访问日志中有实际流量的页面路径，以及能取得的包装二维码样本。日志入库前只保留路径和验收所需字段。快照记录原始 URL、旧站响应分类和页面标识。根路径单独验证，其他路径结合发布文件、页面标题和响应内容识别首页回退。
4. 逐条复核映射落点。旧 `contact/contact` 对应 `/portable/contact`，旧 `trouble_issue/connect_issue` 对应 `/portable/troubleshooting/connect-issue`，旧搜索入口对应 `/portable`，验收时同时验证搜索功能。分类目录有明确的新入口时使用该入口。缺少对应内容时，先判断补迁或显式退役，由负责人确认后记录最终处理结果。
5. 旧站用户协议、隐私政策是 `public/policies/` 下的 12 个静态页（`/policies/{agreement|privacy}_{语言}.html`，六种语言），不在 VuePress 路由里。2026-12-07 已原样迁到 `portable/policies`（不进侧栏），12 个旧地址按文件名里的语言落到对应译文；`zh`、`zh-Hant`、`en`、`ja`、`ko`、`de` 沿用旧站已发布的文本，`fr`、`es` 由中文新译。

### 2. 生成 Nginx 精确匹配

- 在 [现有生成器](../scripts/portable/nginx-map.mjs) 增加 `help` 产物。通过 `LEGACY_DOCS_ROOT` 指定旧站输入，保留现有 CSV 格式供迁移脚本使用。新产物为 `docs/deployment/nginx-help-legacy-redirects.conf`，配套发布清单逐个记录精确源路径、目标或 `410`、原因及发现来源。
- 静态页（清单里 `kind` 为 `static`）只登记实际存在的文件地址，不生成去后缀、加尾斜杠的别名——旧站对那些地址只回落首页。同一组映射在 `next.config.mjs` 的 `legacyPoliciesRedirects` 里也有一份，Nginx 规则未发布时由 Next 兜底；改映射时两处一起改。
- 先登记旧站实际发布和对外分享的路径，再为同一页面生成能确定归属的 `x`、`x/`、`x.html`、`x/index.html` 变体。若扁平页和目录页各有真实页面，保留各自的精确路径。两个来源对同一个精确路径给出不同结果时，生成器报错，由映射表显式消歧。所有跳转目标在英文内容路由中校验，退役规则须有已批准的理由。
- 将生成的配置加载到新服务器上 `help.stationpc.com` 的 HTTPS 虚拟主机。精确规则先匹配，普通请求反代 Next。由 Next 处理自身的尾斜杠、i18n、Markdown 和现有 `/docs` 历史路由。旧首页 `/` 直接显示新首页，`/index.html` 一跳到 `/`。
- 初次发布使用 `307`，保留查询串。观察 1–2 周并复验通过后，显式生成 `308` 版本，再执行 `nginx -t`、reload 和复测。退役页始终返回 `410`。

```nginx
location = /pocketcloud/video_tutorial/installation/pocketcloud.html {
    return 307 /portable/video_tutorial/installation/pocketcloud$is_args$args;
}
```

### 3. 产出可验证、可回滚的镜像

- 为手动构建提供仅构建并推送候选镜像的入口，把部署留到验收阶段。候选构建传入 `NEXT_PUBLIC_SITE_URL=https://help.stationpc.com`，按镜像 digest 记录候选和生产版本。仓库变量在正式接管自动部署时一并改为 `help`。现有工作流用 Git SHA 标签，部署脚本按旧标签回滚，需在正式接管前改用不可变镜像引用。
- 并行运行候选容器，使用独立名称和本地端口，例如 `127.0.0.1:3001`。保留 `3000` 的生产容器，由新 `help` 虚拟主机接入候选做预演。切换窗口暂停会覆盖生产容器的自动发布。
- 用 `nginx -T` 核对现有 `help` 主机名、HTTP 和 HTTPS 监听、证书实际路径及续期责任。使用真实 SNI 验证证书覆盖 `help`、证书链有效。备份原 DNS RRset、当前镜像 digest 和整组虚拟主机配置。变更时一次替换 `help` 的站点归属，经过 `nginx -t` 后 reload。

## 全量验收

用 `check:urls:snapshot` 采集旧站清单，`check:urls:record` 保存指定环境的基线，`check:urls:verify` 对指定环境逐条回放并在出现回归时返回失败。这些命令随实施新增。报告包含源 URL、首跳状态和 `Location`、最终状态与页面标识、测试入口的实际解析地址、镜像 digest 和时间。保留汇总及审核过的预期差异。

| 项目 | 验收条件 |
| --- | --- |
| 旧站页面 | 对清单中的每个精确 URL 校验。可迁移页在 HTTPS 下一跳到同域的正确页面并返回 `200`。用含重复键、编码字符的查询串验证透传。根路径直接 `200`。已批准退役的地址直接 `410`。另用一个未知旧路径验证不会误落产品首页 |
| 新站文档 | 从候选和部署前生产版本的预渲染清单提取文档、各语言首页、Markdown 和 OG 路由，对默认语言应用公开路径规则。验证文档标题、尾斜杠和显式 `/en` 入口、`.md`、Markdown 直接路由及 `Accept: text/markdown`。旧版英文 Markdown 直链会返回 `307 → 404`，本次修复后应直接返回同一篇 `.md` 正文。校验文档的 canonical、hreflang 和 OG 完整 URL。预演及切换后使用 `help.stationpc.com` 作为预期域名 |
| 站点端点与界面 | 单独比对 `llms.txt` 和 `llms-full.txt` 的自身基线。`llms.txt` 来自导航树，本地现有构建的 1,272 个文档路由中有 1,128 个出现在索引里。验证每种语言的搜索已知查询、代表性图片和静态资源，并在已配置的测试反馈服务验证 POST。浏览器检查语言切换、移动端和新更新日志 |
| 历史路径 | 在 `help` 上回放生产基线中实际有效的 `/docs` 路径及已发现的 Markdown 入口。确认原有重定向和最终页面语义。带旧语言前缀的旧站地址可作诊断，验收门槛以已确认范围为准 |

提交前按顺序运行 `npm run check:content`、`npm run types:check` 和 `npm run build`。本地对照改动前构建，服务器预演对照**部署前生产基线**。内容差异按路径列明，例如补迁的页面、各语言更新日志索引和相关 Markdown、`llms-full.txt` 变动。候选与基线出现任何未解释的失败时暂停切换。

## 切换与回滚

| 阶段 | 操作和通过条件 |
| --- | --- |
| A · 生产基线 | 采集旧站链接快照和变更前 `docs` 的生产基线。冻结切流窗口内的旧站发布和会覆盖生产容器的自动部署。记录原 DNS RRset、证书归属、Nginx 配置及镜像 digest |
| B · 预演 | 让新 ECS 的 `help` 虚拟主机使用候选端口。通过显式指定解析的方式，以真实 `help` 主机名和证书跑全量验收。手工示例用 `curl --noproxy '*'` 配合 `--resolve`。通过后公布切换窗口 |
| C · 切 DNS | 修改 `help.stationpc.com` 的 DNS 指向新 ECS。预演和公网报告分开，公网检查撤掉本地解析覆盖。从大陆和海外网络分别核对 A/AAAA、TLS、代表性文档和搜索，再跑公网全量。旧源站在 DNS 缓存过渡期间继续服务 |
| D · 观察 | 监看 TLS 失败、`5xx` 和旧路径 `404`，复核退役页的 `410` 符合清单。已承诺的旧链接失败、错误内容、证书故障或搜索等关键功能持续异常时启动回滚。观察 1–2 周并通过后发布 `308`，公网复跑全量 |
| E · 接管和下线 | 用 `help` 更新可维护的对外链接，移除 `docs` 的公开 DNS 和专属虚拟主机，保留 `help` 使用的证书及续期配置。验证 `docs` 的公网访问不会再由通配 DNS 或默认虚拟主机提供站点。在并行候选仍服务期间，把同一已验收 digest 安装到常规生产端口。验证后切回常规端口，确认 `help` 全量通过，再恢复自动部署并释放临时容器 |

有可用的上一版 `help` 时，优先恢复该版已验收的镜像 digest、Nginx 配置和旧链接规则。首次切换若必须恢复 VuePress，同时替换新 ECS 上的 `help` 虚拟主机配置并恢复原 DNS RRset，验证两个源站均能提供旧站服务，避免等待所有递归解析器更新。VuePress 回滚可恢复旧地址。切换后已分享的 `/portable` 或 `/desktop` 地址依赖新站版本。DNS TTL 用于估时，实际恢复以两地公网验证为准。

实施后更新 [部署指南](./deployment/DEPLOYMENT.md)、[切换手册](./cutover-checklist.md) 和对外入口。生产操作由具备 DNS、ECS 和 GitHub 权限的维护者在验收后执行。
