import { describe, expect, it } from 'vitest';
import { generateDemoDataset } from '../demoData';

const DEFAULT_SEED = 20_240_601;

describe('generateDemoDataset：固定种子确定性', () => {
  it('相同 seed 两次生成的 JSON 完全一致，且返回独立对象', () => {
    const first = generateDemoDataset(DEFAULT_SEED);
    const second = generateDemoDataset(DEFAULT_SEED);
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    expect(first).not.toBe(second);
  });

  it('默认 seed 与显式默认种子一致，不同 seed 结果不同', () => {
    expect(JSON.stringify(generateDemoDataset())).toBe(JSON.stringify(generateDemoDataset(DEFAULT_SEED)));
    expect(JSON.stringify(generateDemoDataset(1))).not.toBe(JSON.stringify(generateDemoDataset(2)));
  });
});

describe('generateDemoDataset：规模与字段合法性', () => {
  const dataset = generateDemoDataset();

  it('规模：50 视频 / 12 UP主 / 20 分区 / 5 收藏夹', () => {
    expect(dataset.videos).toHaveLength(50);
    expect(dataset.uploaders).toHaveLength(12);
    expect(dataset.tags).toHaveLength(20);
    expect(dataset.folders).toHaveLength(5);
  });

  it('观看记录 ≥50、收藏记录 >10，且全部 source=demo', () => {
    expect(dataset.views.length).toBeGreaterThanOrEqual(50);
    expect(dataset.favorites.length).toBeGreaterThan(10);
    expect(dataset.views.every((item) => item.source === 'demo')).toBe(true);
    expect(dataset.favorites.every((item) => item.source === 'demo')).toBe(true);
  });

  it('bvid 唯一，每条观看/收藏都指向存在的视频', () => {
    const bvids = dataset.videos.map((video) => video.bvid);
    expect(new Set(bvids).size).toBe(bvids.length);
    const bvidSet = new Set(bvids);
    dataset.views.forEach((item) => expect(bvidSet.has(item.bvid)).toBe(true));
    dataset.favorites.forEach((item) => expect(bvidSet.has(item.bvid)).toBe(true));
  });

  it('观看记录时间戳秒级、进度 0~100', () => {
    dataset.views.forEach((item) => {
      expect(Number.isInteger(item.view_time)).toBe(true);
      expect(item.view_time).toBeGreaterThan(1_000_000_000);
      expect(item.view_time).toBeLessThan(2_000_000_000);
      expect(item.progress).toBeGreaterThanOrEqual(0);
      expect(item.progress).toBeLessThanOrEqual(100);
      expect(item.snapshot_ts).toBe(item.view_time + 86_400);
    });
  });

  it('视频字段合法：pubdate 秒级、时长正、uploader_mid 与 tname 存在', () => {
    const uploaderMids = new Set(dataset.uploaders.map((item) => item.mid));
    const tnames = new Set(dataset.tags.map((tag) => tag.name));
    dataset.videos.forEach((video) => {
      expect(Number.isInteger(video.pubdate)).toBe(true);
      expect(video.duration).toBeGreaterThan(0);
      expect(uploaderMids.has(video.uploader_mid)).toBe(true);
      expect(tnames.has(video.tname)).toBe(true);
      expect(video.tag_ids.length).toBeGreaterThan(0);
    });
  });

  it('收藏夹计数与收藏记录一致', () => {
    dataset.folders.forEach((folder) => {
      const actual = dataset.favorites.filter((item) => item.folder_id === folder.id).length;
      expect(folder.total).toBe(actual);
    });
  });
});
