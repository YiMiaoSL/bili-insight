/* ========== 基础枚举 ========== */

/** 行为类型：只保留真正能稳定获取的两类——观看历史与收藏。 */
export type RecordType = 'view' | 'fav';
export type RecordSource = 'import' | 'api' | 'console' | 'demo';
/** 视频状态：已收藏 / 仅观看 / 未记录。 */
export type VideoStatus = 'favorited' | 'watched' | 'unwatched';
export type Granularity = 'day' | 'week' | 'month';
export type ThemeMode = 'light' | 'dark';

/* ========== 核心实体 ========== */

export interface Uploader {
  mid: number;
  name: string;
  face: string;
}

export interface Tag {
  id: number;
  name: string;
  category: string;
}

/** 收藏夹（来自 /x/v3/fav/folder/created/list-all）。 */
export interface FavoriteFolder {
  id: number;
  name: string;
  total: number;
}

export interface Video {
  bvid: string;
  aid: number;
  title: string;
  cover: string;
  duration: number;
  pubdate: number;
  uploader_mid: number;
  /** 分区名（B站 API 的 tname），作为主要分类维度，解决标签难以批量获取的问题。 */
  tname: string;
  /** 可选标签 id，导入数据若携带则用，否则以 tname 分类。 */
  tag_ids: number[];
  invalid: boolean;
}

/** 观看历史记录（来自 /x/web-interface/history/cursor）。 */
export interface ViewRecord {
  id: number;
  bvid: string;
  view_time: number;
  /** 观看进度 0~100，B站 history 的 progress 字段。 */
  progress: number;
  /** 观看来源设备，如「手机端」「网页端」。 */
  device: string;
  source: RecordSource;
  snapshot_ts: number;
}

/** 收藏记录（来自 /x/v3/fav/resource/list）。 */
export interface FavoriteRecord {
  id: number;
  bvid: string;
  fav_time: number;
  folder_id: number;
  source: RecordSource;
  snapshot_ts: number;
}

/* ========== 数据集与元信息 ========== */

export interface DatasetMeta {
  isDemo: boolean;
  demoDismissed: boolean;
  importedAt: number | null;
  version: number;
}

export interface Dataset {
  meta: DatasetMeta;
  uploaders: Uploader[];
  tags: Tag[];
  folders: FavoriteFolder[];
  videos: Video[];
  views: ViewRecord[];
  favorites: FavoriteRecord[];
}

/* ========== UI 视图模型 ========== */

export interface VideoVM extends Video {
  uploader: Uploader | null;
  tags: Tag[];
  folder: FavoriteFolder | null;
  viewCount: number;
  lastViewTime: number;
  maxProgress: number;
  avgProgress: number;
  favTime: number;
  folderId: number;
  status: VideoStatus;
  /** 最近一次行为时间（收藏时间或观看时间取较大）。 */
  lastActionTime: number;
}

/* ========== 筛选与下钻 ========== */

export interface TimeRange {
  from: number;
  to: number;
}

export interface FilterState {
  keyword: string;
  uploaderMid: number | null;
  tagId: number | null;
  /** 分区（tname）筛选，作为 tag 的补充维度。 */
  tname: string;
  folderId: number | null;
  timeRange: TimeRange | null;
  types: RecordType[];
  status: VideoStatus | null;
  /** 最低观看进度（0~100）。 */
  minProgress: number;
}

/* ========== 统计结果 ========== */

export interface Overview {
  videoCount: number;
  viewCount: number;
  favCount: number;
  favVideoCount: number;
  uploaderCount: number;
  tagCount: number;
  folderCount: number;
  /** 收藏率 = 已收藏视频 / 全部视频。 */
  favRate: number;
  /** 平均观看进度 0~100。 */
  avgProgress: number;
}

export interface TrendPoint {
  key: string;
  label: string;
  startTs: number;
  endTs: number;
  view: number;
  fav: number;
}

/** 观看时段分布（0~23 点）。 */
export interface HourDatum {
  hour: number;
  label: string;
  view: number;
  fav: number;
}

/** 观看完成度分布（互斥分桶）。 */
export interface ProgressSlice {
  key: string;
  name: string;
  value: number;
}

export interface TnameDatum {
  tname: string;
  value: number;
  fav: number;
  views: number;
}

export interface TagDatum {
  tagId: number;
  name: string;
  category: string;
  value: number;
  fav: number;
}

export interface UploaderDatum {
  mid: number;
  name: string;
  face: string;
  videoCount: number;
  views: number;
  favs: number;
  value: number;
}

export interface FolderDatum {
  folderId: number;
  name: string;
  value: number;
}

export interface RadarDatum {
  category: string;
  value: number;
}

export interface HeatmapDatum {
  tname: string;
  period: string;
  value: number;
}

/* ========== 导入 / 采集管线 ========== */

export interface ImportIssue {
  row: number;
  field: string;
  message: string;
}

export type ImportFormat = 'json' | 'csv';

export interface RawImportData {
  videos: Video[];
  uploaders: Uploader[];
  tags: Tag[];
  folders: FavoriteFolder[];
  views: Array<Omit<ViewRecord, 'id'>>;
  favorites: Array<Omit<FavoriteRecord, 'id'>>;
}

export interface ImportPreview {
  format: ImportFormat;
  validCount: number;
  invalidCount: number;
  issues: ImportIssue[];
  raw: RawImportData;
}

export interface MergeResult {
  dataset: Dataset;
  added: number;
  updated: number;
  skipped: number;
}

/* ========== 展示辅助 ========== */

export const RECORD_TYPE_LABEL: Record<RecordType, string> = {
  view: '观看',
  fav: '收藏',
};

export const STATUS_LABEL: Record<VideoStatus, string> = {
  favorited: '已收藏',
  watched: '已观看',
  unwatched: '未记录',
};

export const GRANULARITY_LABEL: Record<Granularity, string> = {
  day: '按日',
  week: '按周',
  month: '按月',
};

/** 观看完成度分桶。 */
export const PROGRESS_BUCKETS: Array<{ key: string; name: string; min: number; max: number }> = [
  { key: 'watched', name: '看完（≥90%）', min: 90, max: 101 },
  { key: 'most', name: '大部分（60~89%）', min: 60, max: 90 },
  { key: 'half', name: '约一半（30~59%）', min: 30, max: 60 },
  { key: 'little', name: '浅尝（<30%）', min: 0, max: 30 },
];

/** 下钻 query 参数白名单。 */
export const DRILL_QUERY_KEYS = [
  'q',
  'uploader',
  'tag',
  'tname',
  'folder',
  'type',
  'status',
  'progress',
  'from',
  'to',
] as const;
export type DrillQueryKey = (typeof DRILL_QUERY_KEYS)[number];
