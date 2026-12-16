import { describe, expect, it } from 'vitest';
import type { FilterState, VideoVM } from '../../types';
import {
  applyFilters,
  buildDrillFilters,
  createEmptyFilters,
  filtersToQuery,
  formatDate,
  formatNumber,
  queryToFilters,
} from '../filter';

const T0 = 1_700_000_000;

function makeVM(bvid: string, title: string, patch: Partial<VideoVM> = {}): VideoVM {
  return {
    bvid,
    aid: 1,
    title,
    cover: '',
    duration: 100,
    pubdate: T0,
    uploader_mid: 1,
    tname: '知识',
    tag_ids: [1],
    invalid: false,
    uploader: null,
    tags: [],
    folder: null,
    viewCount: 0,
    lastViewTime: 0,
    maxProgress: 0,
    avgProgress: 0,
    favTime: 0,
    folderId: 0,
    status: 'unwatched',
    lastActionTime: T0,
    ...patch,
  };
}

const VIDEOS: VideoVM[] = [
  makeVM('BVAAA001', 'Python 入门', { uploader_mid: 1, tname: '编程开发', tag_ids: [1], viewCount: 3, maxProgress: 95, favTime: T0, folderId: 10, status: 'favorited', lastActionTime: T0 }),
  makeVM('bvaaa002', '游戏攻略', { uploader_mid: 2, tname: '单机游戏', tag_ids: [2], viewCount: 2, maxProgress: 40, status: 'watched', lastActionTime: T0 + 1000 }),
  makeVM('BVCCC003', 'Python 高级', { uploader_mid: 1, tname: '人工智能', tag_ids: [1, 2], viewCount: 1, maxProgress: 70, favTime: T0 + 2000, folderId: 11, status: 'favorited', lastActionTime: T0 + 2000 }),
  makeVM('BVDDD004', '美食日常', { uploader_mid: 2, tname: '美食制作', tag_ids: [3], viewCount: 5, maxProgress: 100, status: 'watched', lastActionTime: T0 + 3000 }),
  makeVM('BVEEE005', 'AI 与 Python', { uploader_mid: 3, tname: '人工智能', tag_ids: [1], viewCount: 0, status: 'unwatched', lastActionTime: 0 }),
];

function bvidsOf(list: VideoVM[]): string[] {
  return list.map((video) => video.bvid);
}

describe('createEmptyFilters / buildDrillFilters', () => {
  it('空筛选状态所有字段为空值', () => {
    expect(createEmptyFilters()).toEqual({
      keyword: '', uploaderMid: null, tagId: null, tname: '', folderId: null,
      timeRange: null, types: [], status: null, minProgress: 0,
    });
  });

  it('下钻快捷构造叠加补丁', () => {
    const filters = buildDrillFilters({ tagId: 7, status: 'favorited', tname: '知识' });
    expect(filters.tagId).toBe(7);
    expect(filters.status).toBe('favorited');
    expect(filters.tname).toBe('知识');
    expect(filters.keyword).toBe('');
  });
});

describe('applyFilters：筛选语义', () => {
  it('关键词匹配标题 / bvid / 分区，忽略大小写与首尾空格', () => {
    expect(bvidsOf(applyFilters(VIDEOS, { ...createEmptyFilters(), keyword: 'python' }))).toEqual(['BVAAA001', 'BVCCC003', 'BVEEE005']);
    expect(bvidsOf(applyFilters(VIDEOS, { ...createEmptyFilters(), keyword: '  PYTHON  ' }))).toEqual(['BVAAA001', 'BVCCC003', 'BVEEE005']);
    expect(bvidsOf(applyFilters(VIDEOS, { ...createEmptyFilters(), keyword: 'bvaaa' }))).toEqual(['BVAAA001', 'bvaaa002']);
    expect(bvidsOf(applyFilters(VIDEOS, { ...createEmptyFilters(), keyword: '人工智能' }))).toEqual(['BVCCC003', 'BVEEE005']);
  });

  it('types 多选为 OR（观看或收藏）', () => {
    const filters: FilterState = { ...createEmptyFilters(), types: ['view', 'fav'] };
    expect(bvidsOf(applyFilters(VIDEOS, filters))).toEqual(['BVAAA001', 'bvaaa002', 'BVCCC003', 'BVDDD004']);
    expect(bvidsOf(applyFilters(VIDEOS, { ...createEmptyFilters(), types: ['fav'] }))).toEqual(['BVAAA001', 'BVCCC003']);
  });

  it('status 为附加 AND 条件', () => {
    expect(bvidsOf(applyFilters(VIDEOS, { ...createEmptyFilters(), status: 'favorited' }))).toEqual(['BVAAA001', 'BVCCC003']);
    expect(bvidsOf(applyFilters(VIDEOS, { ...createEmptyFilters(), status: 'watched' }))).toEqual(['bvaaa002', 'BVDDD004']);
    expect(bvidsOf(applyFilters(VIDEOS, { ...createEmptyFilters(), status: 'unwatched' }))).toEqual(['BVEEE005']);
  });

  it('维度间 AND：关键词 + UP主 + 标签 + 类型组合', () => {
    expect(bvidsOf(applyFilters(VIDEOS, { ...createEmptyFilters(), keyword: 'python', uploaderMid: 1 }))).toEqual(['BVAAA001', 'BVCCC003']);
    expect(bvidsOf(applyFilters(VIDEOS, { ...createEmptyFilters(), uploaderMid: 1, tagId: 2, types: ['fav'] }))).toEqual(['BVCCC003']);
  });

  it('tname / folderId / minProgress 筛选', () => {
    expect(bvidsOf(applyFilters(VIDEOS, { ...createEmptyFilters(), tname: '人工智能' }))).toEqual(['BVCCC003', 'BVEEE005']);
    expect(bvidsOf(applyFilters(VIDEOS, { ...createEmptyFilters(), folderId: 10 }))).toEqual(['BVAAA001']);
    expect(bvidsOf(applyFilters(VIDEOS, { ...createEmptyFilters(), minProgress: 90 }))).toEqual(['BVAAA001', 'BVDDD004']);
  });

  it('时间范围按最近行为时间过滤，无行为时回退到发布时间（含端点）', () => {
    // BVEEE005 无行为，回退到 pubdate=T0，落在区间内。
    expect(bvidsOf(applyFilters(VIDEOS, { ...createEmptyFilters(), timeRange: { from: T0, to: T0 + 1000 } }))).toEqual(['BVAAA001', 'bvaaa002', 'BVEEE005']);
  });
});

describe('filtersToQuery / queryToFilters 往返', () => {
  it('全字段往返还原一致', () => {
    const filters: FilterState = {
      keyword: 'Python', uploaderMid: 1, tagId: 2, tname: '人工智能', folderId: 11,
      timeRange: { from: T0, to: T0 + 9999 }, types: ['view', 'fav'], status: 'favorited', minProgress: 60,
    };
    expect(queryToFilters(new URLSearchParams(filtersToQuery(filters)))).toEqual(filters);
  });

  it('只序列化非空字段', () => {
    expect(filtersToQuery(createEmptyFilters())).toBe('');
    const query = filtersToQuery({ ...createEmptyFilters(), keyword: '含 空格', status: 'favorited' });
    expect(query).toContain('q=');
    expect(query).toContain('status=favorited');
    expect(query).not.toContain('uploader');
    expect(query).not.toContain('folder');
  });

  it('非法参数被安全忽略', () => {
    const restored = queryToFilters(
      new URLSearchParams('uploader=abc&tag=0&type=bogus,view&status=nope&progress=999&from=x&to=y&q=%20hello%20&tname=%20AI%20'),
    );
    expect(restored.uploaderMid).toBeNull();
    expect(restored.tagId).toBeNull();
    expect(restored.types).toEqual(['view']);
    expect(restored.status).toBeNull();
    expect(restored.minProgress).toBe(0);
    expect(restored.timeRange).toBeNull();
    expect(restored.keyword).toBe('hello');
    expect(restored.tname).toBe('AI');
  });

  it('空 query 还原为全空筛选', () => {
    expect(queryToFilters(new URLSearchParams(''))).toEqual(createEmptyFilters());
  });
});

describe('格式化工具', () => {
  it('formatNumber 千分位，formatDate 空值与秒级时间戳', () => {
    expect(formatNumber(1234567)).toBe('1,234,567');
    expect(formatNumber(Number.NaN)).toBe('0');
    expect(formatDate(0)).toBe('—');
    expect(formatDate(T0)).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  });
});
