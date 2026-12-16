import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useReducer,
  useState,
  type ReactNode,
} from 'react';
import type { Dataset, ImportPreview, MergeResult, Overview, ThemeMode, VideoVM } from '../types';
import { buildVideoViewModels, computeOverview } from '../lib/analytics';
import { mergeDataset } from '../lib/import';
import {
  clearDataset,
  createEmptyDataset,
  ensureDataset,
  loadThemePreference,
  resetDemoDataset,
  saveDataset,
  saveThemePreference,
} from '../lib/storage';

interface DataContextValue {
  dataset: Dataset;
  videoVMs: VideoVM[];
  overview: Overview;
  themeMode: ThemeMode;
  importData(preview: ImportPreview): MergeResult;
  resetToDemo(): void;
  clearAll(): void;
  toggleTheme(): void;
}

interface ReplaceAction {
  type: 'replace';
  dataset: Dataset;
}

function datasetReducer(state: Dataset, action: ReplaceAction): Dataset {
  return action.type === 'replace' ? action.dataset : state;
}

function initializeDataset(): Dataset {
  return ensureDataset();
}

const DataContext = createContext<DataContextValue | null>(null);

/** 全局唯一数据源 Provider：派生数据全部 useMemo，写操作统一经 storage 落盘。 */
export function DataProvider({ children }: { children: ReactNode }): JSX.Element {
  const [dataset, dispatch] = useReducer(datasetReducer, undefined, initializeDataset);
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => loadThemePreference());

  const videoVMs = useMemo(() => buildVideoViewModels(dataset), [dataset]);
  const overview = useMemo(() => computeOverview(videoVMs, dataset), [videoVMs, dataset]);

  const importData = useCallback(
    (preview: ImportPreview): MergeResult => {
      const result = mergeDataset(dataset, preview.raw);
      saveDataset(result.dataset);
      dispatch({ type: 'replace', dataset: result.dataset });
      return result;
    },
    [dataset],
  );

  const resetToDemo = useCallback((): void => {
    const demo = resetDemoDataset();
    dispatch({ type: 'replace', dataset: demo });
  }, []);

  const clearAll = useCallback((): void => {
    clearDataset();
    dispatch({ type: 'replace', dataset: createEmptyDataset() });
  }, []);

  const toggleTheme = useCallback((): void => {
    setThemeMode((current) => {
      const next: ThemeMode = current === 'light' ? 'dark' : 'light';
      saveThemePreference(next);
      return next;
    });
  }, []);

  const value = useMemo<DataContextValue>(
    () => ({
      dataset,
      videoVMs,
      overview,
      themeMode,
      importData,
      resetToDemo,
      clearAll,
      toggleTheme,
    }),
    [dataset, videoVMs, overview, themeMode, importData, resetToDemo, clearAll, toggleTheme],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

/** 访问全局数据与动作的 hook。 */
export function useData(): DataContextValue {
  const context = useContext(DataContext);
  if (!context) throw new Error('useData 必须在 DataProvider 内使用。');
  return context;
}
