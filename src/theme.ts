import { createTheme, type Theme } from '@mui/material/styles';
import type { ThemeMode } from './types';

/** 全站统一图表配色，图表组件必须引用此处常量。 */
export const CHART_COLORS = {
  view: '#00AEEC',
  fav: '#FB7299',
  folder: '#8B5CF6',
  progress: '#F5A623',
  primary: '#FB7299',
  secondary: '#00AEEC',
  grid: '#E8EAF0',
  text: '#5C6A7A',
  other: '#90A4AE',
} as const;

export const CHART_COLORS_DARK = {
  grid: '#374151',
  text: '#B0BEC5',
} as const;

/** 分区（tname）配色轮转，用于雷达/热力/标签图。 */
export const CATEGORY_COLORS = [
  '#FB7299',
  '#00AEEC',
  '#8B5CF6',
  '#F5A623',
  '#26A69A',
  '#EF5350',
  '#5C6BC0',
  '#9CCC65',
];

export function categoryColor(index: number): string {
  return CATEGORY_COLORS[Math.abs(index) % CATEGORY_COLORS.length];
}

/** 构建 MUI 主题。 */
export function buildTheme(mode: ThemeMode): Theme {
  const isDark = mode === 'dark';
  return createTheme({
    palette: {
      mode,
      primary: {
        main: '#FB7299',
        light: '#FFA0B8',
        dark: '#D64E75',
        contrastText: '#FFFFFF',
      },
      secondary: {
        main: '#00AEEC',
        light: '#5BD2F5',
        dark: '#0087B8',
        contrastText: '#FFFFFF',
      },
      background: {
        default: isDark ? '#121212' : '#F6F7FB',
        paper: isDark ? '#1E1E24' : '#FFFFFF',
      },
      text: {
        primary: isDark ? '#F2F4F8' : '#1F2937',
        secondary: isDark ? '#AAB4C3' : '#6B7280',
      },
      divider: isDark ? '#333842' : '#E8EAF0',
    },
    shape: { borderRadius: 12 },
    typography: {
      fontFamily:
        '"PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", "Noto Sans SC", Roboto, sans-serif',
      h4: { fontWeight: 700 },
      h5: { fontWeight: 700 },
      h6: { fontWeight: 700 },
      subtitle1: { fontWeight: 600 },
      button: { textTransform: 'none', fontWeight: 600 },
    },
    components: {
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: 'none',
            border: isDark ? '1px solid #30343E' : '1px solid #EDEFF4',
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            boxShadow: isDark ? '0 2px 12px rgba(0,0,0,.35)' : '0 2px 12px rgba(0,0,0,.05)',
          },
        },
      },
      MuiChip: {
        styleOverrides: { root: { fontWeight: 600 } },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
      },
      MuiTooltip: {
        defaultProps: { arrow: true },
      },
    },
  });
}

export type AppTheme = Theme;
