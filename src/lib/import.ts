import Papa from 'papaparse';
import type {
  Dataset,
  FavoriteFolder,
  FavoriteRecord,
  ImportFormat,
  ImportIssue,
  ImportPreview,
  MergeResult,
  RawImportData,
  RecordSource,
  Tag,
  Uploader,
  Video,
  ViewRecord,
} from '../types';

function emptyRaw(): RawImportData {
  return { videos: [], uploaders: [], tags: [], folders: [], views: [], favorites: [] };
}

function toPositiveInt(value: unknown, fallback = 0): number {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : fallback;
}

function toInt(value: unknown, fallback = 0): number {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? Math.floor(num) : fallback;
}

function toText(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return fallback;
}

function toBool(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  return ['1', 'true', 'yes', '是'].includes(toText(value).toLowerCase());
}

function toSource(value: unknown): RecordSource {
  const text = toText(value);
  return text === 'api' || text === 'console' || text === 'demo' ? text : 'import';
}

function parseTagIds(value: unknown): number[] {
  const source = Array.isArray(value) ? value : toText(value).split(/[,，;；|]/);
  const result: number[] = [];
  for (const item of source) {
    const id = toPositiveInt(item, 0);
    if (id > 0 && !result.includes(id)) result.push(id);
  }
  return result;
}

function report(issues: ImportIssue[], row: number, field: string, message: string): void {
  issues.push({ row, field, message });
}

function parseVideoRow(row: Record<string, unknown>, rowNo: number, issues: ImportIssue[]): Video | null {
  const bvid = toText(row.bvid ?? row.bv_id);
  if (!bvid) {
    report(issues, rowNo, 'bvid', 'BV 号不能为空，该行已跳过');
    return null;
  }
  return {
    bvid,
    aid: toInt(row.aid, 0),
    title: toText(row.title, bvid) || bvid,
    cover: toText(row.cover),
    duration: Math.max(0, toInt(row.duration, 0)),
    pubdate: toPositiveInt(row.pubdate ?? row.ctime, 0),
    uploader_mid: toPositiveInt(row.uploader_mid ?? row.mid, 0),
    tname: toText(row.tname ?? row.category),
    tag_ids: parseTagIds(row.tag_ids),
    invalid: toBool(row.invalid),
  };
}

function parseUploaderRow(row: Record<string, unknown>, rowNo: number, issues: ImportIssue[]): Uploader | null {
  const mid = toPositiveInt(row.mid ?? row.uploader_mid, 0);
  if (mid <= 0) {
    report(issues, rowNo, 'mid', 'UP 主 mid 必须为正整数，该行已跳过');
    return null;
  }
  const name = toText(row.name ?? row.uname);
  if (!name) {
    report(issues, rowNo, 'name', 'UP 主昵称不能为空，该行已跳过');
    return null;
  }
  return { mid, name, face: toText(row.face) };
}

function parseTagRow(row: Record<string, unknown>, rowNo: number, issues: ImportIssue[]): Tag | null {
  const id = toPositiveInt(row.id ?? row.tag_id, 0);
  if (id <= 0) {
    report(issues, rowNo, 'id', '标签 id 必须为正整数，该行已跳过');
    return null;
  }
  const name = toText(row.name);
  if (!name) {
    report(issues, rowNo, 'name', '标签名不能为空，该行已跳过');
    return null;
  }
  return { id, name, category: toText(row.category) };
}

function parseFolderRow(row: Record<string, unknown>, rowNo: number, issues: ImportIssue[]): FavoriteFolder | null {
  const id = toPositiveInt(row.id ?? row.folder_id ?? row.media_id, 0);
  if (id <= 0) {
    report(issues, rowNo, 'id', '收藏夹 id 必须为正整数，该行已跳过');
    return null;
  }
  const name = toText(row.name ?? row.title, `收藏夹 ${id}`);
  return { id, name, total: toInt(row.total ?? row.count, 0) };
}

function parseViewRow(row: Record<string, unknown>, rowNo: number, issues: ImportIssue[]): Omit<ViewRecord, 'id'> | null {
  const bvid = toText(row.bvid ?? row.bv_id);
  if (!bvid) {
    report(issues, rowNo, 'bvid', 'BV 号不能为空，该行已跳过');
    return null;
  }
  const viewTime = toPositiveInt(row.view_time ?? row.action_time ?? row.fav_time ?? row.date, 0);
  if (viewTime <= 0) {
    report(issues, rowNo, 'view_time', '观看时间必须为正整数秒，该行已跳过');
    return null;
  }
  return {
    bvid,
    view_time: viewTime,
    progress: Math.min(100, Math.max(0, toInt(row.progress, 0))),
    device: toText(row.device, '未知设备'),
    source: toSource(row.source),
    snapshot_ts: toPositiveInt(row.snapshot_ts, viewTime),
  };
}

function parseFavRow(row: Record<string, unknown>, rowNo: number, issues: ImportIssue[]): Omit<FavoriteRecord, 'id'> | null {
  const bvid = toText(row.bvid ?? row.bv_id);
  if (!bvid) {
    report(issues, rowNo, 'bvid', 'BV 号不能为空，该行已跳过');
    return null;
  }
  const favTime = toPositiveInt(row.fav_time ?? row.action_time ?? row.date, 0);
  if (favTime <= 0) {
    report(issues, rowNo, 'fav_time', '收藏时间必须为正整数秒，该行已跳过');
    return null;
  }
  return {
    bvid,
    fav_time: favTime,
    folder_id: toPositiveInt(row.folder_id ?? row.media_id, 1),
    source: toSource(row.source),
    snapshot_ts: toPositiveInt(row.snapshot_ts, favTime),
  };
}

function normalizeJson(value: unknown, issues: ImportIssue[]): RawImportData {
  const raw = emptyRaw();
  if (!value || typeof value !== 'object') {
    report(issues, 0, '文件', 'JSON 根节点必须是对象');
    return raw;
  }
  const obj = value as Record<string, unknown>;
  const asRows = (key: string): Record<string, unknown>[] =>
    Array.isArray(obj[key]) ? (obj[key] as Record<string, unknown>[]) : [];

  asRows('uploaders').forEach((row, index) => {
    const parsed = parseUploaderRow(row, index + 1, issues);
    if (parsed) raw.uploaders.push(parsed);
  });
  asRows('tags').forEach((row, index) => {
    const parsed = parseTagRow(row, index + 1, issues);
    if (parsed) raw.tags.push(parsed);
  });
  asRows('folders').forEach((row, index) => {
    const parsed = parseFolderRow(row, index + 1, issues);
    if (parsed) raw.folders.push(parsed);
  });
  asRows('videos').forEach((row, index) => {
    const parsed = parseVideoRow(row, index + 1, issues);
    if (parsed) raw.videos.push(parsed);
  });
  asRows('views').forEach((row, index) => {
    const parsed = parseViewRow(row, index + 1, issues);
    if (parsed) raw.views.push(parsed);
  });
  asRows('favorites').forEach((row, index) => {
    const parsed = parseFavRow(row, index + 1, issues);
    if (parsed) raw.favorites.push(parsed);
  });

  // 兼容旧版「history / like / coin」字段名，映射为 view。
  asRows('history').forEach((row, index) => {
    const parsed = parseViewRow(row, index + 1, issues);
    if (parsed) raw.views.push(parsed);
  });

  return raw;
}

function normalizeCsv(text: string, issues: ImportIssue[]): RawImportData {
  const raw = emptyRaw();
  const parsed = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (header: string) => header.trim(),
  });
  if (!parsed.meta.fields || !parsed.meta.fields.includes('kind')) {
    report(issues, 0, 'kind', 'CSV 表头必须包含 kind 列（video/uploader/tag/folder/view/fav）');
    return raw;
  }
  parsed.data.forEach((row, index) => {
    const kind = toText(row.kind).toLowerCase();
    const rowNo = index + 1;
    if (kind === 'video') {
      const video = parseVideoRow(row as Record<string, unknown>, rowNo, issues);
      if (video) raw.videos.push(video);
    } else if (kind === 'uploader') {
      const uploader = parseUploaderRow(row as Record<string, unknown>, rowNo, issues);
      if (uploader) raw.uploaders.push(uploader);
    } else if (kind === 'tag') {
      const tag = parseTagRow(row as Record<string, unknown>, rowNo, issues);
      if (tag) raw.tags.push(tag);
    } else if (kind === 'folder') {
      const folder = parseFolderRow(row as Record<string, unknown>, rowNo, issues);
      if (folder) raw.folders.push(folder);
    } else if (kind === 'view' || kind === 'history') {
      const view = parseViewRow(row as Record<string, unknown>, rowNo, issues);
      if (view) raw.views.push(view);
    } else if (kind === 'fav') {
      const fav = parseFavRow(row as Record<string, unknown>, rowNo, issues);
      if (fav) raw.favorites.push(fav);
    } else {
      report(issues, rowNo, 'kind', `未知的 kind「${kind || '空'}」，该行已跳过`);
    }
  });
  return raw;
}

/** 逐字段校验归一化数据，收集问题但不中断。 */
export function validateRaw(raw: RawImportData, format: ImportFormat): ImportPreview {
  const issues: ImportIssue[] = [];
  raw.videos.forEach((video, index) => {
    if (!video.bvid) report(issues, index + 1, 'bvid', 'BV 号不能为空');
    if (!Number.isInteger(video.pubdate) || video.pubdate < 0) {
      report(issues, index + 1, 'pubdate', '发布时间必须为整数秒');
    }
  });
  raw.views.forEach((item, index) => {
    if (!item.bvid) report(issues, index + 1, 'bvid', 'BV 号不能为空');
    if (!Number.isInteger(item.view_time) || item.view_time <= 0) {
      report(issues, index + 1, 'view_time', '观看时间必须为正整数秒');
    }
  });
  raw.favorites.forEach((item, index) => {
    if (!item.bvid) report(issues, index + 1, 'bvid', 'BV 号不能为空');
    if (!Number.isInteger(item.fav_time) || item.fav_time <= 0) {
      report(issues, index + 1, 'fav_time', '收藏时间必须为正整数秒');
    }
  });
  const validCount =
    raw.videos.length + raw.uploaders.length + raw.tags.length + raw.folders.length + raw.views.length + raw.favorites.length;
  return { format, validCount, invalidCount: issues.length, issues, raw };
}

/** 读取 File 文本并按扩展名分派。 */
export async function parseImportFile(file: File): Promise<ImportPreview> {
  const format: ImportFormat = file.name.toLowerCase().endsWith('.csv') ? 'csv' : 'json';
  const issues: ImportIssue[] = [];
  let text = '';
  try {
    text = await file.text();
  } catch (error) {
    report(issues, 0, '文件', `文件读取失败：${error instanceof Error ? error.message : '未知错误'}`);
    return validateRaw(emptyRaw(), format);
  }
  if (!text.trim()) {
    report(issues, 0, '文件', '文件内容为空');
    return validateRaw(emptyRaw(), format);
  }
  let raw: RawImportData;
  if (format === 'csv') {
    raw = normalizeCsv(text, issues);
  } else {
    try {
      raw = normalizeJson(JSON.parse(text), issues);
    } catch (error) {
      report(issues, 0, '文件', `JSON 解析失败：${error instanceof Error ? error.message : '格式错误'}`);
      raw = emptyRaw();
    }
  }
  const preview = validateRaw(raw, format);
  const mergedIssues = [...issues, ...preview.issues];
  return { ...preview, issues: mergedIssues, invalidCount: mergedIssues.length };
}

function viewKey(bvid: string, viewTime: number): string {
  return `${bvid}|${viewTime}`;
}
function favKey(bvid: string, folderId: number): string {
  return `${bvid}|${folderId}`;
}

/** 空值：'' / 0 / null / undefined / 空数组视为「未提供」。 */
function isBlank(value: unknown): boolean {
  if (value == null || value === '' || value === 0) return true;
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/**
 * 实体字段级互补：以新数据为准整实体覆盖，但新数据中缺失（空）的字段沿用旧数据已有的值。
 * 与采集脚本 addVideo 的策略一致，避免二次采集因风控提前停止、分区未补全而抹掉旧数据已补全的 tname。
 */
function fillMissing<T>(next: T, prev: T): T {
  const out: Record<string, unknown> = { ...(next as Record<string, unknown>) };
  const before = prev as Record<string, unknown>;
  for (const key of Object.keys(before)) {
    if (isBlank(out[key]) && !isBlank(before[key])) out[key] = before[key];
  }
  return out as T;
}

/**
 * 去重合并：
 * - 观看唯一键 bvid|view_time；收藏唯一键 bvid|folder_id。
 * - snapshot_ts 大者胜；实体按主键合并，videos 额外做字段级互补。
 * - 首次真实导入替换内置演示数据。
 */
export function mergeDataset(current: Dataset, incoming: RawImportData): MergeResult {
  const hasRealData =
    incoming.views.some((item) => item.source !== 'demo') || incoming.favorites.some((item) => item.source !== 'demo');
  const replacingDemo = current.meta.isDemo && hasRealData;
  const base: Dataset = replacingDemo
    ? { ...current, uploaders: [], tags: [], folders: [], videos: [], views: [], favorites: [] }
    : current;

  let added = 0;
  let updated = 0;
  let skipped = 0;

  const mergeByKey = <T>(
    items: T[],
    keyFn: (item: T) => string | number,
    existing: T[],
    fill = false,
  ): T[] => {
    const map = new Map<string | number, T>(existing.map((item) => [keyFn(item), item]));
    for (const item of items) {
      const key = keyFn(item);
      const prev = map.get(key);
      if (prev !== undefined) updated += 1;
      else added += 1;
      map.set(key, prev !== undefined && fill ? fillMissing(item, prev) : item);
    }
    return Array.from(map.values());
  };

  const uploaders = mergeByKey(incoming.uploaders, (item) => item.mid, base.uploaders);
  const tags = mergeByKey(incoming.tags, (item) => item.id, base.tags);
  const folders = mergeByKey(incoming.folders, (item) => item.id, base.folders);
  const videos = mergeByKey(incoming.videos, (item) => item.bvid, base.videos, true);

  const viewMap = new Map<string, ViewRecord>();
  let maxViewId = 0;
  for (const item of base.views) {
    viewMap.set(viewKey(item.bvid, item.view_time), item);
    maxViewId = Math.max(maxViewId, item.id);
  }
  for (const item of incoming.views) {
    const key = viewKey(item.bvid, item.view_time);
    const existing = viewMap.get(key);
    if (!existing) {
      maxViewId += 1;
      viewMap.set(key, { ...item, id: maxViewId });
      added += 1;
    } else if (item.snapshot_ts > existing.snapshot_ts) {
      viewMap.set(key, { ...item, id: existing.id });
      updated += 1;
    } else {
      skipped += 1;
    }
  }

  const favMap = new Map<string, FavoriteRecord>();
  let maxFavId = 0;
  for (const item of base.favorites) {
    favMap.set(favKey(item.bvid, item.folder_id), item);
    maxFavId = Math.max(maxFavId, item.id);
  }
  for (const item of incoming.favorites) {
    const key = favKey(item.bvid, item.folder_id);
    const existing = favMap.get(key);
    if (!existing) {
      maxFavId += 1;
      favMap.set(key, { ...item, id: maxFavId });
      added += 1;
    } else if (item.snapshot_ts > existing.snapshot_ts) {
      favMap.set(key, { ...item, id: existing.id });
      updated += 1;
    } else {
      skipped += 1;
    }
  }

  const allSources = [...incoming.views, ...incoming.favorites].map((item) => item.source);
  const dataset: Dataset = {
    meta: {
      isDemo: allSources.length > 0 ? allSources.every((source) => source === 'demo') : base.meta.isDemo,
      demoDismissed: true,
      importedAt: Math.floor(Date.now() / 1000),
      version: 2,
    },
    uploaders,
    tags,
    folders,
    videos,
    views: Array.from(viewMap.values()),
    favorites: Array.from(favMap.values()),
  };
  return { dataset, added, updated, skipped };
}
