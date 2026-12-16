import { useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AppBar,
  Avatar,
  Box,
  Button,
  Chip,
  Container,
  IconButton,
  Paper,
  Stack,
  Toolbar,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  BarChartRounded,
  DarkModeRounded,
  FolderRounded,
  LightModeRounded,
  LocalFireDepartmentRounded,
  SettingsRounded,
  UploadFileRounded,
  VideoLibraryRounded,
  SellRounded,
  PeopleAltRounded,
} from '@mui/icons-material';
import { useData } from '../store/DataContext';
import { formatDate, formatNumber } from '../lib/filter';

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/videos', label: '视频库', icon: <VideoLibraryRounded fontSize="small" /> },
  { to: '/analytics', label: '统计分析', icon: <BarChartRounded fontSize="small" /> },
  { to: '/folders', label: '收藏夹', icon: <FolderRounded fontSize="small" /> },
  { to: '/tags', label: '分区标签', icon: <SellRounded fontSize="small" /> },
  { to: '/uploaders', label: 'UP主', icon: <PeopleAltRounded fontSize="small" /> },
  { to: '/settings', label: '设置', icon: <SettingsRounded fontSize="small" /> },
];

/** 应用外壳：顶部导航 + 数据状态 + 主题切换 + 采集入口 + 路由出口。 */
export default function Layout(): JSX.Element {
  const { dataset, themeMode, toggleTheme } = useData();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const videoCount = dataset.videos.length;
  const recordCount = dataset.views.length + dataset.favorites.length;
  const importedAt = dataset.meta.importedAt;
  const isDemo = dataset.meta.isDemo;

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <AppBar position="sticky" elevation={0} sx={{ bgcolor: 'background.paper', borderBottom: 1, borderColor: 'divider' }}>
        <Container maxWidth="xl">
          <Toolbar disableGutters sx={{ gap: 2, minHeight: 64 }}>
            <Box
              sx={{ display: 'flex', alignItems: 'center', gap: 1, cursor: 'pointer', flexShrink: 0 }}
              onClick={() => navigate('/videos')}
            >
              <Avatar variant="rounded" sx={{ width: 38, height: 38, bgcolor: 'primary.main', color: '#fff' }}>
                <LocalFireDepartmentRounded />
              </Avatar>
              <Box sx={{ display: { xs: 'none', sm: 'block' } }}>
                <Typography variant="subtitle1" color="primary" lineHeight={1.1}>Bili Insight</Typography>
                <Typography variant="caption" color="text.secondary" lineHeight={1.1}>观看与收藏记录分析</Typography>
              </Box>
            </Box>

            <Stack direction="row" spacing={0.5} sx={{ flexGrow: 1, overflowX: 'auto', display: { xs: 'none', md: 'flex' } }}>
              {NAV_ITEMS.map((item) => {
                const active = location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);
                return (
                  <Button
                    key={item.to}
                    component={NavLink}
                    to={item.to}
                    startIcon={item.icon}
                    size="small"
                    sx={{
                      color: active ? 'primary.main' : 'text.secondary',
                      bgcolor: active ? 'action.selected' : 'transparent',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {item.label}
                  </Button>
                );
              })}
            </Stack>

            <Box sx={{ flexGrow: 1, display: { xs: 'flex', md: 'none' } }} />

            <Tooltip title={`当前共 ${formatNumber(videoCount)} 个视频 / ${formatNumber(recordCount)} 条记录`}>
              <Chip size="small" variant="outlined" label={formatNumber(videoCount) + ' 视频'} sx={{ display: { xs: 'none', lg: 'inline-flex' } }} />
            </Tooltip>

            {isDemo && (
              <Tooltip title="当前为内置演示数据，导入真实数据后将替换">
                <Chip size="small" color="secondary" variant="filled" label="演示数据" />
              </Tooltip>
            )}

            <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'none', xl: 'block' }, whiteSpace: 'nowrap' }}>
              {importedAt ? `最近导入 ${formatDate(importedAt, 'MM-DD HH:mm')}` : '尚未导入真实数据'}
            </Typography>

            <IconButton size="small" onClick={toggleTheme} aria-label={themeMode === 'light' ? '切换到暗色主题' : '切换到浅色主题'}>
              {themeMode === 'light' ? <DarkModeRounded fontSize="small" /> : <LightModeRounded fontSize="small" />}
            </IconButton>

            <Button
              variant="contained"
              size="small"
              startIcon={<UploadFileRounded />}
              onClick={() => navigate('/import')}
              sx={{ whiteSpace: 'nowrap' }}
            >
              采集 / 导入
            </Button>

            <Button size="small" sx={{ display: { xs: 'inline-flex', md: 'none' }, minWidth: 0, px: 1 }} onClick={() => setMobileOpen((open) => !open)}>
              菜单
            </Button>
          </Toolbar>

          {mobileOpen && (
            <Paper elevation={0} sx={{ display: { xs: 'block', md: 'none' }, borderTop: 1, borderColor: 'divider', py: 1 }}>
              <Stack direction="row" spacing={1} sx={{ overflowX: 'auto', px: 2 }}>
                {NAV_ITEMS.map((item) => (
                  <Button key={item.to} component={NavLink} to={item.to} size="small" startIcon={item.icon} onClick={() => setMobileOpen(false)}>
                    {item.label}
                  </Button>
                ))}
              </Stack>
            </Paper>
          )}
        </Container>
      </AppBar>

      <Container maxWidth="xl" sx={{ py: 3 }}>
        <Outlet />
      </Container>

      <Box component="footer" sx={{ py: 3, textAlign: 'center', color: 'text.secondary' }}>
        <Typography variant="caption">Bili Insight · 纯前端本地分析，你的数据不会离开这台设备</Typography>
      </Box>
    </Box>
  );
}
