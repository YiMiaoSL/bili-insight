import dayjs from 'dayjs';
import type { FilterState, RecordType, VideoStatus, VideoVM } from '../types';

const VALID_TYPES: RecordType[] = ['view', 'fav'];
const VALID_STATUSES: VideoStatus[] = ['favorited', 'watched', 'unwatched'];

/** 创建全空筛选状态。 */
export function createEmptyFilters(): FilterState {
  return {
    keyword: '',
    uploaderMid: null,
    tagId: null,
    tname: '',
    folderId: null,
    timeRange: null,
    types: [],
    status: null,
    minProgress: 0,
  };
}

/** 维度间 AND；types 多选为 OR；关键词匹配标题 / BV号 / 分区（忽略大小写）。 */
export function applyFilters(videos: VideoVM[], filters: FilterState): VideoVM[] {
  const keyword = filters.keyword.trim().toLowerCase();
  const typeSet = new Set(filters.types);

  return videos.filter((video) => {
    if (
      keyword &&
      !video.title.toLowerCase().includes(keyword) &&
      !video.bvid.toLowerCase().includes(keyword) &&
      !video.tname.toLowerCase().includes(keyword)
    ) {
      return false;
    }
    if (filters.uploaderMid !== null && video.uploader_mid !== filters.uploaderMid) return false;
    if (filters.tagId !== null && !video.tag_ids.includes(filters.tagId)) return false;
    if (filters.tname && video.tname !== filters.tname) return false;
    if (filters.folderId !== null && video.folderId !== filters.folderId) return false;
    if (filters.timeRange) {
      const time = video.lastActionTime > 0 ? video.lastActionTime : video.pubdate;
      if (time < filters.timeRange.from || time > filters.timeRange.to) return false;
    }
    if (typeSet.size > 0) {
      const hasView = typeSet.has('view') && video.viewCount > 0;
      const hasFav = typeSet.has('fav') && video.favTime > 0;
      if (!hasView && !hasFav) return false;
    }
    if (filters.status !== null && video.status !== filters.status) return false;
    if (filters.minProgress > 0 && video.maxProgress < filters.minProgress) return false;
    return true;
  });
}

/** 序列化为下钻 query，仅输出非空字段。 */
export function filtersToQuery(filters: FilterState): string {
  const params = new URLSearchParams();
  const keyword = filters.keyword.trim();
  if (keyword) params.set('q', keyword);
  if (filters.uploaderMid !== null && filters.uploaderMid > 0) params.set('uploader', String(filters.uploaderMid));
  if (filters.tagId !== null && filters.tagId > 0) params.set('tag', String(filters.tagId));
  if (filters.tname) params.set('tname', filters.tname);
  if (filters.folderId !== null && filters.folderId > 0) params.set('folder', String(filters.folderId));
  if (filters.types.length > 0) params.set('type', filters.types.join(','));
  if (filters.status) params.set('status', filters.status);
  if (filters.minProgress > 0) params.set('progress', String(filters.minProgress));
  if (filters.timeRange) {
    params.set('from', String(filters.timeRange.from));
    params.set('to', String(filters.timeRange.to));
  }
  return params.toString();
}

function safePositiveInt(value: string | null): number | null {
  if (value === null || value.trim() === '') return null;
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : null;
}

/** 从 URL query 安全反序列化筛选状态。 */
export function queryToFilters(searchParams: URLSearchParams): FilterState {
  const filters = createEmptyFilters();
  filters.keyword = searchParams.get('q')?.trim() ?? '';
  const uploader = safePositiveInt(searchParams.get('uploader'));
  if (uploader !== null) filters.uploaderMid = uploader;
  const tag = safePositiveInt(searchParams.get('tag'));
  if (tag !== null) filters.tagId = tag;
  filters.tname = searchParams.get('tname')?.trim() ?? '';
  const folder = safePositiveInt(searchParams.get('folder'));
  if (folder !== null) filters.folderId = folder;

  const types = (searchParams.get('type') ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter((item): item is RecordType => VALID_TYPES.includes(item as RecordType));
  if (types.length > 0) filters.types = Array.from(new Set(types));

  const status = searchParams.get('status');
  if (status && VALID_STATUSES.includes(status as VideoStatus)) filters.status = status as VideoStatus;

  const progress = safePositiveInt(searchParams.get('progress'));
  if (progress !== null && progress <= 100) filters.minProgress = progress;

  const from = safePositiveInt(searchParams.get('from'));
  const to = safePositiveInt(searchParams.get('to'));
  if (from !== null && to !== null && to >= from) filters.timeRange = { from, to };
  return filters;
}

/** 图表下钻快捷构造。 */
export function buildDrillFilters(patch: Partial<FilterState>): FilterState {
  return { ...createEmptyFilters(), ...patch };
}

/** 秒级时间戳格式化。 */
export function formatDate(ts: number, pattern = 'YYYY-MM-DD HH:mm'): string {
  if (!Number.isFinite(ts) || ts <= 0) return '—';
  return dayjs.unix(Math.floor(ts)).format(pattern);
}

/** 千分位数字。 */
export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return '0';
  return Math.round(n).toLocaleString('zh-CN');
}
