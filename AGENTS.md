# StationOS Pro Help Center agent guide

This guide applies to the entire repository. The public help center at `https://help.stationpc.com` covers setup, daily use, troubleshooting, and updates for StationPC NAS devices and StationOS Pro. Use Simplified Chinese by default when communicating with maintainers.

## Git commits

Before creating any Git commit, **load and follow the repository’s [git-commit skill](.agents/skills/git-commit/SKILL.md)**. Claude Code uses the same skill via `.claude/skills/git-commit`. Repository rules take precedence, including the pre-commit checks in [Development and validation](#development-and-validation). This requirement does not grant permission to commit or push.

**Write the subject and body of every new Git commit in English, regardless of the language used in the conversation or the files being changed.** This includes merge, squash, and revert messages. Preserve published history. Never rewrite existing commits solely to change their language.

- Keep each commit focused on one topic. Use a short imperative subject. Common prefixes include `docs:`, `feat:`, `fix:`, and `refactor:`. A suitable subject for this guide is `docs: require English commit messages`.
- Preserve the user's existing changes. Stage only files that belong to the task.
- On a fresh clone, run `git config --local core.hooksPath .githooks` once. If the repository already uses other hooks, have the existing `commit-msg` hook call `node scripts/check-commit-message.mjs "$1"` and propagate any failure.
- CI checks new commits on pull requests and pushes to GitHub `main`. The checker permits only A–Z and a–z as letters, along with digits, punctuation, and symbols. It cannot distinguish English from other languages written with the same characters. Review the wording yourself.

## Stack and runtime

- Use Next.js 16 App Router, React 19, strict TypeScript, Fumadocs, and Tailwind CSS 4. See `package.json` and `package-lock.json` for exact versions.
- Use **Node.js 22 and npm** to match CI and Docker. Keep `package-lock.json` as the only package manager lockfile.
- Search, the feedback API, and language negotiation require a Node.js server. Keep `output: 'standalone'` in `next.config.mjs`. A static export would break these features.
- Never edit or commit generated files in `.next/` or `.source/`, or the generated `next-env.d.ts` and `*.tsbuildinfo` files.

## Repository map

| Path | Purpose |
| --- | --- |
| `content/docs/zh/` | Sole source for hand-authored MDX pages and navigation in `meta.json` |
| `content/docs/{zh-Hant,en,ja,ko,de,fr,es,it}/` | Eight translated trees generated from the Chinese source |
| `public/images/common/`, `public/images/<lang>/` | English reference images and localized images, including Chinese under `zh/` |
| `locales.json` | Single source of truth for the source, default, and supported locales |
| `src/lib/i18n.ts` | Fumadocs i18n configuration, display names, HTML language tags, and search tokenization |
| `source.config.ts` | MDX collections, frontmatter schema, processed Markdown, and last-modified plugin |
| `src/lib/source.ts` | Fumadocs loader, page lookup, Markdown text, and Open Graph image URL helpers |
| `src/lib/shared.ts`, `src/lib/layout.shared.tsx` | Site URL, GitHub settings, route constants, and shared layout options |
| `src/app/[lang]/` | Localized root layout, home page in `(home)/`, and document pages in `[...slug]/` |
| `src/proxy.ts` | Markdown request rewrites and language negotiation |
| `src/app/api/search/route.ts`, `src/lib/search-tokenizers.ts` | Multilingual search and CJK tokenization |
| `src/app/api/feedback/route.ts`, `src/lib/feedback.ts` | Feedback validation and forwarding to the external API |
| `src/app/llms.txt/`, `src/app/llms-full.txt/` | Site-wide text endpoints for LLMs |
| `src/app/[lang]/llms.mdx/`, `src/app/[lang]/og/` | Per-page Markdown and Open Graph image routes |
| `src/components/mdx.tsx` | Global MDX components and default ImageZoom rendering |
| `src/components/feedback/`, `src/components/feedback-adapter.tsx` | Feedback UI, data structures, and site integration |
| `src/components/analytics.tsx` | PostHog initialization, page views, and interaction events |
| `src/app/global.css` | Tailwind and Fumadocs theme imports and global styles |
| `scripts/` | Content checks, translation hashes, and commit message checks |
| `docs/` | Internal authoring, translation, and deployment guides excluded from public navigation |
| `.github/workflows/`, `Dockerfile` | CI checks, production image builds, and deployment |

## Documentation and translation

### Authoring

1. Edit user-facing documentation in `content/docs/zh/` first. Use the translation workflow for changes to other locales. Never correct translated copy independently.
2. Use lowercase kebab-case for ordinary pages, such as `quick-start/da400-install.mdx`. Keep the `changelog/YYYY.MM.DD.mdx` naming convention for release notes. Include `title` and `description` in frontmatter. Verify device behavior, UI paths, and supported models before documenting them.
3. When adding, deleting, renaming, or reordering pages, update the adjacent `meta.json` and affected internal links. Keep directories, filenames, and the order of every `pages` array identical across locales. Translate navigation titles and leave `pages` entries unchanged.
4. See `docs/fumadocs-components.md` for MDX examples. Check `src/components/mdx.tsx` for the actual global registrations. Import unregistered components after the frontmatter. Register widely shared components globally when appropriate.

### 教程截图与验收

所有教程都应让新手看图就能找到入口、跟着操作并确认结果。

1. **浏览器自动化**。推荐用 Ego Lite 的 `ego-browser` 技能自动化操作、切换语言、截图和预览验收。凡涉及浏览器操作，必须统一使用 Ego Lite，开始前先运行 `ego-browser skill` 并遵循当前版本指南。委派时也要向执行者传达这些要求。
2. **先展示入口，再展示结果**。在实机上截取完整系统桌面或完整应用视口，保留侧栏、导航路径、相关控件和操作结果。用清晰的红框标出关键点击位置，避开文字。弹窗和插件面板要连同背景一起截取，不可只截局部。
   - 按「系统设置 → AI 模型 → 模型管理 → API 访问」操作时，先在「模型管理」全景中框出「API 访问」，再截取保留设置页背景的弹窗。
   - 演示沉浸式翻译时，先在浏览器工具栏框出插件图标，再展示带原网页背景的插件面板，最后展示译文。
3. **逐组件切换语言**。按 `locales.json` 中的文档语言，分别切换系统、应用和插件的实际界面语言，确认生效后逐语言截图。某个组件不支持目标语言时，该组件优先用英文，其他组件仍用目标语言。禁止全站复用同一张中文图。
4. **按语言存图和引用**。英文基准图放在 `public/images/common/`，本地化图按相同相对路径放在 `public/images/<lang>/`。按项目 `translate-docs` 技能同步 MDX，图片始终引用页面自身的 `/images/<lang>/...`，缺图时由站点自动回退到英文基准图。
5. **脱敏与验收**。入库前遮盖密钥、账号、设备地址等敏感信息。逐语言在桌面和窄屏预览中核对图文、链接和图片加载情况，确认默认显示和点击放大后文字与红框都清晰可辨。完成后恢复临时更改的语言、缩放等设置。

### Translation workflow

Use the `translate-docs` skill whenever the user requests translation or synchronization, or when changes to the Chinese source cause translation or structure errors in `npm run check:content`. Whether invoked explicitly or matched automatically, read `.agents/skills/translate-docs/SKILL.md` before running the workflow. Claude Code accesses the same file through the `.claude/skills/translate-docs` symlink.

- In Claude Code, use `/translate-docs [--full] [locales...]`.
- In Codex, put arguments in the same message as `$translate-docs`, as in `$translate-docs --full en ja`.
- Follow `.agents/skills/translate-docs/glossary.json` for brands, models, fixed terms, and locale-specific vocabulary, including Traditional Chinese. Preserve code blocks, inline code, URLs, email addresses, and MDX tag structure when translating titles, descriptions, and body text.

### Translation hashes and shared progress

1. Run `git pull --ff-only` before starting translation. The team tracks the last synchronized commit in `.translate-sync-commit`.
2. If a pull or merge changes that file on the remote or causes a conflict, start from the remote value. Rerun incremental translation and final checks in the merged working tree. Include any new Chinese changes pulled while local translations were uncommitted.
3. Each translated page records the first 12 hexadecimal characters of the SHA-256 digest of the complete Chinese source file in `sourceHash`. Omit this field from Chinese source pages.
4. **Never update hashes just to clear stale translation errors.** The script rewrites every translation hash in the selected locales. Translate all stale pages in those locales first, then run `npm run sync:sourcehash`. To limit the update, use `npm run sync:sourcehash -- en ja`, equivalent to `node scripts/update-sourcehash.mjs en ja`.
5. Advance the shared checkpoint only after all changes are synchronized and `npm run check:content` reports zero errors. Run `git rev-parse HEAD > .translate-sync-commit` and commit the file with the translations. Never record a commit beyond the actual synchronization point.

### Adding a locale

Update `locales.json`, `localeConfigs` in `src/lib/i18n.ts`, the Fumadocs preset in `src/lib/layout.shared.tsx`, UI dictionaries, search probes in `scripts/check-urls.mjs`, the glossary, and the translation workflow's language notes. Then generate the complete translation tree. Content checks and image fallback already read `locales.json`. Keep the language list there. For CJK search, also check the `Intl.Segmenter` mapping in `src/lib/search-tokenizers.ts`.

Some older internal guides show outdated locale settings or examples written directly in English. When they conflict with current practice, follow this guide, `locales.json`, and the current implementation.

## Images, routes, and locales

- **Use the page's own locale prefix in every MDX image URL.** Examples include `/images/zh/...`, `/images/zh-Hant/...`, and `/images/en/...`. Never reference `/images/common/...` directly from MDX.
- Store English reference images in `public/images/common/`. Italian uses existing English overrides in `public/images/en/` before falling back to common because some legacy common images show Chinese controls. Add or remove localized screenshots at the same relative path under `public/images/<lang>/` without changing the MDX. The `afterFiles` rewrite in `next.config.mjs` serves the local file first and falls back to the English image when missing.
- Keep path rewriting out of `src/components/mdx.tsx`. Preserve `remarkImageOptions: { useImport: false, onError: 'ignore' }` so builds can handle missing localized files.
- English (`en`) is the default locale. Public English URLs omit the locale prefix. For example, `/desktop` rewrites internally to `/en/desktop`, and explicit `/en/desktop` redirects to `/desktop`. Other locales retain their prefixes, as in `/zh/desktop`. Use current routes for new links and preserve relative links and `createRelativeLink` resolution. The old `/docs` prefix remains available via redirects.
- Keep `src/proxy.ts` under `src/`. Handle the `.md` suffix and Markdown content negotiation before i18n. The proxy matcher must include document requests ending in `.md` and exclude `/api/`, `/images/`, Next.js static assets, and site-wide LLM text endpoints.
- Search uses `localeConfigs`. Simplified Chinese, Traditional Chinese, Japanese, and Korean use `Intl.Segmenter` and CJK subword tokenizers. Check results in every locale after search changes.
- Preserve canonical URLs, hreflang links, Open Graph metadata, Markdown viewing and copying, and feedback when changing document layouts or URLs.

## Code style and environment

- Use two-space indentation, single quotes, semicolons, and named imports. Use PascalCase for React components, camelCase for functions and variables, and lowercase route directories. Prefer the `@/*` import alias inside `src/`.
- Default to Server Components. Add `'use client'` only for browser state, event handlers, or side effects. Continue to await route `params` and use Next.js-generated types.
- Reuse Fumadocs components, existing UI components, and styles. Keep shared MDX rendering changes in `src/components/mdx.tsx`.
- Use `.env.example` as the template. Store local values in the ignored `.env.local` file. Never commit secrets.
- `NEXT_PUBLIC_SITE_URL` supplies public site metadata. `NEXT_PUBLIC_POSTHOG_KEY` and `NEXT_PUBLIC_POSTHOG_HOST` configure analytics. PostHog stays disabled without a key. Rebuild after changing any `NEXT_PUBLIC_*` value because Next.js inlines it at build time.
- `FEEDBACK_API_URL` and `FEEDBACK_API_TOKEN` are server-side runtime variables. Never expose the token to the client or give it a `NEXT_PUBLIC_*` prefix. Production loads these values from `/etc/stationnas-docs.env` on the server. Keep them out of GitHub Secrets. Submissions fail without a feedback URL. Testing a successful submission requires a working feedback service.

## Development and validation

```bash
npm ci                 # Install locked dependencies and generate Fumadocs metadata
npm run dev            # Start development at http://localhost:3000
npm run check:content  # Check structure, navigation, translation freshness, links, and images
npm run types:check    # Run fumadocs-mdx, next typegen, and tsc --noEmit
npm run build          # Build for production
```

Use `npm install` for dependency changes and update `package-lock.json` with them. The project has no `npm test` or lint script. Run the commit checker regression test with `node --test scripts/check-commit-message.test.mjs`.

Before committing, run `npm run check:content`, `npm run types:check`, and `npm run build` in that order, matching `.github/workflows/quality.yml`. Type generation and the build write to shared directories, so run them sequentially. Report actual results and identify any pre-existing failures. Avoid unrelated edits just to make checks pass.

- After content or navigation changes, compare `pages` arrays across locales manually. The checker warns about unlisted pages and misses some relative links, anchors, and JSX images. In a browser, verify `/docs` and `/en/docs` redirect to `/`, and `/zh/docs` reaches `/zh`. Test language switching, search, internal links, images, and mobile layouts.
- After route or configuration changes, also verify `.md` requests, `Accept: text/markdown`, `/llms.txt`, `/llms-full.txt`, Open Graph images, canonical URLs, and hreflang links.
- After feedback changes, test invalid input and external service failures. Verify successful submission against a configured test service.

### Production preview

Use the generated standalone server for production previews. Copy the static assets before starting it.

```bash
mkdir -p .next/standalone/.next/static .next/standalone/public
cp -r .next/static/. .next/standalone/.next/static/
cp -r public/. .next/standalone/public/
HOSTNAME=localhost PORT=3458 node .next/standalone/server.js
```

The `npm start` script runs `next start`. Prefer the standalone command above for this project. If a local proxy interferes with HTTP checks, use `curl --noproxy '*' http://localhost:3458/docs`.

## Deployment and delivery

1. Push to the internal GitLab remote with `git push origin main` to trigger a preview build for product and operations review. A plain `git push` targets only `origin`.
2. Only after approval, publish to production with `git push github main`. The `github` remote points to `StationPC-Technology/stationpc-help`. Never use a production push as a routine validation step.

See `docs/deployment/DEPLOYMENT.md` for background. The production workflow in `.github/workflows/deploy.yml` and the `Dockerfile` define the actual process.

- A push to GitHub `main` builds and publishes an image to GHCR. GitHub OIDC obtains temporary Alibaba Cloud STS credentials. Cloud Assistant RunCommand deploys to ECS without public SSH access. The application binds to host port `127.0.0.1:3000`, and nginx serves HTTPS.
- Copy the source into the Docker build before running `npm ci`. The postinstall step needs `source.config.ts` and the content files. Include the standalone output, `.next/static`, and `public` in the runtime image.
- Describe changes and validation results in the pull request. Include screenshots for visual changes and flag new routes, configuration changes, or missing translations. In the completion report, summarize the changes and any checks left unfinished.
