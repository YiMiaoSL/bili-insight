import dayjs from 'dayjs';
import isoWeek from 'dayjs/plugin/isoWeek';
import type {
  Dataset,
  FolderDatum,
  Granularity,
  HeatmapDatum,
  HourDatum,
  Overview,
  ProgressSlice,
  RadarDatum,
  TagDatum,
  TnameDatum,
  TrendPoint,
  UploaderDatum,
  VideoVM,
} from '../types';
import { PROGRESS_BUCKETS } from '../types';
import { categoryOfTname } from './partition';

dayjs.extend(isoWeek);

/** 趋势图最多展示的时间桶数：日/周 60，月 24，保留最近的部分（防止跨度过大不可读）。 */
export const TREND_POINT_LIMIT: Readonly<Record<Granularity, number>> = Object.freeze({
  day: 60,
  week: 60,
  month: 24,
});

/** 把 Dataset 聚合为 VideoVM[]（观看次数、收藏状态、完成度等派生字段）。 */
export function buildVideoViewModels(dataset: Dataset): VideoVM[] {
  const uploaderMap = new Map(dataset.uploaders.map((item) => [item.mid, item]));
  const tagMap = new Map(dataset.tags.map((item) => [item.id, item]));
  const folderMap = new Map(dataset.folders.map((item) => [item.id, item]));

  const viewsGroup = new Map<string, typeof dataset.views>();
  const favGroup = new Map<string, typeof dataset.favorites>();

  for (const item of dataset.views) {
    const group = viewsGroup.get(item.bvid) ?? [];
    group.push(item);
    viewsGroup.set(item.bvid, group);
  }
  for (const item of dataset.favorites) {
    const group = favGroup.get(item.bvid) ?? [];
    group.push(item);
    favGroup.set(item.bvid, group);
  }

  return dataset.videos.map((video) => {
    const views = (viewsGroup.get(video.bvid) ?? []).slice().sort((a, b) => a.view_time - b.view_time);
    const favs = (favGroup.get(video.bvid) ?? []).slice().sort((a, b) => a.fav_time - b.fav_time);

    const viewCount = views.length;
    const lastViewTime = viewCount > 0 ? Math.max(...views.map((item) => item.view_time)) : 0;
    const maxProgress = viewCount > 0 ? Math.max(...views.map((item) => item.progress)) : 0;
    const avgProgress = viewCount > 0
      ? Math.round(views.reduce((sum, item) => sum + item.progress, 0) / viewCount)
      : 0;
    const fav = favs[0] ?? null;
    const favTime = fav ? fav.fav_time : 0;
    const folderId = fav ? fav.folder_id : 0;
    const status: VideoVM['status'] = fav
      ? 'favorited'
      : viewCount > 0
        ? 'watched'
        : 'unwatched';
    const lastActionTime = Math.max(favTime, lastViewTime);

    return {
      ...video,
      uploader: uploaderMap.get(video.uploader_mid) ?? null,
      tags: video.tag_ids.map((id) => tagMap.get(id)).filter((tag): tag is NonNullable<typeof tag> => Boolean(tag)),
      folder: fav ? folderMap.get(fav.folder_id) ?? null : null,
      viewCount,
      lastViewTime,
      maxProgress,
      avgProgress,
      favTime,
      folderId,
      status,
      lastActionTime,
    };
  });
}

/** 概览指标。tagCount 由 tname + tag_ids 共同统计。 */
export function computeOverview(videos: VideoVM[], dataset: Dataset): Overview {
  const uploaders = new Set<number>();
  const tagCount = new Set<string>();
  let favVideoCount = 0;
  let progressSum = 0;
  let progressVideos = 0;

  for (const video of videos) {
    uploaders.add(video.uploader_mid);
    if (video.tname) tagCount.add(video.tname);
    video.tag_ids.forEach((id) => tagCount.add(`tag:${id}`));
    if (video.favTime > 0) favVideoCount += 1;
    if (video.viewCount > 0) {
      progressSum += video.avgProgress;
      progressVideos += 1;
    }
  }

  return {
    videoCount: videos.length,
    viewCount: dataset.views.length,
    favCount: dataset.favorites.length,
    favVideoCount,
    uploaderCount: uploaders.size,
    tagCount: tagCount.size,
    folderCount: dataset.folders.length,
    favRate: videos.length > 0 ? favVideoCount / videos.length : 0,
    avgProgress: progressVideos > 0 ? Math.round(progressSum / progressVideos) : 0,
  };
}

interface TrendEntry {
  ts: number;
  field: 'view' | 'fav';
}

/** 趋势分桶并补齐中间空桶。观看按 view_time、收藏按 fav_time；只保留最近 N 个桶。 */
export function computeTrend(dataset: Dataset, granularity: Granularity): TrendPoint[] {
  const entries: TrendEntry[] = [];
  for (const item of dataset.views) entries.push({ ts: item.view_time, field: 'view' });
  for (const item of dataset.favorites) entries.push({ ts: item.fav_time, field: 'fav' });
  if (entries.length === 0) return [];

  const unit: 'day' | 'week' | 'month' = granularity;
  const limit = TREND_POINT_LIMIT[granularity];
  const keyPattern = granularity === 'day' ? 'YYYY-MM-DD' : granularity === 'week' ? 'YYYY-[W]ww' : 'YYYY-MM';
  const labelOf = (date: dayjs.Dayjs): string => {
    if (granularity === 'day') return date.format('M月D日');
    if (granularity === 'week') return `${date.format('YYYY')}年第${date.format('ww')}周`;
    return `${date.format('YYYY')}年${date.format('M')}月`;
  };

  const minTs = Math.min(...entries.map((entry) => entry.ts));
  const maxTs = Math.max(...entries.map((entry) => entry.ts));
  const last = dayjs.unix(maxTs).startOf(unit);
  const earliest = dayjs.unix(minTs).startOf(unit);
  // 直接从「最近 N 桶」的起点开始，避免历史跨度过大时构造上千个空桶。
  const capStart = last.subtract(limit - 1, unit);
  const start = earliest.isBefore(capStart) ? capStart : earliest;
  const points: TrendPoint[] = [];
  let cursor = start;
  let guard = 0;

  while (!cursor.isAfter(last, 'day') && guard < limit) {
    const next = cursor.add(1, unit);
    points.push({
      key: cursor.format(keyPattern),
      label: labelOf(cursor),
      startTs: cursor.unix(),
      endTs: next.unix() - 1,
      view: 0,
      fav: 0,
    });
    cursor = next;
    guard += 1;
  }

  const index = new Map(points.map((point, idx) => [point.key, idx]));
  for (const entry of entries) {
    const key = dayjs.unix(entry.ts).startOf(unit).format(keyPattern);
    const idx = index.get(key);
    if (idx !== undefined) points[idx][entry.field] += 1;
  }
  return points;
}

/** 观看时段分布：按行为发生的小时分桶（0~23），同时保留收藏列。 */
export function computeHourlyDistribution(dataset: Dataset): HourDatum[] {
  const points: HourDatum[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}:00`,
    view: 0,
    fav: 0,
  }));
  for (const item of dataset.views) {
    const hour = dayjs.unix(item.view_time).hour();
    points[hour].view += 1;
  }
  for (const item of dataset.favorites) {
    const hour = dayjs.unix(item.fav_time).hour();
    points[hour].fav += 1;
  }
  return points;
}

/** 观看完成度分布（互斥，按每个视频的最高观看进度分桶）。 */
export function computeProgressDistribution(videos: VideoVM[]): ProgressSlice[] {
  const counts = new Map<string, number>(PROGRESS_BUCKETS.map((bucket) => [bucket.key, 0]));
  for (const video of videos) {
    if (video.viewCount === 0) continue;
    const bucket = PROGRESS_BUCKETS.find((item) => video.maxProgress >= item.min && video.maxProgress < item.max);
    if (bucket) counts.set(bucket.key, (counts.get(bucket.key) ?? 0) + 1);
  }
  return PROGRESS_BUCKETS.map((item) => ({ key: item.key, name: item.name, value: counts.get(item.key) ?? 0 }));
}

/** 分区（tname）维度：关联视频数 / 收藏数 / 观看次数。未分类不参与主排序，固定追加在末尾。 */
export function computeTnameDistribution(videos: VideoVM[]): TnameDatum[] {
  const counter = new Map<string, TnameDatum>();
  for (const video of videos) {
    const classified = Boolean(video.tname);
    const tname = classified ? video.tname : '未分类';
    const current = counter.get(tname) ?? { tname, value: 0, fav: 0, views: 0 };
    current.value += 1;
    current.views += video.viewCount;
    if (video.favTime > 0) current.fav += 1;
    counter.set(tname, current);
  }
  const rows = Array.from(counter.values());
  const classified = rows
    .filter((row) => row.tname !== '未分类')
    .sort((a, b) => b.value - a.value || a.tname.localeCompare(b.tname));
  const unclassified = rows.find((row) => row.tname === '未分类');
  return unclassified ? [...classified, unclassified] : classified;
}

/** 标签维度（若导入携带了 tag_ids）。 */
export function computeTagDistribution(videos: VideoVM[], dataset: Dataset): TagDatum[] {
  const tagCounter = new Map<number, { value: number; fav: number }>();
  for (const video of videos) {
    for (const tagId of video.tag_ids) {
      const current = tagCounter.get(tagId) ?? { value: 0, fav: 0 };
      current.value += 1;
      if (video.favTime > 0) current.fav += 1;
      tagCounter.set(tagId, current);
    }
  }
  return dataset.tags
    .filter((tag) => tagCounter.has(tag.id))
    .map((tag) => ({
      tagId: tag.id,
      name: tag.name,
      category: tag.category,
      value: tagCounter.get(tag.id)?.value ?? 0,
      fav: tagCounter.get(tag.id)?.fav ?? 0,
    }))
    .sort((a, b) => b.value - a.value || a.tagId - b.tagId);
}

/** UP主排行：value = 观看次数 + 收藏数，保证没有观看历史时排行依然可用。 */
export function computeUploaderRanking(
  videos: VideoVM[],
  dataset: Dataset,
  limit = 10,
): UploaderDatum[] {
  const counter = new Map<number, { videoCount: number; views: number; favs: number }>();
  for (const video of videos) {
    const current = counter.get(video.uploader_mid) ?? { videoCount: 0, views: 0, favs: 0 };
    current.videoCount += 1;
    current.views += video.viewCount;
    if (video.favTime > 0) current.favs += 1;
    counter.set(video.uploader_mid, current);
  }
  return dataset.uploaders
    .filter((uploader) => counter.has(uploader.mid))
    .map((uploader) => {
      const stats = counter.get(uploader.mid) ?? { videoCount: 0, views: 0, favs: 0 };
      return {
        mid: uploader.mid,
        name: uploader.name,
        face: uploader.face,
        videoCount: stats.videoCount,
        views: stats.views,
        favs: stats.favs,
        value: stats.views + stats.favs,
      };
    })
    .sort((a, b) => b.value - a.value || b.favs - a.favs)
    .slice(0, limit);
}

/** 收藏夹分布。 */
export function computeFolderDistribution(dataset: Dataset): FolderDatum[] {
  return dataset.folders
    .map((folder) => ({
      folderId: folder.id,
      name: folder.name,
      value: dataset.favorites.filter((item) => item.folder_id === folder.id).length,
    }))
    .sort((a, b) => b.value - a.value);
}

/** Top-N 收藏夹 + 其他的图表数据（纯函数，便于测试图表截断逻辑）。 */
export interface FolderRankSlice {
  folderId: number;
  name: string;
  value: number;
  isOther: boolean;
}

export function computeFolderRankData(folders: FolderDatum[], limit = 10): FolderRankSlice[] {
  const top = folders.slice(0, limit).map((folder) => ({
    folderId: folder.folderId,
    name: folder.name,
    value: folder.value,
    isOther: false,
  }));
  const rest = folders.slice(limit);
  if (rest.length > 0) {
    top.push({
      folderId: 0,
      name: `其他（${rest.length} 个）`,
      value: rest.reduce((sum, folder) => sum + folder.value, 0),
      isOther: true,
    });
  }
  return top;
}

/**
 * 兴趣偏好雷达：按 B站主分区大类聚合观看+收藏加权，归一化到 0~100。
 * 大类优先取内置静态分区表（真实采集数据没有 dataset.tags），
 * 再兼容导入数据自带的 tag.name → tag.category（演示数据/第三方数据）。
 */
export function computeRadar(videos: VideoVM[], dataset: Dataset): RadarDatum[] {
  const tagCategory = new Map(dataset.tags.map((tag) => [tag.name, tag.category]));
  const raw = new Map<string, number>();
  for (const video of videos) {
    const category = categoryOfTname(video.tname) || tagCategory.get(video.tname) || '其他';
    const weight = 1 + video.viewCount * 0.3 + (video.favTime > 0 ? 1.5 : 0);
    raw.set(category, (raw.get(category) ?? 0) + weight);
  }
  // 「其他」由未分类 / 未收录分区构成，不应主导归一化基准，也不作为兴趣维度展示
  raw.delete('其他');
  const max = Math.max(1, ...raw.values());
  return Array.from(raw, ([category, value]) => ({ category, value: Math.round((value / max) * 100) }))
    .sort((a, b) => b.value - a.value);
}

/** 分区 × 月份观看热力图（以数据中最晚观看时间为锚点）。 */
export function computeHeatmap(dataset: Dataset, videos: VideoVM[], months = 6): HeatmapDatum[] {
  if (dataset.views.length === 0) return [];
  const bvidToTname = new Map(videos.map((video) => [video.bvid, video.tname || '未分类']));
  const anchor = Math.max(...dataset.views.map((item) => item.view_time));
  const endMonth = dayjs.unix(anchor).startOf('month');
  const periods = Array.from({ length: months }, (_, index) => endMonth.subtract(index, 'month'));
  const result: HeatmapDatum[] = [];
  const tnames = Array.from(new Set(bvidToTname.values())).slice(0, 12);

  for (const tname of tnames) {
    for (const period of periods) {
      const value = dataset.views.filter((item) => {
        return bvidToTname.get(item.bvid) === tname && dayjs.unix(item.view_time).isSame(period, 'month');
      }).length;
      if (value > 0) result.push({ tname, period: period.format('YYYY-MM'), value });
    }
  }
  return result.sort((a, b) => a.period.localeCompare(b.period) || b.value - a.value);
}

function toArray<T>(data: unknown): T[] {
  return Array.isArray(data) ? (data as T[]) : [];
}

/** 中文自动洞察文案。 */
export function buildInsight(
  kind: 'overview' | 'trend' | 'hourly' | 'progress' | 'tname' | 'tag' | 'uploader' | 'folder' | 'radar' | 'heatmap',
  data: unknown,
): string {
  if (kind === 'overview') {
    const list = toArray<Overview>(data);
    const item = list[0];
    if (!item || item.videoCount === 0) return '暂无数据，导入记录后即可查看概览洞察。';
    return `记录里有 ${item.videoCount} 个视频，其中 ${item.favVideoCount} 个已收藏，收藏率 ${(item.favRate * 100).toFixed(1)}%。`;
  }
  if (kind === 'trend') {
    const points = toArray<TrendPoint>(data);
    if (points.length === 0) return '暂无趋势数据，导入记录后再来看看吧。';
    const peak = points.reduce((best, point) =>
      point.view + point.fav > best.view + best.fav ? point : best,
    );
    return `你的观看/收藏高峰在 ${peak.label}，该周期共 ${peak.view + peak.fav} 次行为。`;
  }
  if (kind === 'hourly') {
    const points = toArray<HourDatum>(data);
    const viewTotal = points.reduce((sum, point) => sum + point.view, 0);
    const favTotal = points.reduce((sum, point) => sum + point.fav, 0);
    if (viewTotal === 0 && favTotal === 0) return '暂无时段数据。';
    if (viewTotal === 0) {
      const peak = points.reduce((best, point) => (point.fav > best.fav ? point : best));
      return `你最常在 ${peak.label} 左右收藏视频，该时段累计收藏 ${peak.fav} 次。`;
    }
    const peak = points.reduce((best, point) => (point.view > best.view ? point : best));
    return `你最常在 ${peak.label} 左右刷视频，该时段累计观看 ${peak.view} 次。`;
  }
  if (kind === 'progress') {
    const slices = toArray<ProgressSlice>(data);
    const total = slices.reduce((sum, slice) => sum + slice.value, 0);
    if (total === 0) return '暂无观看完成度数据。';
    const top = slices.reduce((best, slice) => (slice.value > best.value ? slice : best));
    return `你最常见的观看习惯是「${top.name}」，占已观看视频的 ${((top.value / total) * 100).toFixed(1)}%。`;
  }
  if (kind === 'tname') {
    const rows = toArray<TnameDatum>(data);
    if (rows.length === 0) return '暂无分区数据。';
    const classified = rows.filter((row) => row.tname !== '未分类');
    const total = rows.reduce((sum, row) => sum + row.value, 0);
    const covered = classified.reduce((sum, row) => sum + row.value, 0);
    const coverage = total > 0 ? ((covered / total) * 100).toFixed(1) : '0.0';
    const top = classified.reduce<TnameDatum | null>(
      (best, row) => (!best || row.value > best.value ? row : best),
      null,
    );
    const topText = top ? `最常看的分区是${top.tname}，共 ${top.value} 个视频。` : '尚无已分类视频。';
    return `分区覆盖率 ${coverage}%（已分类 ${covered}/${total} 个视频）。` + topText;
  }
  if (kind === 'tag') {
    const tags = toArray<TagDatum>(data);
    if (tags.length === 0) return '暂无标签数据。';
    const top = tags.reduce((best, tag) => (tag.value > best.value ? tag : best));
    return `你最常打的标签是${top.name}，共 ${top.value} 个视频。`;
  }
  if (kind === 'uploader') {
    const uploaders = toArray<UploaderDatum>(data);
    if (uploaders.length === 0) return '暂无 UP 主数据。';
    const top = uploaders.reduce((best, item) => (item.value > best.value ? item : best));
    return `互动最多的是「${top.name}」，观看 ${top.views} 次、收藏 ${top.favs} 个视频（热度 ${top.value}）。`;
  }
  if (kind === 'folder') {
    // 收藏夹可能多达上百个，文案只点名第一名，避免堆砌。
    const folders = toArray<FolderDatum>(data);
    if (folders.length === 0) return '暂无收藏夹数据。';
    const top = folders.reduce((best, item) => (item.value > best.value ? item : best));
    return `你的「${top.name}」收藏夹最充实，已收藏 ${top.value} 个视频。`;
  }
  if (kind === 'radar') {
    const radar = toArray<RadarDatum>(data);
    if (radar.length === 0) return '暂无兴趣偏好数据。';
    if (radar.length < 3) return '可用的分区大类不足 3 个，暂无法生成兴趣画像；补全分区后再来看看。';
    const top = radar.reduce((best, item) => (item.value > best.value ? item : best));
    return `你的兴趣画像里「${top.category}」最突出，偏好强度 ${top.value}/100，共覆盖 ${radar.length} 个大类。`;
  }
  const heatmap = toArray<HeatmapDatum>(data);
  if (heatmap.length === 0) return '暂无观看热力数据。';
  const top = heatmap.reduce((best, item) => (item.value > best.value ? item : best));
  return `${top.period} 你在「${top.tname}」分区最活跃，观看了 ${top.value} 次。`;
}
