# help.stationpc.com 域名切换手册

[执行计划](./domain-cutover-plan.md) 约定了验收和回滚条件。便携式文档使用 `/portable`。旧链接验收范围为 `help.stationpc.com` 的首页和无语言前缀的 `/pocketcloud/…`。带语言前缀的 VuePress 地址、旧图片直链和锚点定位见执行计划的范围说明。

## A · 保存基线和发布产物

- [ ] 从当前生产部署取出镜像 digest 和 `.next/prerender-manifest.json`，将清单存为 `reports/url-verify/production-prerender.json`。备份原 DNS 记录、Nginx 配置和证书续期配置。记录新旧源站地址和当前旧站发布版本。
- [ ] 从已部署旧站源码重新生成映射。把包装二维码和访问日志里发现的旧页面地址逐行保存到 `reports/url-verify/known-old-urls.txt`。日志摘录只留公开路径。

```bash
export LEGACY_DOCS_ROOT=/path/to/stationpc_nas_help
npm run legacy:map
npm run check:urls:snapshot -- --extra reports/url-verify/known-old-urls.txt
npm run check:urls:record -- --target https://docs.stationpc.com \
  --manifest reports/url-verify/production-prerender.json \
  --out reports/url-verify/production.json
npm run check:content
npm run types:check
npm run build
```

- [ ] 核对快照里发现的真实页面均有映射。复核退役页原因、新文档落点和 [预期差异清单](../reports/help-cutover-expected.json)。补迁内容变化时，按实际差异更新清单中的新增页面和内容端点。
- [ ] 在 GitHub Deploy 工作流手动选择候选分支，勾选 `build_only`，将 `site_url` 设为 `https://help.stationpc.com`。记录构建摘要里的 `ghcr.io/…@sha256:…` 镜像引用。

## B · 新服务器预演

- [ ] 使用获准的 ECS 运维入口，将候选镜像单独启动在 `127.0.0.1:3001`。生产容器继续占用 `3000`。

```bash
IMAGE='<候选镜像 digest 引用>' CONTAINER=stationnas-docs-candidate HOST_PORT=3001 \
  sh scripts/deploy-remote.sh
```

- [ ] 用 `nginx -T` 核对 `help.stationpc.com` 已有的虚拟主机。用 [HTTPS 配置示例](./deployment/nginx-host.example.conf) 和生成的 [精确匹配配置](./deployment/nginx-help-legacy-redirects.conf) 准备新站配置，HTTPS 证书路径采用实际验证过的证书。将 `help` 的 upstream 指向 `3001`，在同一次配置发布中替换该主机名原有的入口。执行 `nginx -t`、reload。保留可立即恢复的原配置。
- [ ] 使用新 ECS 地址和真实主机名跑全量验收。若验收机配置了代理，手工测试使用 `curl --noproxy '*'` 和 `--resolve`。

```bash
npm run check:urls:verify -- --target https://help.stationpc.com \
  --resolve '<新 ECS IP>' --baseline reports/url-verify/production.json \
  --allow reports/help-cutover-expected.json --out reports/url-verify/rehearsal.json
```

- [ ] 核对 HTTPS、站点元数据、页面、搜索、Markdown、OG 和已配置测试后端的反馈提交。在浏览器验证中文和英文入口、移动端和旧二维码首跳。

## C · 公网切换与观察

- [ ] 将 `help.stationpc.com` DNS 指向新 ECS。从大陆和海外使用公网 DNS 验证解析、证书、代表性页面和搜索。用上一步的验收命令去掉 `--resolve`，将结果保存为 `public.json`。
- [ ] 监看 TLS 失败、`5xx`、旧链接 `404`，对照发布清单复核 `410`。观察至少一周，结合访问量决定是否在第二周后转为永久跳转。通过后运行 `npm run legacy:map -- --status 308`，更新同一份 Nginx include，重新验证配置并复跑公网全量。

## D · 接管和下线

- [ ] 更新可维护的 `docs.stationpc.com` 对外链接。确认 `help` 可独立服务后，移除 `docs` 的公网 DNS 记录和专属虚拟主机，检查通配 DNS 和默认虚拟主机的落点。
- [ ] 设定 GitHub 的 `NEXT_PUBLIC_SITE_URL` 为 `https://help.stationpc.com`。候选端口继续承接请求，将已验收的同一镜像 digest 装到常规生产端口。通过校验后切回 Nginx upstream，复跑验收，再恢复自动部署和释放候选容器。

## 回滚

有可用的上一版 `help` 时，优先恢复已验收的镜像 digest、Nginx 配置和跳转规则。首次切换需要恢复旧站时，在新 ECS 上恢复保存的 `help` 虚拟主机配置并恢复原 DNS 记录。用 `nginx -t` 检查同一监听上只有一个 `help` 站点声明，reload 后分别验证新旧 IP 和公网解析。VuePress 回滚可恢复旧 URL。新站的 `/portable` 和 `/desktop` 链接需要恢复 Next.js 版本才能服务。
