import type { Dataset } from '../types';
import { generateDemoDataset } from './demoData';

export const STORAGE_KEY = 'bili_insight_dataset_v2';
const DISMISSED_KEY = 'bili_insight_demo_dismissed_v2';
const THEME_KEY = 'bili_insight_theme_v1';
const SIZE_WARNING = 4 * 1024 * 1024;

function isDataset(value: unknown): value is Dataset {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<Dataset>;
  return (
    Boolean(candidate.meta) &&
    Array.isArray(candidate.uploaders) &&
    Array.isArray(candidate.tags) &&
    Array.isArray(candidate.folders) &&
    Array.isArray(candidate.videos) &&
    Array.isArray(candidate.views) &&
    Array.isArray(candidate.favorites)
  );
}

/** 创建空数据集。 */
export function createEmptyDataset(): Dataset {
  return {
    meta: { isDemo: false, demoDismissed: true, importedAt: null, version: 2 },
    uploaders: [],
    tags: [],
    folders: [],
    videos: [],
    views: [],
    favorites: [],
  };
}

/** 读取本地数据集；损坏或不存在返回 null。 */
export function loadDataset(): Dataset | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isDataset(parsed) ? parsed : null;
  } catch (error) {
    console.warn('[Bili Insight] 本地数据读取失败，已忽略损坏的数据。', error);
    return null;
  }
}

/** 持久化数据集，超过 4MB 时控制台预警。 */
export function saveDataset(dataset: Dataset): void {
  const text = JSON.stringify(dataset);
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > SIZE_WARNING) {
    console.warn(
      `[Bili Insight] 本地数据已达 ${(bytes / 1024 / 1024).toFixed(2)} MB，接近 localStorage 容量上限；建议导出备份并清理旧记录。`,
    );
  }
  try {
    localStorage.setItem(STORAGE_KEY, text);
  } catch (error) {
    console.warn('[Bili Insight] 本地数据写入失败，请检查浏览器存储容量或隐私设置。', error);
  }
}

/** 清空数据集并标记演示数据已主动关闭。 */
export function clearDataset(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.setItem(DISMISSED_KEY, '1');
  } catch (error) {
    console.warn('[Bili Insight] 清空本地数据失败。', error);
  }
}

/** 首次启动保障：有数据返回；无数据且未主动清空则生成并持久化演示数据。 */
export function ensureDataset(): Dataset {
  const existing = loadDataset();
  if (existing) return existing;
  let dismissed = false;
  try {
    dismissed = localStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    dismissed = false;
  }
  if (dismissed) return createEmptyDataset();
  const demo = generateDemoDataset();
  saveDataset(demo);
  return demo;
}

/** 主动重置为演示数据。 */
export function resetDemoDataset(): Dataset {
  try {
    localStorage.removeItem(DISMISSED_KEY);
  } catch {
    // 隐私模式下不阻塞重置流程
  }
  const demo = generateDemoDataset();
  saveDataset(demo);
  return demo;
}

export function loadThemePreference(): 'light' | 'dark' {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveThemePreference(mode: 'light' | 'dark'): void {
  try {
    localStorage.setItem(THEME_KEY, mode);
  } catch {
    // 忽略存储异常，主题仍在本次会话生效
  }
}

/** 触发浏览器下载 JSON 备份。 */
export function downloadBackup(dataset: Dataset): void {
  const blob = new Blob([JSON.stringify(dataset, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const date = new Date().toISOString().slice(0, 10);
  anchor.href = url;
  anchor.download = `bili-history-insight-backup-${date}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
