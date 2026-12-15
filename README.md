# StationOS Pro Help Center

[简体中文](./README.zh-CN.md) | **English**

Welcome to the official help center for StationPC, your resource for StationPC NAS and server devices.

This repository contains the user documentation for our products — from unboxing and hardware setup to day-to-day usage, troubleshooting, and the latest system updates.

## Online Documentation

The help center is available at: **https://help.stationpc.com**

- English: <https://help.stationpc.com/>
- 简体中文: <https://help.stationpc.com/zh>

## What's Inside

| Section | What you'll find |
| --- | --- |
| Quick Start | Unboxing, hardware installation, and initial setup for all StationPC NAS devices and servers |
| Tutorials | Step-by-step tutorials on common features and advanced usage |
| Troubleshooting | Solutions to common issues and error messages |
| Changelog | Release notes, firmware updates, and software changelogs for all StationPC products |
| Support | How to get in touch with our support team |

## Getting Support

If you need help beyond the documentation:

- **Help Center**: <https://help.stationpc.com>
- **Website**: <https://www.stationpc.com>
- **StationPC NAS APP**: available on the App Store, Google Play, and the StationPC website
- **Support Email**: service@stationipc.com

## Contributing & Local Development

This documentation site is built with [Next.js](https://nextjs.org/) and [Fumadocs](https://fumadocs.dev/).

To run it locally:

```bash
npm install
npm run dev
```

Then open <http://localhost:3000/docs> (English) or <http://localhost:3000/zh/docs> (简体中文).

For writers and contributors, see:

- [Fumadocs components writing guide](./docs/fumadocs-components.md)
- [Writing & publishing workflow](./docs/writing-workflow.md)
- [Home page blocks: module icons & FAQ badges](./docs/homepage-blocks.md) — how to swap card icons and FAQ badges
- [Merge plan: StationOS Pro + PocketCloud](./docs/merge-plan.md) — 双站合并的执行蓝本（P0–P4 已执行，P5 待切流）
- [Cutover checklist](./docs/cutover-checklist.md) — 上线、灰度、301 与归档的操作清单
- [GLOSSARY](./GLOSSARY.md) — 术语事实源（产品名、客户端名、保留词）

Before submitting changes, run `npm run types:check` and `npm run build`. Quality checks run automatically on push and pull requests.
