import { describe, expect, it } from 'vitest';
import type { Dataset } from '../../types';
import {
  buildInsight,
  buildVideoViewModels,
  computeFolderDistribution,
  computeFolderRankData,
  computeHeatmap,
  computeHourlyDistribution,
  computeOverview,
  computeProgressDistribution,
  computeRadar,
  computeTagDistribution,
  computeTnameDistribution,
  computeTrend,
  computeUploaderRanking,
  TREND_POINT_LIMIT,
} from '../analytics';
import { categoryOfTname, CATEGORY_TNAME_COUNT } from '../partition';
import { generateDemoDataset } from '../demoData';

const T0 = 1_700_000_000;

function makeDataset(): Dataset {
  return {
    meta: { isDemo: false, demoDismissed: false, importedAt: null, version: 2 },
    uploaders: [
      { mid: 1, name: 'UP1', face: '' },
      { mid: 2, name: 'UP2', face: '' },
    ],
    tags: [
      { id: 1, name: '编程开发', category: '科技' },
      { id: 2, name: '单机游戏', category: '游戏' },
    ],
    folders: [
      { id: 10, name: '默认', total: 1 },
      { id: 11, name: '学习', total: 1 },
    ],
    videos: [
      { bvid: 'BV1', aid: 1, title: '视频1', cover: '', duration: 100, pubdate: T0, uploader_mid: 1, tname: '编程开发', tag_ids: [1], invalid: false },
      { bvid: 'BV2', aid: 2, title: '视频2', cover: '', duration: 200, pubdate: T0, uploader_mid: 1, tname: '单机游戏', tag_ids: [2], invalid: false },
      { bvid: 'BV3', aid: 3, title: '视频3', cover: '', duration: 300, pubdate: T0, uploader_mid: 2, tname: '编程开发', tag_ids: [1], invalid: false },
    ],
    views: [
      { id: 1, bvid: 'BV1', view_time: T0, progress: 95, device: '网页端', source: 'import', snapshot_ts: T0 },
      { id: 2, bvid: 'BV1', view_time: T0 + 86400, progress: 60, device: '手机端', source: 'import', snapshot_ts: T0 },
      { id: 3, bvid: 'BV2', view_time: T0 + 86400 * 7, progress: 40, device: '网页端', source: 'import', snapshot_ts: T0 },
    ],
    favorites: [
      { id: 1, bvid: 'BV1', fav_time: T0 + 100, folder_id: 10, source: 'import', snapshot_ts: T0 },
      { id: 2, bvid: 'BV3', fav_time: T0 + 200, folder_id: 11, source: 'import', snapshot_ts: T0 },
    ],
  };
}

describe('buildVideoViewModels：派生字段', () => {
  const vms = buildVideoViewModels(makeDataset());

  it('按 bvid 聚合观看次数与进度', () => {
    const v1 = vms.find((v) => v.bvid === 'BV1')!;
    expect(v1.viewCount).toBe(2);
    expect(v1.maxProgress).toBe(95);
    expect(v1.avgProgress).toBe(78);
    expect(v1.lastViewTime).toBe(T0 + 86400);
  });

  it('收藏状态与收藏夹正确关联', () => {
    const v1 = vms.find((v) => v.bvid === 'BV1')!;
    expect(v1.status).toBe('favorited');
    expect(v1.favTime).toBe(T0 + 100);
    expect(v1.folder?.name).toBe('默认');
    const v2 = vms.find((v) => v.bvid === 'BV2')!;
    expect(v2.status).toBe('watched');
    expect(v2.folder).toBeNull();
    const v3 = vms.find((v) => v.bvid === 'BV3')!;
    expect(v3.status).toBe('favorited');
    expect(v3.viewCount).toBe(0);
  });

  it('无观看/收藏记录时状态为 unwatched', () => {
    const empty = buildVideoViewModels({ ...makeDataset(), views: [], favorites: [] });
    expect(empty.every((v) => v.status === 'unwatched')).toBe(true);
  });

  it('无效 bvid 的记录不产生幽灵 VideoVM', () => {
    const dataset: Dataset = {
      ...makeDataset(),
      views: [...makeDataset().views, { id: 99, bvid: 'BV-ghost', view_time: T0, progress: 50, device: 'x', source: 'import', snapshot_ts: T0 }],
    };
    const vms2 = buildVideoViewModels(dataset);
    expect(vms2).toHaveLength(3);
    expect(vms2.every((v) => v.bvid !== 'BV-ghost')).toBe(true);
  });
});

describe('computeOverview：概览指标', () => {
  it('演示数据概览精确命中', () => {
    const dataset = generateDemoDataset();
    const vms = buildVideoViewModels(dataset);
    const overview = computeOverview(vms, dataset);
    expect(overview.videoCount).toBe(50);
    expect(overview.viewCount).toBe(dataset.views.length);
    expect(overview.favCount).toBe(dataset.favorites.length);
    expect(overview.favVideoCount).toBeGreaterThan(0);
    expect(overview.favRate).toBeCloseTo(overview.favVideoCount / 50);
    expect(overview.uploaderCount).toBe(12);
    expect(overview.folderCount).toBe(5);
  });

  it('空数据集概览全 0 且不崩溃', () => {
    const dataset = { ...makeDataset(), videos: [], views: [], favorites: [] };
    const overview = computeOverview(buildVideoViewModels(dataset), dataset);
    expect(overview.videoCount).toBe(0);
    expect(overview.favRate).toBe(0);
    expect(overview.avgProgress).toBe(0);
  });

  it('tagCount 同时统计 tname 与 tag_ids，洞察文案不再限定观看历史', () => {
    const dataset = makeDataset();
    const overview = computeOverview(buildVideoViewModels(dataset), dataset);
    // 2 个 tname（编程开发/单机游戏）+ 2 个 tag id。
    expect(overview.tagCount).toBe(4);
    const insight = buildInsight('overview', [overview]);
    expect(insight).toContain('记录里');
    expect(insight).not.toContain('观看历史里');
    expect(insight).toContain('收藏');
  });
});

describe('computeTrend：趋势分桶', () => {
  const dataset = makeDataset();

  it('按周分桶，view/fav 分别计数', () => {
    const points = computeTrend(dataset, 'week');
    expect(points.length).toBeGreaterThan(0);
    expect(points.reduce((s, p) => s + p.view, 0)).toBe(3);
    expect(points.reduce((s, p) => s + p.fav, 0)).toBe(2);
    expect(points.every((p) => p.endTs >= p.startTs)).toBe(true);
  });

  it('自动补齐空桶', () => {
    const points = computeTrend(dataset, 'day');
    expect(points.length).toBe(8);
    // 第 0/1/7 天有行为，其余 5 天为空桶。
    expect(points.filter((p) => p.view === 0 && p.fav === 0).length).toBe(5);
  });

  it('无行为数据时返回空数组', () => {
    expect(computeTrend({ ...dataset, views: [], favorites: [] }, 'week')).toEqual([]);
  });

  it('跨度过大时只保留最近的时间桶（日/周 60，月 24）', () => {
    const longDataset: Dataset = {
      ...dataset,
      views: [
        { id: 1, bvid: 'BV1', view_time: T0, progress: 50, device: 'x', source: 'import', snapshot_ts: T0 },
        { id: 2, bvid: 'BV1', view_time: T0 + 800 * 86400, progress: 50, device: 'x', source: 'import', snapshot_ts: T0 },
      ],
      favorites: [],
    };
    const daily = computeTrend(longDataset, 'day');
    expect(daily).toHaveLength(TREND_POINT_LIMIT.day);
    expect(daily[0].startTs).toBeGreaterThan(T0);
    expect(daily[daily.length - 1].endTs).toBeGreaterThanOrEqual(T0 + 800 * 86400);
    expect(computeTrend(longDataset, 'week')).toHaveLength(TREND_POINT_LIMIT.week);
    expect(computeTrend(longDataset, 'month')).toHaveLength(TREND_POINT_LIMIT.month);
  });

  it('最近时间桶仍保留真实行为计数', () => {
    const longDataset: Dataset = {
      ...dataset,
      views: [{ id: 1, bvid: 'BV1', view_time: T0 + 400 * 86400, progress: 50, device: 'x', source: 'import', snapshot_ts: T0 }],
      favorites: [],
    };
    const points = computeTrend(longDataset, 'day');
    expect(points[points.length - 1].view).toBe(1);
  });
});

describe('其它统计聚合', () => {
  const dataset = makeDataset();
  const vms = buildVideoViewModels(dataset);

  it('时段分布 24 桶，总数与行为数一致', () => {
    const hourly = computeHourlyDistribution(dataset);
    expect(hourly).toHaveLength(24);
    expect(hourly.reduce((s, p) => s + p.view, 0)).toBe(3);
    expect(hourly.reduce((s, p) => s + p.fav, 0)).toBe(2);
  });

  it('完成度分布互斥，按有观看的视频计数', () => {
    const dist = computeProgressDistribution(vms);
    expect(dist.reduce((s, p) => s + p.value, 0)).toBe(2);
    expect(dist.every((p) => p.value >= 0)).toBe(true);
  });

  it('分区分布按视频数排序', () => {
    const tnames = computeTnameDistribution(vms);
    expect(tnames[0].tname).toBe('编程开发');
    expect(tnames[0].value).toBe(2);
    expect(tnames[0].fav).toBe(2);
  });

  it('未分类不参与主排序，固定追加在末尾', () => {
    const withUnknown: Dataset = {
      ...dataset,
      videos: [
        ...dataset.videos,
        { bvid: 'BV4', aid: 4, title: '视频4', cover: '', duration: 1, pubdate: T0, uploader_mid: 1, tname: '', tag_ids: [], invalid: false },
      ],
    };
    const rows = computeTnameDistribution(buildVideoViewModels(withUnknown));
    expect(rows[rows.length - 1].tname).toBe('未分类');
    expect(rows[rows.length - 1].value).toBe(1);
    expect(rows[0].tname).toBe('编程开发');
  });

  it('标签分布与 UP主排行结构正确', () => {
    const tags = computeTagDistribution(vms, dataset);
    expect(tags).toHaveLength(2);
    const ranking = computeUploaderRanking(vms, dataset);
    expect(ranking[0].mid).toBe(1);
    expect(ranking[0].views).toBe(3);
  });

  it('UP主热度 = 观看次数 + 收藏数，保留原始字段供 Tooltip', () => {
    const ranking = computeUploaderRanking(buildVideoViewModels(dataset), dataset);
    expect(ranking[0].views).toBe(3);
    expect(ranking[0].favs).toBe(1);
    expect(ranking[0].value).toBe(4);
    expect(ranking[1].value).toBe(1);
  });

  it('无观看历史时 UP主排行仍由收藏驱动', () => {
    const noViews = { ...makeDataset(), views: [] };
    const ranking = computeUploaderRanking(buildVideoViewModels(noViews), noViews);
    expect(ranking.length).toBe(2);
    expect(ranking[0].value).toBeGreaterThan(0);
    expect(ranking.every((item) => item.views === 0)).toBe(true);
  });

  it('收藏夹分布按收藏数排序', () => {
    const folders = computeFolderDistribution(dataset);
    expect(folders).toHaveLength(2);
    expect(folders[0].value).toBe(1);
  });

  it('100 个收藏夹的场景下分布数据完整（图表层再做 Top-N）', () => {
    const manyFolders = Array.from({ length: 100 }, (_, index) => ({
      id: 100 + index,
      name: `收藏夹${index}`,
      total: 1,
    }));
    const manyFavs = manyFolders.flatMap((folder, index) =>
      Array.from({ length: index + 1 }, (_, seq) => ({
        id: index * 100 + seq + 1,
        bvid: 'BV1',
        fav_time: T0 + seq,
        folder_id: folder.id,
        source: 'import' as const,
        snapshot_ts: T0,
      })),
    );
    const folders = computeFolderDistribution({ ...makeDataset(), folders: manyFolders, favorites: manyFavs });
    expect(folders).toHaveLength(100);
    expect(folders[0].folderId).toBe(199);
    // 图表数据只保留 Top10 + 其他，且总数不丢失。
    const chartData = computeFolderRankData(folders, 10);
    expect(chartData).toHaveLength(11);
    expect(chartData[10].isOther).toBe(true);
    expect(chartData[10].name).toBe('其他（90 个）');
    expect(chartData.reduce((sum, item) => sum + item.value, 0)).toBe(manyFavs.length);
    expect(folders.slice(0, 10).map((item) => item.folderId)).toEqual(
      chartData.slice(0, 10).map((item) => item.folderId),
    );
  });

  it('雷达归一化到 0~100', () => {
    const radar = computeRadar(vms, dataset);
    expect(radar.length).toBe(2);
    expect(radar.every((item) => item.value > 0 && item.value <= 100)).toBe(true);
    expect(radar[0].value).toBe(100);
  });

  it('静态分区表覆盖经典分区名，且大类归属正确', () => {
    expect(CATEGORY_TNAME_COUNT).toBeGreaterThan(150);
    expect(categoryOfTname('计算机技术')).toBe('科技');
    expect(categoryOfTname('单机游戏')).toBe('游戏');
    expect(categoryOfTname('美食制作')).toBe('生活'); // 经典分区表：美食制作属生活大类
    expect(categoryOfTname('美食侦探')).toBe('美食'); // 新版美食主分区
    expect(categoryOfTname('不存在的分区')).toBe('');
  });

  it('真实采集数据（tags 为空）雷达仍按静态分区表分出多个大类，不再只剩「其他」', () => {
    const tnames = ['计算机技术', '单机游戏', '知识', '美食制作', '动画', '影视杂谈'];
    const realLike: Dataset = {
      ...makeDataset(),
      tags: [],
      videos: tnames.map((tname, index) => ({
        bvid: `BV-cat-${index}`, aid: index + 1, title: `视频${index}`, cover: '',
        duration: 100, pubdate: T0, uploader_mid: 1, tname, tag_ids: [], invalid: false,
      })),
      views: [],
      favorites: [],
    };
    const radar = computeRadar(buildVideoViewModels(realLike), realLike);
    const categories = radar.map((item) => item.category);
    expect(radar.length).toBeGreaterThanOrEqual(5);
    expect(categories).not.toContain('其他');
    expect(categories).toContain('科技');
    expect(categories).toContain('游戏');
    expect(categories).toContain('知识');
    expect(radar[0].value).toBe(100);
    expect(buildInsight('radar', radar)).toContain('兴趣画像');
  });

  it('大量未分类视频归入「其他」但不参与雷达归一化，不淹没真实兴趣维度', () => {
    const withUnknown: Dataset = {
      ...makeDataset(),
      tags: [],
      videos: [
        ...['计算机技术', '单机游戏', '知识', '美食制作'].map((tname, index) => ({
          bvid: `BV-known-${index}`, aid: index + 1, title: `已知${index}`, cover: '',
          duration: 100, pubdate: T0, uploader_mid: 1, tname, tag_ids: [], invalid: false,
        })),
        ...Array.from({ length: 50 }, (_, index) => ({
          bvid: `BV-unknown-${index}`, aid: 100 + index, title: `未分类${index}`, cover: '',
          duration: 100, pubdate: T0, uploader_mid: 1, tname: '', tag_ids: [], invalid: false,
        })),
      ],
      views: [],
      favorites: [],
    };
    const radar = computeRadar(buildVideoViewModels(withUnknown), withUnknown);
    expect(radar.map((item) => item.category)).not.toContain('其他');
    expect(radar.length).toBe(4);
    expect(radar[0].value).toBe(100);
  });

  it('热力图按分区 × 月份聚合', () => {
    const heatmap = computeHeatmap(dataset, vms, 6);
    expect(heatmap.length).toBeGreaterThan(0);
    expect(heatmap.every((item) => /^\d{4}-\d{2}$/.test(item.period))).toBe(true);
  });
});

describe('buildInsight：中文洞察文案', () => {
  const dataset = makeDataset();
  const vms = buildVideoViewModels(dataset);

  it('各图表类型均返回非空中文文案', () => {
    const overview = computeOverview(vms, dataset);
    expect(buildInsight('overview', [overview])).toContain('收藏');
    expect(buildInsight('trend', computeTrend(dataset, 'week'))).toContain('高峰');
    expect(buildInsight('hourly', computeHourlyDistribution(dataset))).toContain('时段');
    expect(buildInsight('progress', computeProgressDistribution(vms))).toContain('观看习惯');
    expect(buildInsight('tname', computeTnameDistribution(vms))).toContain('分区');
    expect(buildInsight('uploader', computeUploaderRanking(vms, dataset))).toContain('互动最多');
    expect(buildInsight('folder', computeFolderDistribution(dataset))).toContain('收藏夹');
    expect(buildInsight('radar', computeRadar(vms, dataset))).toContain('兴趣');
    expect(buildInsight('heatmap', computeHeatmap(dataset, vms))).toContain('分区');
  });

  it('空数据返回兜底提示', () => {
    expect(buildInsight('trend', [])).toContain('暂无');
    expect(buildInsight('overview', [])).toContain('暂无');
  });

  it('分区洞察说明覆盖率', () => {
    const rows = computeTnameDistribution(vms);
    const insight = buildInsight('tname', rows);
    expect(insight).toContain('分区覆盖率');
    expect(insight).toContain('100.0%');
  });

  it('观看为空时按收藏峰值生成时段洞察', () => {
    const favOnly = { ...dataset, views: [] };
    const insight = buildInsight('hourly', computeHourlyDistribution(favOnly));
    expect(insight).toContain('时段');
    expect(insight).toContain('收藏');
    expect(insight).not.toContain('累计观看 0 次');
  });

  it('收藏夹很多时洞察只提 top1', () => {
    const manyFolders = Array.from({ length: 100 }, (_, index) => ({
      id: 100 + index,
      name: `收藏夹${index}`,
      total: 1,
    }));
    const manyFavs = manyFolders.flatMap((folder, index) =>
      Array.from({ length: index + 1 }, (_, seq) => ({
        id: index * 100 + seq + 1,
        bvid: 'BV1',
        fav_time: T0 + seq,
        folder_id: folder.id,
        source: 'import' as const,
        snapshot_ts: T0,
      })),
    );
    const insight = buildInsight('folder', computeFolderDistribution({
      ...makeDataset(), folders: manyFolders, favorites: manyFavs,
    }));
    expect(insight).toContain('收藏夹99');
    expect(insight).not.toContain('收藏夹0');
  });
});
