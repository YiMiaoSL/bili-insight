import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  FormControlLabel,
  Paper,
  Stack,
  Switch,
  Typography,
} from '@mui/material';
import { BackupRounded, DeleteForeverRounded, RestartAltRounded } from '@mui/icons-material';
import { downloadBackup } from '../lib/storage';
import { formatDate, formatNumber } from '../lib/filter';
import { useData } from '../store/DataContext';

type ConfirmKind = 'clear' | 'reset' | null;

/** 设置页：数据源管理 + 备份 / 清空 / 重置 / 主题。 */
export default function SettingsPage(): JSX.Element {
  const { dataset, themeMode, toggleTheme, clearAll, resetToDemo } = useData();
  const [confirm, setConfirm] = useState<ConfirmKind>(null);

  const sourceCounts = [...dataset.views, ...dataset.favorites].reduce<Record<string, number>>((acc, item) => {
    acc[item.source] = (acc[item.source] ?? 0) + 1;
    return acc;
  }, {});

  const handleConfirm = (): void => {
    if (confirm === 'clear') clearAll();
    if (confirm === 'reset') resetToDemo();
    setConfirm(null);
  };

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h5" gutterBottom>设置</Typography>
        <Typography variant="body2" color="text.secondary">
          所有数据仅保存在当前浏览器的 localStorage 中，本站没有服务端，也不会上传你的记录。
        </Typography>
      </Box>

      <Alert severity="info">
        本站只采集与分析「观看历史 + 收藏」。点赞/投币因 B站仅有最近 20 条窗口，已不再纳入；
        观看历史约覆盖 90 天 / 1200 条，收藏可翻页取全量。
      </Alert>

      <Card>
        <CardContent>
          <Typography variant="subtitle1" gutterBottom>数据源管理</Typography>
          <Box className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              { label: '数据源', value: dataset.meta.isDemo ? '内置演示数据' : '真实导入数据' },
              { label: '视频数', value: formatNumber(dataset.videos.length) },
              { label: '观看记录', value: formatNumber(dataset.views.length) },
              { label: '收藏记录', value: formatNumber(dataset.favorites.length) },
              { label: '收藏夹', value: formatNumber(dataset.folders.length) },
              { label: 'UP主', value: formatNumber(dataset.uploaders.length) },
              { label: '分区/标签', value: formatNumber(dataset.tags.length) },
              { label: '最近导入', value: dataset.meta.importedAt ? formatDate(dataset.meta.importedAt) : '尚未导入' },
            ].map((item) => (
              <Paper key={item.label} variant="outlined" sx={{ p: 2 }}>
                <Typography variant="caption" color="text.secondary" display="block">{item.label}</Typography>
                <Typography variant="subtitle2">{item.value}</Typography>
              </Paper>
            ))}
          </Box>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 2 }}>
            {Object.entries(sourceCounts).map(([source, count]) => (
              <Chip key={source} size="small" variant="outlined" label={`${source}：${formatNumber(count)}`} />
            ))}
            {Object.keys(sourceCounts).length === 0 && <Typography variant="body2" color="text.secondary">暂无记录</Typography>}
          </Stack>

          <Divider sx={{ my: 2 }} />

          <Stack spacing={2}>
            <FormControlLabel control={<Switch checked={themeMode === 'dark'} onChange={toggleTheme} />} label="暗色主题" />
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              <Button variant="outlined" startIcon={<BackupRounded />} onClick={() => downloadBackup(dataset)}>导出 JSON 备份</Button>
              <Button variant="outlined" startIcon={<RestartAltRounded />} onClick={() => setConfirm('reset')}>重置为演示数据</Button>
              <Button variant="outlined" color="error" startIcon={<DeleteForeverRounded />} onClick={() => setConfirm('clear')}>清空全部数据</Button>
            </Stack>
            <Typography variant="caption" color="text.secondary">
              清空后刷新页面不会再自动填回演示数据；如需恢复可使用「重置为演示数据」。
            </Typography>
          </Stack>
        </CardContent>
      </Card>

      <Dialog open={confirm !== null} onClose={() => setConfirm(null)} fullWidth maxWidth="xs">
        <DialogTitle>{confirm === 'clear' ? '确认清空全部数据？' : '确认重置为演示数据？'}</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {confirm === 'clear'
              ? '这会删除当前浏览器中的全部观看历史、收藏、UP主与分区记录，且无法撤销。建议先导出 JSON 备份。'
              : '这会覆盖当前数据并恢复内置演示数据。当前数据将被替换，建议先导出备份。'}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(null)}>取消</Button>
          <Button color={confirm === 'clear' ? 'error' : 'primary'} onClick={handleConfirm} variant="contained">确认</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
