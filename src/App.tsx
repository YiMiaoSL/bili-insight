import type React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import AnalyticsPage from './pages/AnalyticsPage';
import FoldersPage from './pages/FoldersPage';
import ImportPage from './pages/ImportPage';
import SettingsPage from './pages/SettingsPage';
import TagsPage from './pages/TagsPage';
import UploadersPage from './pages/UploadersPage';
import VideoDetailPage from './pages/VideoDetailPage';
import VideosPage from './pages/VideosPage';

/** 根组件：HashRouter 路由表，布局壳统一由 Layout 提供。 */
export default function App(): React.JSX.Element {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Navigate to="/videos" replace />} />
        <Route path="/import" element={<ImportPage />} />
        <Route path="/videos" element={<VideosPage />} />
        <Route path="/videos/:bvid" element={<VideoDetailPage />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/folders" element={<FoldersPage />} />
        <Route path="/tags" element={<TagsPage />} />
        <Route path="/uploaders" element={<UploadersPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/videos" replace />} />
      </Route>
    </Routes>
  );
}
