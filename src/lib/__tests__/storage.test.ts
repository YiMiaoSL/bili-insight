import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Dataset } from '../../types';
import {
  STORAGE_KEY,
  clearDataset,
  createEmptyDataset,
  ensureDataset,
  loadDataset,
  loadThemePreference,
  resetDemoDataset,
  saveDataset,
  saveThemePreference,
} from '../storage';

const DISMISSED_KEY = 'bili_insight_demo_dismissed_v2';
const THEME_KEY = 'bili_insight_theme_v1';

const store = new Map<string, string>();
const localStorageMock = {
  getItem: (key: string) => (store.has(key) ? (store.get(key) as string) : null),
  setItem: (key: string, value: string) => { store.set(key, String(value)); },
  removeItem: (key: string) => { store.delete(key); },
  clear: () => store.clear(),
};
vi.stubGlobal('localStorage', localStorageMock);

beforeEach(() => {
  store.clear();
  vi.restoreAllMocks();
});

function makeDataset(): Dataset {
  return {
    meta: { isDemo: false, demoDismissed: false, importedAt: null, version: 2 },
    uploaders: [], tags: [], folders: [],
    videos: [{ bvid: 'BV1', aid: 1, title: '标题', cover: '', duration: 100, pubdate: 1700000000, uploader_mid: 1, tname: '知识', tag_ids: [], invalid: false }],
    views: [{ id: 1, bvid: 'BV1', view_time: 1700000000, progress: 80, device: '网页端', source: 'import', snapshot_ts: 1700000000 }],
    favorites: [{ id: 1, bvid: 'BV1', fav_time: 1700000000, folder_id: 10, source: 'import', snapshot_ts: 1700000000 }],
  };
}

describe('storage：localStorage 读写与清空', () => {
  it('saveDataset 写入后 loadDataset 读回一致', () => {
    const dataset = makeDataset();
    saveDataset(dataset);
    expect(store.has(STORAGE_KEY)).toBe(true);
    const loaded = loadDataset();
    expect(loaded).not.toBeNull();
    expect(loaded?.views).toHaveLength(1);
    expect(loaded?.favorites).toHaveLength(1);
    expect(loaded?.videos[0].title).toBe('标题');
  });

  it('损坏的本地数据被忽略，返回 null', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    store.set(STORAGE_KEY, '{broken json');
    expect(loadDataset()).toBeNull();
    expect(warn).toHaveBeenCalled();
  });

  it('结构不合法（缺字段）的数据被忽略', () => {
    store.set(STORAGE_KEY, JSON.stringify({ meta: {}, videos: [] }));
    expect(loadDataset()).toBeNull();
  });

  it('clearDataset 删除数据并标记 demoDismissed，ensureDataset 不再回填', () => {
    saveDataset(createEmptyDataset());
    clearDataset();
    expect(store.has(STORAGE_KEY)).toBe(false);
    expect(store.get(DISMISSED_KEY)).toBe('1');
    const ensured = ensureDataset();
    expect(ensured.videos).toEqual([]);
    expect(ensured.meta.demoDismissed).toBe(true);
    expect(ensured.meta.isDemo).toBe(false);
  });

  it('首次启动无数据时生成并持久化演示数据', () => {
    const dataset = ensureDataset();
    expect(dataset.videos).toHaveLength(50);
    expect(dataset.meta.isDemo).toBe(true);
    expect(store.has(STORAGE_KEY)).toBe(true);
    expect(loadDataset()?.videos).toHaveLength(50);
  });

  it('resetDemoDataset 清除 dismissed 标记并恢复演示数据', () => {
    clearDataset();
    expect(ensureDataset().videos).toHaveLength(0);
    const reset = resetDemoDataset();
    expect(reset.videos).toHaveLength(50);
    expect(reset.meta.isDemo).toBe(true);
    expect(store.has(DISMISSED_KEY)).toBe(false);
  });

  it('主题偏好可持久化，默认浅色', () => {
    expect(loadThemePreference()).toBe('light');
    saveThemePreference('dark');
    expect(store.get(THEME_KEY)).toBe('dark');
    expect(loadThemePreference()).toBe('dark');
  });
});
