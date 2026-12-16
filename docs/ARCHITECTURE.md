# bili_interaction_insight — 系统架构设计与任务分解

> ⚠️ **已废弃（v1 历史文档，仅作决策留档）**：本文的 Interaction / 三连派生 / `recomputeTriples` 等设计已不再使用。
> 当前系统为「观看历史 + 收藏」模型，请以 `REFACTOR-v2.md` 和 `src/` 源码为准。

| 项目项 | 内容 |
|---|---|
| 文档语言 | 中文 |
| 项目名称 | `bili_interaction_insight` |
| 文档类型 | 系统架构设计 + 任务分解（工程师实施依据） |
| 架构师 | 高见远（Gao）· Architect |
| 版本 | v1.0 |
| 设计输入 | `docs/PRD.md`（许清楚 · PM v1.0）及主理人已确认的 7 项架构决策 |

---

## 0. 架构总览与已确认决策

本系统是一个**纯前端、零后端、数据不出本机**的个人互动视频分析工具。整体采用「静态单页应用 + 浏览器本地存储 + 领域纯函数层」的分层架构，所有统计与图表在浏览器内计算完成。

已确认并必须严格遵守的决策：

| # | 决策 | 落地方式 |
|---|---|---|
| 1 | 纯前端、零后端 | 无服务端、无网络请求（除封面图可选加载）；数据仅存 `localStorage` |
| 2 | 内置演示数据（硬性） | `lib/demoData.ts` 用固定种子生成 50 个视频 / 约 150 条互动，`source='demo'`，首启自动载入，可重置/清空，UI 明确标注「演示数据」 |
| 3 | Cookie API 不做真实实现 | 设置页仅提供方案说明、风险提示、操作路径的 UI 占位卡片，不写任何 API 请求代码 |
| 4 | 三连严格按 PRD 3.2 | `is_triple = has_like && has_coin && has_fav`；`triple_time = max(action_time of {like,coin,fav})`；数据变更后自动重算 |
| 5 | 标签随数据携带 | 演示数据与导入数据均带 `tag_ids`/`tags`，不请求 B站标签接口 |
| 6 | 中小量级（百~万条） | 视频列表采用**分页**（每页 24 条），不引入虚拟滚动；理由见 1.3 |
| 7 | 图表点击下钻 | 所有图表点击 → 携带筛选条件跳转 `/#/videos?...`，列表页解析 query 应用筛选 |

---

## 一、实现方案与框架选型

### 1.1 核心技术挑战

1. **数据闭环完全在浏览器内**：导入解析、去重合并、派生字段重算、多维聚合、图表渲染全部前端完成，要求领域逻辑与 UI 解耦、可独立测试。
2. **派生字段一致性**：`is_triple`/`triple_time` 依赖三类互动的组合状态，任何数据变更（导入、删除、重置）后必须统一重算，不能出现「存储里是旧值、界面是新值」。→ 采用「存储即完整数据 + 每次变更经 `recomputeTriples` 回填」的单点重算策略。
3. **多源数据归一化**：JSON 全字段与 CSV 多表（like/coin/fav）格式差异大，需要统一中间结构 `RawImportData`，再走同一条校验/去重/合并管线。
4. **图表下钻的状态传递**：图表点击需把「维度 + 维度值」翻译成列表筛选条件，并保证刷新/分享后仍有效。→ 采用 URL query 作为唯一筛选载体（可序列化、可分享）。
5. **演示数据真实感与确定性**：手写 50 条数据易错且冗长，采用固定种子的程序化生成，保证每次一致、覆盖各种互动组合。
6. **离线可用性**：封面不得强依赖网络，采用「确定性渐变底色 + 图片容错」策略。

### 1.2 技术栈清单与选型理由

| 技术 | 版本范围 | 选型理由 |
|---|---|---|
| Vite | `^5.4.x` | 零配置、启动快、TS 原生支持；纯静态产物，符合零后端 |
| React | `^18.3.x` | 生态成熟，Context + hooks 足以支撑本项目状态规模，无需引入 Redux |
| TypeScript | `^5.6.x` | 数据结构明确，类型能显著降低导入/统计层出错概率 |
| React Router | `^6.28.x` | 页面路由 + `useSearchParams` 原生支持下钻 query 约定 |
| MUI | `^5.16.x` | 组件齐全（表格、日期选择、Chip、 Dialog），`createTheme` 便于统一 B站粉主色与暗色主题 |
| Emotion | `^11.13.x` | MUI 样式引擎（peer 依赖，必须显式安装） |
| Tailwind CSS | `^3.4.x` | 负责布局与间距，与 MUI 组件各司其职（Tailwind 管布局、MUI 管交互组件） |
| Recharts | `^2.13.x` | 声明式图表，折线/环形/饼/条形/堆叠开箱即用，`onClick` 回调便于下钻 |
| PapaParse | `^5.4.x` | 可靠的 CSV 解析（处理引号、换行、表头），避免手写解析器踩坑 |
| Day.js | `^1.11.x` | 轻量日期处理，用于按日/周/月分桶、时间范围格式化 |

**明确不引入**：任何后端框架、数据库、状态管理库（Redux/Zustand）、HTTP 客户端、图表库第二套、虚拟滚动库。

### 1.3 架构模式与关键取舍

- **分层架构**：
  ```
  pages/(页面编排) → components/(可复用 UI) → store/(全局状态) → lib/(领域纯函数) → localStorage(持久化)
  ```
  `lib/` 里的函数全部是**无副作用的纯函数**（除 `storage.ts` 封装 IO），输入输出显式，便于 QA 单测与复用。
- **状态管理**：`DataContext` 使用 `useReducer` 管理唯一数据源 `Dataset`；所有派生数据（VideoVM、统计数据）用 `useMemo` 按 `dataset` 计算，不落盘、不产生不一致。
- **列表分页而非虚拟滚动**：万条量级下分页已足够（每页 24 条，DOM 节点可控），且与多维筛选、排序、下钻天然契合；虚拟滚动会显著增加实现与调试成本，本项目收益有限。
- **路由模式选择 `HashRouter`**：纯静态部署（可能直接打开 `dist/index.html` 或任意静态托管）无需服务端 rewrite，零配置最稳。页面路径表现为 `/#/videos`，文档中出现 `/videos` 均指该 Hash 路由。
- **图表文件集中**：6 个 Recharts 图表作为命名导出集中在 `components/charts.tsx`，共享 Recharts 导入与配色常量，避免文件过度碎片化。

---

## 二、完整文件列表

> 共 8 个配置文件 + 23 个 `src` 源文件。工程师需全部创建。

### 2.1 根配置（8 个）

| 路径 | 职责 |
|---|---|
| `package.json` | 依赖声明与 `dev`/`build`/`preview`/`typecheck` 脚本 |
| `vite.config.ts` | Vite 配置：React 插件、开发端口、构建输出 |
| `tsconfig.json` | TypeScript 编译选项（strict、jsx、路径别名 `@/` 指向 `src/`） |
| `tsconfig.node.json` | Vite 配置文件专用的 TS 配置 |
| `tailwind.config.js` | Tailwind 扫描路径与主题扩展（注册 B站粉为主色别名） |
| `postcss.config.js` | PostCSS 挂载 tailwindcss + autoprefixer |
| `index.html` | HTML 入口，挂载点与中文 lang/title |
| `.gitignore` | 忽略 node_modules、dist、本地环境变量 |

### 2.2 入口与全局样式（4 个）

| 路径 | 职责 |
|---|---|
| `src/main.tsx` | React 挂载入口，包裹 `HashRouter` + `ThemeProvider` + `DataProvider` |
| `src/App.tsx` | 根组件：路由表定义（含 `/` 重定向到 `/videos`）与 `<Layout>` 壳 |
| `src/theme.ts` | MUI 主题（浅色/暗色、`#FB7299` 主色）与 `CHART_COLORS` 图表配色常量 |
| `src/index.css` | Tailwind 三条指令 + 全局基础样式（滚动条、卡片阴影、渐变封面占位） |

### 2.3 类型与领域层（6 个）

| 路径 | 职责 |
|---|---|
| `src/types/index.ts` | 全部 TS 类型/枚举/接口/常量类型定义（见第三章全文） |
| `src/lib/demoData.ts` | 固定种子 PRNG 生成中文演示数据集（50 视频 + 约 150 互动），覆盖多 UP主/多标签/多互动组合/跨数月 |
| `src/lib/storage.ts` | `localStorage` 访问层：`load/save/clear/ensure/export` 数据集，隔离 IO |
| `src/lib/import.ts` | 文件解析（JSON/CSV）→ 字段校验 → `RawImportData` → 去重合并 → `MergeResult` |
| `src/lib/analytics.ts` | 三连重算、视频视图模型构建、概览/趋势/类型分布/标签/UP主/堆叠/雷达/热力聚合与自动洞察文案 |
| `src/lib/filter.ts` | 筛选执行、query ↔ 筛选状态编解码、时间/数字格式化 |

### 2.4 全局状态（1 个）

| 路径 | 职责 |
|---|---|
| `src/store/DataContext.tsx` | `useReducer` 管理 `Dataset`，暴露 `useData()`；派生 VideoVM 与统计数据用 `useMemo`；封装导入/重置/清空/主题切换动作 |

### 2.5 通用组件（5 个）

| 路径 | 职责 |
|---|---|
| `src/components/Layout.tsx` | 顶部导航（Logo/页面入口/数据量与最近导入时间/演示数据 Chip/导入按钮/主题切换）+ Outlet 布局 |
| `src/components/OverviewCards.tsx` | 5 张核心指标概览卡（投币视频/三连视频/互动总数/UP主数/标签数） |
| `src/components/VideoCard.tsx` | 视频卡片（渐变封面+图片容错、标题、UP主、互动徽章、三连高亮、时间），另导出表格行视图 `VideoRow` |
| `src/components/FilterPanel.tsx` | 左侧筛选面板（关键词/UP主下拉/时间范围/互动类型复选/仅看三连/标签），受控组件 |
| `src/components/charts.tsx` | 6 个图表组件命名导出：`TrendChart`/`TypeDonutChart`/`TagBarChart`/`UploaderRankChart`/`TagTypeStackedChart`/`RadarChart`/`TagHeatmap`（P2 两个可选） |

### 2.6 页面（7 个）

| 路径 | 职责 |
|---|---|
| `src/pages/ImportPage.tsx` | 三步向导：选择文件 → 校验预览 → 去重合并确认（新增/更新/跳过统计），完成后跳列表 |
| `src/pages/VideosPage.tsx` | 视频列表：读取 query 应用筛选 + FilterPanel + 卡片/表格切换 + 分页；顶部展示概览卡 |
| `src/pages/VideoDetailPage.tsx` | 单视频详情：封面/标题/UP主/标签/互动时间线/三连达成时间/跳转 B站原视频 |
| `src/pages/AnalyticsPage.tsx` | 统计分析：概览卡 + 趋势折线 + 类型环形 + 标签分布 + UP主排行 + 堆叠柱（+ P2 雷达/热力），全部支持下钻 |
| `src/pages/TagsPage.tsx` | 标签云/列表 + 计数，点击下钻到视频列表 |
| `src/pages/UploadersPage.tsx` | UP主排行（视频数/互动数/三连数），点击下钻到视频列表 |
| `src/pages/SettingsPage.tsx` | Cookie API 占位说明卡、数据源管理、备份导出、清空数据、重置演示数据、暗色主题开关 |

---

## 三、数据结构与接口

### 3.1 TypeScript 类型定义（`src/types/index.ts` 建议全文）

```ts
/* ========== 基础枚举 ========== */
export type InteractionType = 'like' | 'coin' | 'fav' | 'view';
export type InteractionSource = 'import' | 'cookie_api' | 'demo';
/** 互动深度：用于类型环形图 / 堆叠图的互斥分类 */
export type InteractionDepth = 'triple' | 'coin_only' | 'fav_only' | 'like_only' | 'other';
export type Granularity = 'day' | 'week' | 'month';
export type ThemeMode = 'light' | 'dark';

/* ========== 核心实体（对应 PRD 第三章） ========== */
export interface Uploader {
  mid: number;          // int64，用 number 承载（JS 安全整数范围内）
  name: string;
  face: string;
}

export interface Tag {
  id: number;
  name: string;
  category: string;     // 所属大类，可为空字符串
}

export interface Video {
  bvid: string;         // 主键
  aid: number;
  title: string;
  cover: string;
  duration: number;     // 秒
  pubdate: number;      // 秒级时间戳
  uploader_mid: number; // FK → Uploader.mid
  tag_ids: number[];    // FK → Tag.id
  invalid: boolean;     // 已下架/失效
}

export interface Interaction {
  id: number;           // 系统生成，单调递增
  bvid: string;         // FK → Video.bvid
  type: InteractionType;
  action_time: number;  // 秒级时间戳
  coin_count: number;   // 仅 coin 有效（1 或 2）
  folder_id: number;    // 仅 fav 有效
  is_triple: boolean;   // 派生
  triple_time: number;  // 派生，0 表示未达成
  source: InteractionSource;
  snapshot_ts: number;  // 快照时间，去重冲突判定
}

/* ========== 数据集与元信息 ========== */
export interface DatasetMeta {
  isDemo: boolean;          // 当前数据是否演示数据
  demoDismissed: boolean;   // 用户是否主动清空过演示数据（清空后不再自动回填）
  importedAt: number | null;// 最近一次真实导入时间（秒）
  version: number;          // 结构版本，固定 1
}

export interface Dataset {
  meta: DatasetMeta;
  uploaders: Uploader[];
  tags: Tag[];
  videos: Video[];
  interactions: Interaction[];
}

/* ========== UI 视图模型 ========== */
/** 列表/详情/筛选统一使用的聚合视图，由 lib/analytics.ts 构建 */
export interface VideoVM extends Video {
  uploader: Uploader | null;
  tags: Tag[];
  interactions: Interaction[];      // 该视频全部互动（按 action_time 升序）
  types: InteractionType[];         // 去重后的互动类型（不含 view 时用于徽章）
  depth: InteractionDepth;          // 互斥互动深度分类
  triple: boolean;                  // = is_triple（取任意一条互动的派生值）
  tripleTime: number;
  interactionCount: number;         // like/coin/fav 计数（不含 view）
  totalCoins: number;               // coin_count 求和
  lastActionTime: number;           // 最近一次 like/coin/fav 时间
}

/* ========== 筛选与下钻 ========== */
export interface TimeRange {
  from: number;   // 秒级时间戳（含）
  to: number;     // 秒级时间戳（含）
}

export interface FilterState {
  keyword: string;                  // 匹配标题 / bvid（忽略大小写）
  uploaderMid: number | null;
  tagId: number | null;
  timeRange: TimeRange | null;
  types: InteractionType[];         // 需「同时具备」指定类型？约定为「具备任一」，见 7.x
  tripleOnly: boolean;
  depth: InteractionDepth | null;   // 由环形图/堆叠图下钻带入
}

/* ========== 统计结果 ========== */
export interface Overview {
  videoCount: number;
  coinVideos: number;       // 有 coin 且 coin_count>0 的视频数
  tripleVideos: number;
  totalInteractions: number;// like+coin+fav 次数（不含 view）
  uploaderCount: number;
  tagCount: number;
  tripleRate: number;       // tripleVideos / videoCount，0~1
}

export interface TrendPoint {
  key: string;              // 'YYYY-MM-DD' / 'YYYY-Www' / 'YYYY-MM'
  label: string;            // 展示文案
  like: number;
  coin: number;
  fav: number;
  triple: number;           // 在该桶内达成三连的视频数（按 triple_time 归桶）
  startTs: number;          // 桶起始时间戳，用于下钻
  endTs: number;            // 桶结束时间戳
}

export interface TypeSlice {
  key: InteractionDepth;
  name: string;             // '三连' / '仅投币' / '仅收藏' / '仅点赞' / '其他'
  value: number;            // 视频数
}

export interface TagDatum {
  tagId: number;
  name: string;
  category: string;
  value: number;            // 关联视频数
  triple: number;           // 其中三连视频数
}

export interface UploaderDatum {
  mid: number;
  name: string;
  face: string;
  videoCount: number;
  value: number;            // 互动次数（排序指标）
  triple: number;           // 三连视频数
}

export interface StackDatum {
  tag: string;
  tagId: number;
  triple: number;
  coin_only: number;
  fav_only: number;
  like_only: number;
  other: number;
  total: number;
}

export interface RadarDatum {
  category: string;         // 标签大类
  value: number;            // 归一化 0~100 的偏好强度
}

export interface HeatmapDatum {
  tag: string;
  tagId: number;
  period: string;           // 'YYYY-MM'
  value: number;            // 该月该标签的三连视频数
}

/* ========== 导入管线 ========== */
export interface ImportIssue {
  row: number;              // 从 1 开始的行号/数组下标
  field: string;
  message: string;
}

export type ImportFormat = 'json' | 'csv';

/** 归一化中间结构：所有派生字段在进入此结构前均为空 */
export interface RawImportData {
  videos: Video[];
  uploaders: Uploader[];
  tags: Tag[];
  interactions: Array<Omit<Interaction, 'is_triple' | 'triple_time'>>;
}

export interface ImportPreview {
  format: ImportFormat;
  validCount: number;
  invalidCount: number;
  issues: ImportIssue[];
  raw: RawImportData;
}

export interface MergeResult {
  dataset: Dataset;         // 已完成去重合并 + 三连重算
  added: number;
  updated: number;
  skipped: number;
}
```

### 3.2 核心工具函数签名

#### `src/lib/demoData.ts`
```ts
/** 固定种子生成演示数据；相同 seed 结果完全一致 */
export function generateDemoDataset(seed?: number): Dataset;  // 默认 seed = 20240601
```
- 生成 50 个视频、12 个 UP主、约 22 个标签（6 个大类）、约 150 条互动。
- 互动组合分布：约 40% 三连、25% 仅投币、15% 仅点赞、10% 仅收藏、10% 混合缺失；`action_time` 落在 `pubdate` 之后并横跨近 6 个月。
- 所有互动 `source='demo'`，`snapshot_ts` = `action_time + 86400`，`coin_count ∈ {1,2}`。

#### `src/lib/storage.ts`
```ts
const STORAGE_KEY = 'bili_insight_dataset_v1';
export function loadDataset(): Dataset | null;
export function saveDataset(dataset: Dataset): void;         // 写入前调用 recomputeTriples
export function clearDataset(): void;                        // 清空 localStorage 对应键
export function ensureDataset(): Dataset;                    // 空 → 生成并持久化演示数据
export function downloadBackup(dataset: Dataset): void;      // 触发浏览器下载 JSON 备份
```

#### `src/lib/import.ts`
```ts
/** 读取 File 文本并按扩展名分派；JSON 支持完整 Dataset 或 RawImportData；
 *  CSV 约定：表头必须含 kind 列，取值 video|uploader|tag|like|coin|fav */
export function parseImportFile(file: File): Promise<ImportPreview>;

/** 逐字段校验：bvid 非空、type 合法、action_time 为正整数秒、coin>0 时 coin_count∈{1,2} 等 */
export function validateRaw(raw: RawImportData, format: ImportFormat): ImportPreview;

/** 唯一键 key = `${bvid}|${type}|${action_time}`；同 key 比较 snapshot_ts，新者覆盖，
 *  相等或更旧则跳过；videos/uploaders/tags 按主键去重合并且新数据覆盖；最后 recomputeTriples */
export function mergeDataset(current: Dataset, incoming: RawImportData): MergeResult;
```

#### `src/lib/analytics.ts`
```ts
/** 按 bvid 分组重算三连派生字段，返回全新数组（不改入参） */
export function recomputeTriples(interactions: Interaction[]): Interaction[];

/** 判定单个视频互动深度（互斥，优先级 triple > coin_only > fav_only > like_only > other） */
export function resolveDepth(v: VideoVM): InteractionDepth;

/** 把 Dataset 聚合为 VideoVM[]（含 uploader/tags/interactions/depth/triple 等） */
export function buildVideoViewModels(dataset: Dataset): VideoVM[];

export function computeOverview(videos: VideoVM[]): Overview;
export function computeTrend(interactions: Interaction[], granularity: Granularity): TrendPoint[];
export function computeTypeDistribution(videos: VideoVM[]): TypeSlice[];
export function computeTagDistribution(videos: VideoVM[], dataset: Dataset): TagDatum[];
export function computeUploaderRanking(videos: VideoVM[], dataset: Dataset, limit?: number): UploaderDatum[]; // limit 默认 10
export function computeTagTypeStacked(videos: VideoVM[], dataset: Dataset, limit?: number): StackDatum[];      // limit 默认 8
export function computeRadar(videos: VideoVM[], dataset: Dataset): RadarDatum[];                              // P2
export function computeTagHeatmap(videos: VideoVM[], dataset: Dataset, months?: number): HeatmapDatum[];      // P2，默认 6

/** 自动洞察文案，例如「你最常三连的领域是知识，占比 32%」 */
export function buildInsight(kind: 'overview' | 'trend' | 'type' | 'tag' | 'uploader' | 'stacked', data: unknown): string;
```

#### `src/lib/filter.ts`
```ts
export function createEmptyFilters(): FilterState;
export function applyFilters(videos: VideoVM[], filters: FilterState): VideoVM[];
export function filtersToQuery(filters: FilterState): string;        // 返回 URLSearchParams 字符串
export function queryToFilters(searchParams: URLSearchParams): FilterState;
/** 快捷构造：图表下钻用 */
export function buildDrillFilters(patch: Partial<FilterState>): FilterState;
/** 格式化工具 */
export function formatDate(ts: number, pattern?: string): string;    // 默认 'YYYY-MM-DD HH:mm'
export function formatNumber(n: number): string;                     // 千分位
```

#### `src/store/DataContext.tsx`
```ts
interface DataContextValue {
  dataset: Dataset;
  videoVMs: VideoVM[];              // useMemo(buildVideoViewModels)
  overview: Overview;               // useMemo
  themeMode: ThemeMode;
  importData(preview: ImportPreview): MergeResult;   // 合并→重算→持久化→dispatch
  resetToDemo(): void;              // 重新载入演示数据
  clearAll(): void;                 // 清空数据（demoDismissed=true，不再自动回填）
  toggleTheme(): void;
}
export function DataProvider({ children }: { children: ReactNode }): JSX.Element;
export function useData(): DataContextValue;
```

### 3.3 关键算法约定（伪代码）

**三连重算 `recomputeTriples`**
```
groups = groupBy(interactions, bvid)
for each group:
  hasLike = any(type=='like')
  hasCoin = any(type=='coin' && coin_count>0)
  hasFav  = any(type=='fav')
  isTriple = hasLike && hasCoin && hasFav
  tripleTime = isTriple ? max(action_time of records where type in {like,coin,fav} and (type!='coin' || coin_count>0)) : 0
  for each record in group: record.is_triple = isTriple; record.triple_time = tripleTime
return flat(groups)   // 保持原顺序
```

**去重唯一键**：`key = bvid + '|' + type + '|' + action_time`；冲突时 `snapshot_ts` 大者胜。

**趋势分桶**：按 `action_time` 归入 day/week/month 桶；like/coin/fav 线统计各桶内对应类型次数（不含 view）；三连线对每个 `is_triple` 视频按其 `triple_time` 所在桶 +1（保证同一视频只计一次）；桶按时间升序并补齐中间空桶。

**互动深度（互斥）**：`triple → coin_only → fav_only → like_only → other`，每个视频只归一类，保证环形图与堆叠图总和 = 视频总数。

**下钻 query 参数**：`q`（关键词）、`uploader`（mid）、`tag`（tagId）、`type`（逗号分隔 like,coin,fav）、`triple`（1/0）、`depth`（InteractionDepth）、`from`/`to`（秒级时间戳）。`filtersToQuery` 只序列化非空字段；`queryToFilters` 做数值安全解析。

> 类图见 `docs/class-diagram.mermaid`；时序图见 `docs/sequence-diagram.mermaid`。

---

## 四、程序调用流程

### 4.1 主链路时序图（导入 → 解析 → 去重 → 三连 → 聚合 → 渲染）

```mermaid
sequenceDiagram
    participant U as 用户
    participant IP as ImportPage
    participant IM as lib/import.ts
    participant AN as lib/analytics.ts
    participant CT as store/DataContext
    participant ST as lib/storage.ts
    participant VP as VideosPage
    participant AP as AnalyticsPage
    participant CH as components/charts.tsx

    U->>IP: 选择 JSON/CSV 文件
    IP->>IM: parseImportFile(file)
    IM->>IM: validateRaw() 逐字段校验 → ImportPreview(issues)
    IM->>IM: mergeDataset(current, raw) 按唯一键去重合并
    IM->>AN: recomputeTriples(merged.interactions)
    AN-->>IM: 回填 is_triple / triple_time
    IM-->>IP: MergeResult(added/updated/skipped, dataset)
    U->>IP: 确认入库
    IP->>CT: importData(preview)
    CT->>AN: recomputeTriples + buildVideoViewModels
    AN-->>CT: Dataset + VideoVM[]
    CT->>ST: saveDataset(dataset) → localStorage
    CT-->>VP: 状态更新，列表自动刷新
    U->>AP: 进入统计分析页
    AP->>AN: computeOverview / computeTrend / computeTypeDistribution / ...
    AN-->>AP: 统计结果 + buildInsight 文案
    AP->>CH: 传入图表数据渲染
    CH-->>U: 展示图表（悬停明细 / 点击下钻）
    U->>VP: 跳转 /#/videos?q=..&tag=..&triple=1
    VP->>VP: queryToFilters → applyFilters → 分页渲染
```

### 4.2 首次加载与演示数据流程

```mermaid
flowchart TD
    A[App 启动 / DataProvider 挂载] --> B[storage.loadDataset()]
    B --> C{localStorage 有数据?}
    C -->|是| D[recomputeTriples 重算派生字段]
    C -->|否| E[demoData.generateDemoDataset(seed=20240601)]
    E --> F[storage.saveDataset: meta.isDemo=true]
    F --> D
    D --> G[buildVideoViewModels → VideoVM[]]
    G --> H[useMemo 计算 Overview 与统计]
    H --> I[各页面消费 useData()]
    I --> J[顶部导航显示「演示数据」Chip 提示]
```

### 4.3 图表下钻流程

```mermaid
flowchart LR
    A[图表点击: 某标签/UP主/时间桶/互动深度] --> B[组装 Partial FilterState]
    B --> C[filtersToQuery 序列化]
    C --> D[navigate /#/videos?参数]
    D --> E[VideosPage useSearchParams]
    E --> F[queryToFilters 反序列化]
    F --> G[applyFilters → 分页 → 视频列表]
    G --> H[顶部展示当前筛选条件摘要 + 清除按钮]
```

---

## 五、任务列表（按依赖顺序，共 5 个任务）

> 工程师按 T01 → T02 → T03 顺序实施；T04 与 T05 在 T03 完成后可并行。每个任务内的文件建议一次性写完并自测。

### T01 — 项目基础设施与全局骨架

- **优先级**：P0
- **依赖**：无
- **源文件（13）**：
  - 配置：`package.json`、`vite.config.ts`、`tsconfig.json`、`tsconfig.node.json`、`tailwind.config.js`、`postcss.config.js`、`index.html`、`.gitignore`
  - 入口：`src/main.tsx`、`src/App.tsx`、`src/theme.ts`、`src/index.css`
  - 类型：`src/types/index.ts`
- **要点**：
  - 配置 `@/` → `src/` 别名；Tailwind 扫描 `index.html` 与 `src/**/*.{ts,tsx}`。
  - `theme.ts` 注册 `primary.main='#FB7299'`、secondary B站蓝 `#00AEEC`，导出 `CHART_COLORS`（like 粉 / coin 橙 `#F5A623` / fav 蓝 `#00AEEC` / triple 紫 `#8B5CF6`），并定义 `buildTheme(mode)`。
  - `App.tsx` 定义全部 Hash 路由骨架（先用占位页面组件或简单 div 占位，T03~T05 再替换）。
  - `types/index.ts` 按 3.1 全文落地。
- **验收**：`npm install && npm run dev` 可启动；`npm run typecheck` 无错误；路由切换不报错。

### T02 — 数据层、演示数据与全局状态

- **优先级**：P0
- **依赖**：T01
- **源文件（6）**：`src/lib/demoData.ts`、`src/lib/storage.ts`、`src/lib/import.ts`、`src/lib/analytics.ts`、`src/lib/filter.ts`、`src/store/DataContext.tsx`
- **要点**：
  - 演示数据用固定种子生成，字段严格符合 3.1；50 视频 / 12 UP主 / ~22 标签 / ~150 互动，覆盖三连等全部组合，时间跨 6 个月。
  - `storage.ts` 封装全部 `localStorage` 读写；写入前重算三连；序列化超过 4MB 时 `console.warn` 提示。
  - `DataContext` 首次挂载调用 `ensureDataset()`；`importData` 完成合并+重算+持久化；派生数据全部 `useMemo`。
  - 所有 `lib` 函数保持纯函数（storage 除外），便于后续 QA 验证。
- **验收**：首启自动出现 50 个视频；对同一视频三类互动齐全时 `is_triple=true` 且 `triple_time` 为三者最晚；重复导入同一文件条数不增长；`clearAll()` 后刷新不再回填演示数据。

### T03 — 布局、概览、视频卡片/筛选与导入向导（P0 核心浏览链路）

- **优先级**：P0
- **依赖**：T01、T02
- **源文件（6）**：`src/components/Layout.tsx`、`src/components/OverviewCards.tsx`、`src/components/VideoCard.tsx`、`src/components/FilterPanel.tsx`、`src/pages/VideosPage.tsx`、`src/pages/ImportPage.tsx`
- **要点**：
  - `Layout` 顶部导航固定：视频库 / 统计分析 / 标签 / UP主 / 设置 + 「导入数据」按钮 + 数据量/最近导入时间 + 演示数据 Chip + 主题切换；用 `<Outlet/>`。
  - `VideosPage` 用 `useSearchParams` 读取下钻条件，`FilterPanel` 为受控组件，筛选结果每页 24 条分页；卡片/表格切换；顶部放 `OverviewCards`。
  - `ImportPage` 三步向导（选择文件 → 校验预览表格 → 去重合并确认），展示新增/更新/跳过与错误行；确认后调用 `importData` 并跳 `/#/videos`。
  - `VideoCard` 封面用确定性渐变 + `<img onError>` 容错，三连视频右上角高亮 Chip。
- **验收**：P0-1~P0-6 全部可操作；组合筛选 < 1s；导入页可看到校验结果与去重统计。

### T04 — 图表组件、统计分析页与视频详情页

- **优先级**：P1
- **依赖**：T01、T02、T03（复用 `OverviewCards`/`Layout`）
- **源文件（3）**：`src/components/charts.tsx`、`src/pages/AnalyticsPage.tsx`、`src/pages/VideoDetailPage.tsx`
- **要点**：
  - `charts.tsx` 导出趋势折线、类型环形、标签分布、UP主排行、标签×深度堆叠柱（P2 雷达/热力一并实现或留开关）；每个图表用统一 `ChartCard` 内嵌标题 + `buildInsight` 文案 + `onClick` 下钻。
  - 趋势页提供日/周/月粒度切换；所有 `onClick` 调用 `buildDrillFilters` → `filtersToQuery` → `navigate('/#/videos?...')`。
  - `VideoDetailPage` 用 `useParams` 取 bvid，从 `videoVMs` 找视图模型，展示互动时间线（按时间升序）、标签 Chip、UP主、三连达成时间、「去 B站观看」外链。
- **验收**：6 类图表正确渲染且每个可点击下钻到对应筛选列表；详情页时间线与三连时间正确。

### T05 — 标签页、UP主页、设置页与全局联调收尾

- **优先级**：P1
- **依赖**：T01、T02、T03（与 T04 可并行）
- **源文件（3）**：`src/pages/TagsPage.tsx`、`src/pages/UploadersPage.tsx`、`src/pages/SettingsPage.tsx`
- **要点**：
  - `TagsPage` 标签云/列表 + 视频数与三连数，点击下钻；`UploadersPage` 排行表 + 点击下钻。
  - `SettingsPage`：Cookie API **仅 UI 占位卡片**（说明方案/风险/操作路径，明确「本版本未启用」），数据源管理（当前条数/来源分布/最近导入时间）、备份导出、清空数据、重置演示数据、暗色主题开关。
  - 全局联调：统一空状态文案、暗色主题对比度、响应式布局、路由全链路走查。
- **验收**：全部页面可达；下钻链路闭环；清空/重置/备份导出可用；暗色主题整体可用；无 console 报错。

### 5.6 任务依赖图

```mermaid
graph LR
    T01[T01 基础设施与类型] --> T02[T02 数据层与演示数据]
    T02 --> T03[T03 布局/列表/导入 P0]
    T03 --> T04[T04 图表/统计/详情 P1]
    T03 --> T05[T05 标签/UP主/设置 P1]
    T02 -.派生数据.-> T04
    T02 -.派生数据.-> T05
```

---

## 六、依赖包列表（`package.json` 建议）

```json
{
  "name": "bili_interaction_insight",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "react-router-dom": "^6.28.0",
    "@mui/material": "^5.16.7",
    "@mui/icons-material": "^5.16.7",
    "@emotion/react": "^11.13.3",
    "@emotion/styled": "^11.13.0",
    "recharts": "^2.13.0",
    "papaparse": "^5.4.1",
    "dayjs": "^1.11.13"
  },
  "devDependencies": {
    "typescript": "^5.6.3",
    "vite": "^5.4.10",
    "@vitejs/plugin-react": "^4.3.3",
    "tailwindcss": "^3.4.14",
    "postcss": "^8.4.47",
    "autoprefixer": "^10.4.20",
    "@types/react": "^18.3.12",
    "@types/react-dom": "^18.3.1",
    "@types/papaparse": "^5.3.15"
  }
}
```

> 备注：`typescript` 用 `^5.6` 稳定版；Tailwind 固定 v3 线（v4 配置方式不兼容本方案）；Recharts 用 2.x 稳定线。

---

## 七、共享约定（跨文件，工程师必须遵守）

1. **状态与数据流**：唯一数据源是 `DataContext.dataset`；组件**不得**直接读写 `localStorage`，一律经 `lib/storage.ts` 或 `useData()` 动作。派生数据只通过 `useMemo` 计算，不落盘。
2. **时间戳统一为秒级整数**（与 PRD 一致）；展示时用 `dayjs.unix(ts).format('YYYY-MM-DD HH:mm')`。所有实体时间字段均秒级。
3. **颜色映射**（统一从 `theme.ts` 的 `CHART_COLORS` 引用）：like `#FB7299`、coin `#F5A623`、fav `#00AEEC`、triple `#8B5CF6`；主色 `#FB7299`，暗色背景 `#121212` 系。
4. **组件命名**：页面组件 `XxxPage`（默认导出，便于按需加载）；通用组件与图表组件 `PascalCase` 具名导出；工具函数 `camelCase` 具名导出；hooks 以 `use` 开头；类型 `PascalCase`。
5. **路由与下钻**：统一 `HashRouter`；页面路径 `/import` `/videos` `/videos/:bvid` `/analytics` `/tags` `/uploaders` `/settings`；query 参数名严格按 3.3 约定，下钻只传非空字段。
6. **筛选语义**：`types` 多选为「具备任一」（OR）；`tripleOnly` 与 `depth` 为附加 AND 条件；各维度之间为 AND；关键词匹配标题与 bvid（忽略大小写）。
7. **三连口径**：`triple_time` 取三类互动中最晚 `action_time`；三连达成在趋势图中按 `triple_time` 归桶、每视频仅计一次。
8. **互动总次数口径**：概览卡与趋势图**不含 `view`**；`view` 仅在详情页时间线作为辅助记录展示。
9. **演示数据标识**：`Dataset.meta.isDemo=true` 时，Layout 固定显示「演示数据」Chip 与「导入真实数据后将替换」提示；真实导入置 `false`。
10. **失效视频**：`invalid=true` 保留展示并标注「已失效」，不删除。
11. **错误处理**：导入校验错误收集进 `ImportPreview.issues` 展示给用户，不抛异常中断整体流程；空数据各页面显示中文空状态与「去导入」引导。
12. **文案语言**：全部 UI 文案、洞察文案、错误提示均中文；洞察文案示例：「你最常三连的领域是知识，占比 32%」「你的互动高峰集中在 2024 年 3 月」。
13. **封面策略**：`VideoCard` 用 bvid 哈希生成确定性渐变背景，`<img src={cover} onError={隐藏}>` 叠加其上，离线也能正常展示。

---

## 八、需求覆盖矩阵（PRD → 任务）

| 需求 | 优先级 | 落地任务 |
|---|---|---|
| P0-1 本地导入（校验/预览/去重） | P0 | T02（管线）+ T03（向导 UI） |
| P0-2 本地存储（清空/备份） | P0 | T02 + T05（设置页入口） |
| P0-3 视频列表（卡片/表格/分页） | P0 | T03 |
| P0-4 组合搜索筛选 | P0 | T02（filter）+ T03（面板） |
| P0-5 三连判定与标记 | P0 | T02（重算）+ T03（标记） |
| P0-6 核心指标概览卡 | P0 | T03（组件）+ T04（分析页复用） |
| P1-1 标签分类浏览 | P1 | T05 |
| P1-2 三维统计 | P1 | T02 + T04 |
| P1-3 图表分析 + 下钻 | P1 | T04（+ T02 聚合） |
| P1-4 Cookie API 补充采集 | P1 | **本次裁剪**：T05 仅 UI 占位说明 |
| P1-5 视频详情视图 | P1 | T04 |
| P1-6 数据备份导出 | P1 | T02 + T05 |
| P2-1 兴趣偏好雷达图 | P2 | T04（可选实现） |
| P2-2 标签×时间热力图 | P2 | T04（可选实现） |
| P2-5 暗色主题 | P2 | T01（主题）+ T03/T05（切换入口） |

---

## 九、待明确事项与假设

1. **存储容量**：`localStorage` 通常 5~10MB，万条互动 JSON 约 3~6MB 可能触顶。本版采用 4MB 预警提示；若用户实际数据量超阈值，后续可将 `lib/storage.ts` 平滑替换为 IndexedDB（接口已隔离，改动局限于该文件）。
2. **演示数据重置语义**：「清空数据」后 `demoDismissed=true`，刷新不再自动回填演示数据；「重置演示数据」主动恢复。若主理人希望清空后立即回填演示数据，可调整 `ensureDataset` 判定。
3. **`mid`/`id` 的 int64**：JS `number` 在 2^53 内安全，B站 mid 实际远小于该值，故统一用 `number`；如需超大整数再改字符串。
4. **多账号隔离**：本版不支持，数据为单一台账；后续可在 `Dataset.meta` 增加 `accountId` 扩展。
5. **CSV 表格式**：约定单 CSV 文件含 `kind` 列区分实体类型（见 3.2）。若用户实际扩展导出为多文件，需在 `parseImportFile` 增加多文件入口（当前 UI 按单文件设计）。
6. **报告导出（P2-4）、浏览器扩展引导（P2-6）**：本版不做；扩展引导仅以文字说明形式放在导入页与设置页。
7. **Cookie API**：再次确认——仅 UI 占位说明，无任何真实请求代码，避免风控与账号安全风险。

---

> 配套图文件：`docs/class-diagram.mermaid`、`docs/sequence-diagram.mermaid`（内容与本文第三、四章一致）。
