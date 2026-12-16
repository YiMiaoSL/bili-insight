# 重构设计说明 v2 — 聚焦「观看历史 + 收藏」

| 项目 | 内容 |
|---|---|
| 版本 | v2.0（彻底重构） |
| 日期 | 2026-12-16 |
| 变更动因 | 点赞/投币无历史列表接口（仅最近 20 条窗口），无法构建长期台账；改为分析能稳定获取的观看历史与收藏 |
| 上游文档 | `PRD.md`（v1）、`ARCHITECTURE.md`（v1） |

## 一、为什么重构

v1 以「投币 + 三连」为核心，但实际数据获取存在硬约束：

- **点赞 / 投币**：APP 端 `likearc/coinarc` 仅返回最近 20 条，掉出窗口不可找回，无历史列表接口。
- **收藏**：`/x/v3/fav/folder/created/list-all` + `/x/v3/fav/resource/list` 稳定，可翻页取全量。
- **观看历史**：`/x/web-interface/history/cursor` 可取约 90 天 / 1200 条。

结论：把分析建立在「能稳定拿到的数据」上——**观看历史 + 收藏**。三连/投币相关模型、页面、图表全部移除。

## 二、数据获取方案（三管齐下，用户选「两者结合」）

| 方式 | 实现 | 说明 |
|---|---|---|
| ① 本地文件导入 | `lib/import.ts` | JSON（views/favorites/videos 等）/ CSV（含 kind 列）。零风险，兜底方案 |
| ② 控制台脚本（推荐） | `lib/collector.ts: buildConsoleScript()` | 在已登录 bilibili.com 页面控制台运行，同源无 CORS、Cookie 自动带上，导出 JSON。真正可靠的采集方式 |
| ③ Cookie API 直连 | `lib/collector.ts: fetchCollectFromApi()` | 本站 fetch + SESSDATA，受 CORS 限制多数环境会失败；失败时引导用户改用②。单线程限速 2.5s |

脚本/API 采集范围：收藏夹全量 + 观看历史游标翻页（约 90 天）。**不采**点赞/投币。

## 三、数据结构变更

移除：`Interaction`(like/coin/fav/view)、`is_triple`、`triple_time`、`coin_count`、`InteractionDepth`。

新增：
- `ViewRecord { bvid, view_time, progress(0~100), device, source, snapshot_ts }`
- `FavoriteRecord { bvid, fav_time, folder_id, source, snapshot_ts }`
- `FavoriteFolder { id, name, total }`
- `Video` 增加 `tname`（B站分区名，作为主分类维度，解决标签难以批量获取的问题），`tag_ids` 降级为可选
- `VideoVM` 派生：`viewCount / maxProgress / avgProgress / favTime / folderId / status`

存储 key 升级为 `bili_insight_dataset_v2`（与 v1 数据隔离）。

**去重键**：观看 = `bvid|view_time`；收藏 = `bvid|folder_id`；`snapshot_ts` 大者胜。

## 四、页面与分析呈现变更

| 维度 | v1 | v2 |
|---|---|---|
| 概览卡 | 投币数/三连数/互动总数 | 观看记录/收藏视频/收藏率/UP主/收藏夹 |
| 趋势图 | 点赞/投币/收藏/三连多线 | 观看 + 收藏双线 |
| 分布图 | 互动深度环形图 | 观看时段(24h)分布 + 观看完成度环形图 |
| 分类图 | 标签分布 | 分区(tname)分布 + 标签分布(可选) |
| 排行 | UP主互动排行 | UP主观看排行 |
| 新增 | — | 收藏夹分布饼图、分区×月份观看热力图 |
| 页面 | 视频库/分析/标签/UP主/设置/导入/详情 | 增加独立「收藏夹」页；导入页改为三方式采集向导 |

所有图表保留下钻能力（query：q/uploader/tag/tname/folder/type/status/progress/from/to），并配中文自动洞察文案。

## 五、演示数据

固定种子生成 50 视频 / 12 UP主 / 20 分区（6 大类）/ 5 收藏夹 / 约 150 观看 / 约 60 收藏，首启自动载入，标注「演示数据」，可重置/清空。所有时间戳为整数秒。

## 六、验证结果

- `npm run typecheck`：通过（0 错误）
- `npm run build`：通过（JS 1.07MB / gzip 317KB）
- `npm run test`：**57/57 通过**（5 个测试文件：analytics/import/filter/storage/demoData）

## 七、启动

```bash
cd path/to/your-project   # 进入项目根目录
npm run dev       # http://127.0.0.1:5173
npm run preview   # 预览构建产物（http://127.0.0.1:4173）
```
