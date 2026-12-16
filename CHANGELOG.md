# 变更记录 · Changelog

本文档记录 Bili Insight 的重要变更。格式参照 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

**版本号约定**：前端主应用版本见 `package.json`（当前 `1.0.0`）；浏览器扩展版本独立，见 `browser-extension/manifest.json`（当前 `1.0.3`）。
下面 `1.0.1` ~ `1.0.3` 是**浏览器扩展**的修复迭代，`1.0.0` 是主应用与数据模型 v2 的首个版本。

## [未发布 / Unreleased]

### 新增

- 开源化通用化：补全 `README.md`、`LICENSE`（MIT）、`CONTRIBUTING.md`、`CHANGELOG.md`、`docs/SETUP.md`、`docs/USAGE.md`、`docs/PUBLISHING.md`。
- `package.json` 增加 `license`、`description`、`keywords`、`engines.node >= 18` 与 `repository` / `bugs` / `homepage` 占位元数据。
- `.gitignore` 增加 `.workbuddy/` 及常见编辑器 / 系统临时文件条目。
- 清理仓库内的本机绝对路径与个人标识，仓库地址统一使用 `<your-username>` 占位符。
- 初始化本地 Git 仓库并生成首次提交。

### 变更

- **无业务逻辑改动**：源码、数据模型、`localStorage` key（`bili_insight_dataset_v2`）、导入格式、扩展 manifest 版本均未变动。

## [1.0.3] — 2026-12-16（浏览器扩展）

以「观看数与完成度全部为 0」为主的采集 / 统计问题修复。**请务必使用此版本**。

### 修复

- 观看历史接口返回的嵌套字段解析（视频信息在 `history` 子对象内），修复「观看数为 0」。
- 观看历史游标改用接口返回的 `max` / `view_at` / `business` 三元组，修复翻页提前截断、漏采。
- 观看历史 / 收藏记录的分区 `tname` 补全：按分区 tid 反查名称，上限 600 条、并发 3、遇 412 停止但保留已采数据。
- 观看记录只统计 `view`、收藏只统计 `fav`，修复完成度统计恒为 0 的问题。
- 相关图表在数据为空时的渲染与统计口径（分区维度改用 `tname`）。

### 变更

- 重新打包 `bili-insight-extension.zip`，并在导入页标注「下载扩展包（v1.0.3）」。

> ⚠️ 旧版（≤ 1.0.2）导出的 JSON 缺失观看记录，**无法事后补齐**，需要重新采集。

## [1.0.2] — 2026-12-16（浏览器扩展）

### 修复

- 兼容 B 站收藏夹接口调整：`/x/v3/fav/folder/created/list-all` 与 `/x/v3/fav/resource/list` 的返回结构与字段差异，修复收藏夹列表为空。
- 收藏分页遇到异常响应时的兜底处理与结束判定。

## [1.0.1] — 2026-12-16（浏览器扩展）

### 修复

- 页面注入的内容脚本受 B 站 **CSP（内容安全策略）**限制导致不执行的问题，改为在扩展上下文注入 / 执行采集逻辑。

## [1.0.0] — 2026-12-16

首个可运行版本，同时完成**数据模型 v2 重构**：以「观看历史 + 收藏夹」双记录模型替换 v1 的「投币 / 三连」模型（v1 假设的数据来源在 B 站并无可用历史接口，故整体重构）。

### 新增（数据模型 v2）

- 类型定义集中于 `src/types/index.ts`：`RawImportData`、`Dataset`、`Video`、`ViewRecord`、`FavoriteRecord`、`FavoriteFolder` 等；设计说明见 `docs/REFACTOR-v2.md`。
- 存储模块 `src/lib/storage.ts`：`localStorage` key 为 `bili_insight_dataset_v2`（不读取 v1 的旧 key）。
- 导入模块 `src/lib/import.ts`：本地 JSON / CSV 解析、结构校验、问题清单、导入预览（新增 / 更新 / 跳过）。
- 去重合并：观看唯一键 `bvid|view_time`，收藏唯一键 `bvid|folder_id`。
- 分析模块 `src/lib/analytics.ts`：时间趋势（日 / 周 / 月）、24 小时分布、观看完成度、分区分布、UP 主排行、收藏夹分布、时段热力图等。
- 筛选模块 `src/lib/filter.ts` 与分区辅助 `src/lib/partition.ts`。
- 页面：视频列表、视频详情、数据导入、图表分析、收藏夹、分区 / 标签、UP 主、设置；路由用 `HashRouter`。
- 本地服务启停脚本 `local-service.bat` + `scripts/local-service.mjs`（仅用 Node 内置模块），说明见 `LOCAL_SERVICE.md`。
- 内置演示数据 `src/lib/demoData.ts`（首次真实导入后自动替换）。
- 单元测试（Vitest）：6 个测试文件 / 84 条用例。

### 新增（采集）

- 浏览器扩展 `browser-extension/`（Manifest V3，v1.0.3 为当前版本）：在已登录的 bilibili.com 页面一键采集观看历史与收藏夹并导出 JSON。
- 控制台采集脚本生成 `buildConsoleScript()`（`src/lib/collector.ts`）：在已登录页面 F12 控制台运行，自动下载 `bili-history-fav.json`。
- Cookie 直连采集 `fetchCollectFromApi()`（受 CORS 限制，多数环境失败）。

### 变更

- 收藏夹接口不返回标签，主分类维度改用 B 站分区 `tname`；`dataset.tags` 恒为空。
- v1 文档（`docs/PRD.md`、`docs/ARCHITECTURE.md`、`docs/class-diagram.mermaid`、`docs/sequence-diagram.mermaid`）标记为**已废弃**，仅作历史存档保留。

### 移除

- v1 的投币 / 三连相关采集、模型与图表（无可用数据来源）。

[未发布 / Unreleased]: https://github.com/<your-username>/bili-insight/compare/ext-v1.0.3...HEAD
[1.0.3]: https://github.com/<your-username>/bili-insight/releases/tag/ext-v1.0.3
[1.0.2]: https://github.com/<your-username>/bili-insight/releases/tag/ext-v1.0.2
[1.0.1]: https://github.com/<your-username>/bili-insight/releases/tag/ext-v1.0.1
[1.0.0]: https://github.com/<your-username>/bili-insight/releases/tag/v1.0.0
