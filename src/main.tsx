import React, { useMemo } from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { CssBaseline } from '@mui/material';
import { ThemeProvider } from '@mui/material/styles';
import App from './App';
import { DataProvider, useData } from './store/DataContext';
import { buildTheme } from './theme';
import './index.css';

/** 主题桥接：从 DataContext 读取主题模式并构建 MUI 主题。 */
function ThemedApp(): React.JSX.Element {
  const { themeMode } = useData();
  const theme = useMemo(() => buildTheme(themeMode), [themeMode]);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <App />
    </ThemeProvider>
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('未找到页面挂载节点 #root，请检查 index.html。');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <HashRouter>
      <DataProvider>
        <ThemedApp />
      </DataProvider>
    </HashRouter>
  </React.StrictMode>,
);
