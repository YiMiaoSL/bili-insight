# Bili Insight · B站观看历史与收藏分析

> 纯前端的哔哩哔哩个人数据看板：把你在 B 站产生的**观看历史**与**收藏夹**记录，变成可筛选、可检索、可可视化的个人数据资产。
> 所有数据只在你的浏览器本地处理，不上传任何服务器。

> **免责声明**：本项目是个人非官方工具，与哔哩哔哩（bilibili）官方**没有任何关联、合作或授权**。项目不提供任何 B 站内容资源，只读取你自己的账号数据用于本地分析。请合理使用，遵守 B 站用户协议；因过度请求导致的账号风控或限制，由使用者自行承担。

---

## 目录

- [它是什么，不是什么](#它是什么不是什么)
- [功能特性](#功能特性)
- [技术栈](#技术栈)
- [快速开始](#快速开始)
- [项目结构](#项目结构)
- [数据采集方式概览](#数据采集方式概览)
- [文档索引](#文档索引)
- [隐私与数据安全](#隐私与数据安全)
- [已知限制](#已知限制)
- [常见问题（精简版）](#常见问题精简版)
- [许可证与致谢](#许可证与致谢)

---

## 它是什么，不是什么

**是**：一个 Vite + React + TypeScript 的单页应用，读取你从 B 站导出的**本地 JSON / CSV**，在浏览器里完成入库、去重、筛选、统计与图表展示；配套一个 MV3 浏览器扩展，帮助你在已登录的 B 站页面里采集数据。

**不是**：不是后端服务，不需要数据库，不需要注册登录，不收集任何遥测；也**不是**爬虫平台——它不会在后台批量抓取别人或你的数据，采集动作由你在自己的浏览器里、以自己的账号、手动触发。

---

## 功能特性

- **多源数据导入**：支持本地 JSON / CSV 文件导入，导入前做结构校验并给出问题清单与预览（新增 / 更新 / 跳过条数）。
- **三种采集途径**（详见 [数据采集方式概览](#数据采集方式概览)）：
  1. 本地文件导入（JSON / CSV）
  2. 页面内采集（**A** 控制台脚本 / **B** 浏览器扩展，推荐）
  3. Cookie 直连接口（受 CORS 限制，多数环境会失败）
- **观看历史 + 收藏夹双维度**：观看记录按 `view_time` 统计，收藏记录按 `folder_id` 归属到收藏夹；同一视频的两类记录会自动聚合为「已收藏 / 仅观看」状态。
- **去重合并**：重复导入同一份或增量文件不会产生重复数据——观看唯一键 `bvid|view_time`，收藏唯一键 `bvid|folder_id`。
- **多维度分析**：时间趋势（日 / 周 / 月）、24 小时观看分布、观看完成度、分区（`tname`）分布、UP 主排行、收藏夹分布、标签雷达、时段热力图等图表。
- **筛选与下钻**：按时间范围、分区、UP 主、状态、关键词筛选；列表与图表联动，可下钻到视频详情页。
- **收藏夹 / UP 主 / 分区专项页面**：从不同视角回看你的数据分布。
- **本地持久化 + 备份**：数据写入浏览器 `localStorage`（key `bili_insight_dataset_v2`），支持一键导出 JSON 备份、重置为演示数据、清空全部数据。
- **首次打开有演示数据**：无需先采集，clone 下来就能看到完整界面；第一次导入真实数据后会自动替换演示数据。
- **深色模式**：设置页一键切换。
- **本地服务脚本**：`local-service.bat` + `scripts/local-service.mjs`（纯 Node 内置模块）一键启停静态预览服务，带 PID 管理与日志。
- **零后端、零上报**：没有服务端代码，没有第三方统计脚本。

---

## 技术栈

| 层次 | 选型 |
| --- | --- |
| 构建工具 | Vite 5（`vite@^5.4.10`）、TypeScript 5.6（`strict: true`） |
| 前端框架 | React 18 + React Router 6（`HashRouter`） |
| UI | MUI 5（`@mui/material` + `@mui/icons-material`）+ Emotion + Tailwind CSS 3 |
| 图表 | Recharts 2 |
| 数据处理 | dayjs、PapaParse（CSV 解析） |
| 测试 | Vitest 2（共 6 个测试文件 / 84 条用例） |
| 浏览器扩展 | Manifest V3（原生 JS，无框架） |
| 运行时 | Node.js ≥ 18（实测 Node 22.x / npm 10.x） |

---

## 快速开始

需要 Node.js ≥ 18（推荐 LTS）与 npm。详细环境准备见 [docs/SETUP.md](docs/SETUP.md)。

```bash
# 1. 安装依赖（推荐使用 lockfile 精确安装）
npm ci

# 2. 构建静态站点
npm run build

# 3. 启动本地预览服务（Windows 可直接双击 local-service.bat）
npm run preview
```

打开 <http://127.0.0.1:4173/> 即可看到站点；数据导入页在 <http://127.0.0.1:4173/#/import>。

> 开发模式用 `npm run dev`，默认地址 <http://127.0.0.1:5173/>。
> 注意：`npm run dev` / `npm run preview` 在端口被占用时，Vite 会**自动改用下一个可用端口**而不是报错，请以终端实际输出的地址为准；需要「被占用即报错、不静默换端口」时请用 `local-service.bat start`（带 `--strictPort`）。

想用自己的 B 站数据？按 [docs/USAGE.md](docs/USAGE.md) 的「三、采集数据」做一遍：装扩展（或复制控制台脚本）→ 导出 JSON → 在导入页上传。

---

## 项目结构

```text
.
├── README.md                       # 本文件，项目总入口
├── LICENSE                         # MIT 许可证
├── .gitignore                      # 忽略 node_modules / dist / .runtime / .workbuddy 等
├── CONTRIBUTING.md                 # 参与开发：规范、流程、测试要求
├── CHANGELOG.md                    # 版本变更记录
├── LOCAL_SERVICE.md                # 本地服务启停工具说明
├── local-service.bat               # 一键启停本地预览服务（Windows）
├── package.json                    # 脚本与依赖
├── package-lock.json               # 依赖锁定文件（请提交）
├── vite.config.ts                  # 构建配置：@ 别名、默认端口 5173、复制扩展 zip
├── tsconfig.json                   # TS 配置（strict）
├── tsconfig.node.json              # Vite 配置文件的 TS 配置
├── tailwind.config.js              # Tailwind 配置
├── postcss.config.js
├── index.html                      # 应用入口 HTML
├── bili-insight-extension.zip      # 扩展分发包（构建时复制进 dist/，供站内下载）
├── browser-extension/              # 浏览器扩展源码（MV3）
│   ├── manifest.json               # v1.0.3
│   ├── background.js               # Service Worker
│   ├── content.js                  # 注入脚本
│   ├── collector-main.js           # 采集核心逻辑
│   ├── popup.html / popup.js / popup.css
│   ├── icons/                      # 16 / 48 / 128 图标
│   └── README.md                   # 扩展安装与使用说明
├── scripts/
│   └── local-service.mjs           # 本地服务启停脚本（start/stop/restart/status）
├── docs/
│   ├── SETUP.md                    # 环境准备
│   ├── USAGE.md                    # 完整使用教程（采集 → 导入 → 分析）
│   ├── PUBLISHING.md               # 发布到 GitHub 的步骤
│   ├── REFACTOR-v2.md              # v2「观看历史 + 收藏」模型设计说明
│   ├── PRD.md                      # （v1 历史文档，已废弃）
│   ├── ARCHITECTURE.md             # （v1 历史文档，已废弃）
│   ├── class-diagram.mermaid       # （v1 历史文档，已废弃）
│   └── sequence-diagram.mermaid    # （v1 历史文档，已废弃）
└── src/
    ├── main.tsx                    # 渲染入口
    ├── App.tsx                     # 路由表
    ├── index.css / theme.ts        # 全局样式与 MUI 主题
    ├── types/index.ts              # 全部类型定义（Dataset / RawImportData 等）
    ├── lib/
    │   ├── storage.ts              # localStorage 读写（bili_insight_dataset_v2）
    │   ├── import.ts               # 文件解析、校验、合并入库
    │   ├── collector.ts            # 控制台脚本生成、Cookie 直连采集
    │   ├── analytics.ts            # 统计聚合与图表数据
    │   ├── filter.ts               # 筛选与排序
    │   ├── partition.ts            # 分区（tname）辅助
    │   ├── demoData.ts             # 内置演示数据
    │   └── __tests__/              # 6 个测试文件 / 84 条用例
    ├── store/DataContext.tsx       # 全局数据上下文
    ├── components/                 # Layout / 图表 / 卡片 / 筛选面板
    └── pages/
        ├── VideosPage.tsx          # 视频列表（首页落在 /videos）
        ├── VideoDetailPage.tsx     # 视频详情（/videos/:bvid）
        ├── ImportPage.tsx          # 数据导入（/import）
        ├── AnalyticsPage.tsx       # 图表分析（/analytics）
        ├── FoldersPage.tsx         # 收藏夹（/folders）
        ├── TagsPage.tsx            # 标签 / 分区视角（/tags）
        ├── UploadersPage.tsx       # UP 主排行（/uploaders）
        └── SettingsPage.tsx        # 设置、备份、清空、重置（/settings）
```

路由表（`HashRouter`，形如 `http://127.0.0.1:4173/#/import`）：
`/` → `/videos`，另有 `/import`、`/videos/:bvid`、`/analytics`、`/folders`、`/tags`、`/uploaders`、`/settings`。

---

## 数据采集方式概览

| 方式 | 入口 | 优点 | 注意点 |
| --- | --- | --- | --- |
| 一 · 本地文件导入 | 导入页「方式一」 | 最通用，JSON / CSV 都行，可手动准备数据 | 需要先有文件 |
| 二 A · 控制台脚本 | 导入页「方式二 → A」复制脚本，在已登录的 bilibili.com 页面按 F12 粘贴运行 | 零安装，一次跑完自动下载 `bili-history-fav.json` | 需要开控制台；页面停留时间较长 |
| 二 B · 浏览器扩展 | 导入页「方式二 → B」下载扩展包，或直接用仓库 `browser-extension/` 目录 | 一键点击，带进度界面，不易被误关闭 | 需要 Chromium 内核浏览器（Chrome / Edge 等），安装后要「重新加载 + 刷新 B站页面」 |
| 三 · Cookie 直连 | 导入页「方式三」填写 UID 与 Cookie | 站内直接出结果 | **受浏览器 CORS 限制，多数环境失败**；Cookie 只在本次请求中使用，不保存 |

**方式二 A 与 B 导出的 JSON 结构完全一致**，可以互相替换导入。扩展导出的文件名形如 `bili-insight-YYYYMMDD-HHMM.json`，控制台脚本导出的文件名是 `bili-history-fav.json`。

完整操作步骤（含每一步的界面提示与截图位描述）见 **[docs/USAGE.md](docs/USAGE.md)**。

---

## 文档索引

| 文档 | 状态 | 说明 |
| --- | --- | --- |
| [docs/SETUP.md](docs/SETUP.md) | 现行 ✅ | 环境准备：Node / npm / Git 要求、就绪自检命令、常见安装问题 |
| [docs/USAGE.md](docs/USAGE.md) | 现行 ✅ | 完整使用教程：安装 → 启动 → 采集 → 导入 → 分析 → 收尾 → 排错 |
| [docs/PUBLISHING.md](docs/PUBLISHING.md) | 现行 ✅ | 发布到 GitHub 的后续命令清单与仓库设置建议 |
| [docs/REFACTOR-v2.md](docs/REFACTOR-v2.md) | 现行 ✅ | v2「观看历史 + 收藏」数据模型与重构说明，**看数据模型以这份为准** |
| [LOCAL_SERVICE.md](LOCAL_SERVICE.md) | 现行 ✅ | 本地预览服务脚本的启停、日志与自愈行为 |
| [browser-extension/README.md](browser-extension/README.md) | 现行 ✅ | 浏览器扩展的安装、采集、排错 |
| [CONTRIBUTING.md](CONTRIBUTING.md) | 现行 ✅ | 参与贡献：规范、提交流程、测试要求 |
| [CHANGELOG.md](CHANGELOG.md) | 现行 ✅ | 版本变更记录 |
| [docs/PRD.md](docs/PRD.md) | **已废弃 ⚠️（v1）** | v1「投币 / 三连」需求模型的历史存档，与当前实现不一致 |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | **已废弃 ⚠️（v1）** | v1 架构说明历史存档，与当前实现不一致 |
| [docs/class-diagram.mermaid](docs/class-diagram.mermaid) | **已废弃 ⚠️（v1）** | v1 类图存档 |
| [docs/sequence-diagram.mermaid](docs/sequence-diagram.mermaid) | **已废弃 ⚠️（v1）** | v1 时序图存档 |

> 四份 v1 文档已在文件顶部加了醒目的废弃标注，仅作历史参考保留；当前的数据模型请以 `docs/REFACTOR-v2.md` 与 `src/types/index.ts` 为准。

---

## 隐私与数据安全

- **纯本地处理**：站点没有后端，没有 API 中转，没有第三方统计。导入的文件只在你浏览器的内存与 `localStorage` 里流转。
- **数据落盘位置**：浏览器 `localStorage`，key 为 `bili_insight_dataset_v2`。换浏览器 / 换设备 / 清除站点数据都会导致数据丢失，请用设置页「导出 JSON 备份」。
- **扩展不上传数据**：`browser-extension/` 的 `manifest.json` 只申请 `storage`、`tabs`、`activeTab`、`scripting` 四项权限与本机 `bilibili.com` / `api.bilibili.com` / `space.bilibili.com` 主机权限，采集结果通过浏览器下载能力落到本地文件，不向任何第三方发送。
- **Cookie 不落地**：方式三填写的 Cookie **只用于本次请求**，不写入 `localStorage`、不写入文件、不上报。
- **请勿提交敏感信息**：不要把你导出的 JSON（含个人观看偏好）、Cookie、`SESSDATA` 提交到仓库或 issue 里。`.gitignore` 已忽略 `.env` / `.env.*` / `dist/` / `node_modules/` / `.runtime/` 等。
- **一人一份**：本项目不含任何用户数据文件，仓库里的数据只有 `src/lib/demoData.ts` 里的内置演示数据。

---

## 已知限制

这些是 B 站接口本身的能力边界，不是本项目的 bug：

1. **不采集点赞 / 投币 / 三连**：B 站没有提供可用的「点赞列表」「投币记录」历史接口（APP 端仅有最近 20 条窗口），因此本项目**只采集观看历史 + 收藏**，不采集也不展示投币与三连数据。v1 文档里提到的「投币 / 三连」模型已废弃。
2. **观看历史只覆盖近约 90 天 / 最多约 1200 条**：`/x/web-interface/history/cursor` 接口的固有上限，更早的观看记录拿不到。想长期留存请**定期采集并合并导入**（合并按 `bvid|view_time` 去重，不会重复计数）。
3. **收藏夹可分页全量采集**：`/x/v3/fav/folder/created/list-all` + `/x/v3/fav/resource/list` 可以翻完整个收藏夹，但收藏夹越大耗时越久（内置限速与超时保护）。
4. **收藏夹没有标签**：B 站收藏夹接口不返回标签数据，因此主分类维度是 B 站分区 `tname`；`dataset.tags` 恒为空，标签相关视图会显示为空属正常。
5. **风控（HTTP 412 / 业务码 -412）**：B 站会限流。采集器内置限速与遇 412 停止的策略；分区（`tname`）补全上限 600 条、并发 3、遇 412 立即停止**但保留已采到的数据**，此时部分视频分区显示为「未分类」，可以稍后重试一次补齐。
6. **观看完成度依赖 `progress` 字段**：看过的视频若 B 站未返回进度字段，完成度统计会有偏差。
7. **旧版扩展 / 旧版导出文件无法补数据**：≤ v1.0.2 的扩展存在「观看数为 0」「完成统计显示 0」等问题，请使用 **v1.0.3**；旧导出 JSON 里缺失的观看记录无法事后补齐，必须重新采集。
8. **纯前端存储有容量上限**：`localStorage` 一般 5 MB 左右，几万条记录后可能接近上限。建议定期导出备份并清空。
9. **方式三（Cookie 直连）不可靠**：受浏览器 CORS 限制，多数环境直接失败，请优先用方式二。
10. **仅适配 Chromium 内核浏览器安装扩展**：Chrome / Edge / QQ 浏览器等可用；Firefox / Safari 未适配。

---

## 常见问题（精简版）

**Q：站点打开是空白 / 401？**
A：先确认你用的是 `npm run build` 后的静态产物（`npm run preview`，默认端口 **4173**）或开发服务器（`npm run dev`，默认端口 **5173**）——端口被占用时 Vite 会自动换端口，所以以终端实际输出的地址为准。路由用的是 `HashRouter`，直接访问必须带 `#`，例如 `http://127.0.0.1:4173/#/import`。

**Q：端口被占用怎么办？**
A：`npm run dev`（默认 5173）与 `npm run preview`（默认 4173）在端口被占用时，Vite 会**自动改用下一个可用端口**而不会报错，所以请以终端实际输出的地址为准。需要「被占用即报错、不静默换端口」时请用 `local-service.bat start`（带 `--strictPort`），它会明确报错；也可先 `local-service.bat stop` 或关掉占用端口的进程。

**Q：采集时提示触发风控 / 412？**
A：属预期降级：观看与收藏已采到的部分会保留，只是部分视频分区变「未分类」。等几分钟后重新采集一次即可补齐。

**Q：导入后「观看数 = 0」或「完成统计 = 0」？**
A：几乎都是因为用了 ≤ v1.0.2 的旧版扩展或旧导出文件。请升级到 **v1.0.3**（重新打包 / 重新加载扩展）并**重新采集**；旧文件无法事后补回观看记录。

**Q：改了扩展代码但浏览器里没生效？**
A：到 `chrome://extensions` 点该扩展的「重新加载」，再**刷新 B 站页面**（内容脚本只在页面加载时注入）。

**Q：改完统计逻辑要重新采集吗？**
A：不用。所有统计都是纯前端基于已存数据现算的，修复后刷新页面即可看到新结果。

**Q：数据存哪了？怎么换机器？**
A：存浏览器 `localStorage`。用设置页「导出 JSON 备份」拿到文件，在新机器上从导入页上传即可。

**Q：可以提交我的导出 JSON 来报 bug 吗？**
A：**不要直接提交原始文件**（含个人观看偏好）。请脱敏或只描述现象与统计数字。

更多排错（中文乱码、日志位置、扩展加载失败等）见 [docs/USAGE.md](docs/USAGE.md) 的「六、常见问题」。

---

## 许可证与致谢

- 本项目以 **MIT License** 开源，全文见 [LICENSE](LICENSE)。
- 版权归 **Bili Insight contributors** 所有。
- 感谢 [Vite](https://vitejs.dev/)、[React](https://react.dev/)、[MUI](https://mui.com/)、[Recharts](https://recharts.org/)、[dayjs](https://day.js.org/)、[PapaParse](https://www.papaparse.com/) 等开源项目。
- 感谢所有提交 issue、改进文档与贡献代码的人。

> 本项目为个人非官方工具，与哔哩哔哩（bilibili）官方无关。bilibili 名称与相关标识的权利归其权利人所有。
