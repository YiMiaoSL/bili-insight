import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Card,
  CardContent,
  Chip,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import FolderRounded from '@mui/icons-material/FolderRounded';
import { computeFolderDistribution } from '../lib/analytics';
import { buildDrillFilters, filtersToQuery, formatNumber } from '../lib/filter';
import { categoryColor } from '../theme';
import { useData } from '../store/DataContext';

/** 收藏夹档案：各收藏夹的收藏视频数，点击下钻。 */
export default function FoldersPage(): JSX.Element {
  const { dataset, videoVMs } = useData();
  const navigate = useNavigate();
  const folders = useMemo(() => computeFolderDistribution(dataset), [dataset]);
  const total = folders.reduce((sum, item) => sum + item.value, 0);

  if (folders.length === 0) {
    return (
      <Paper className="empty-state">
        <Typography variant="h6">还没有收藏夹数据</Typography>
        <Typography variant="body2" color="text.secondary">采集/导入收藏记录后会展示各收藏夹的分布。</Typography>
      </Paper>
    );
  }

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h5" gutterBottom>收藏夹</Typography>
        <Typography variant="body2" color="text.secondary">
          共 {folders.length} 个收藏夹、{formatNumber(total)} 条收藏记录。点击任意收藏夹查看其中视频。
        </Typography>
      </Box>

      <Box className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {folders.map((folder, index) => {
          const ratio = total > 0 ? (folder.value / total) * 100 : 0;
          const count = videoVMs.filter((video) => video.folderId === folder.folderId).length;
          return (
            <Card
              key={folder.folderId}
              className="hover-lift"
              sx={{ cursor: 'pointer', borderTop: 4, borderColor: categoryColor(index) }}
              onClick={() => {
                const query = filtersToQuery(buildDrillFilters({ folderId: folder.folderId }));
                navigate(`/videos?${query}`);
              }}
            >
              <CardContent>
                <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 2 }}>
                  <Box sx={{ width: 44, height: 44, borderRadius: 2, display: 'grid', placeItems: 'center', bgcolor: categoryColor(index), color: '#fff' }}>
                    <FolderRounded />
                  </Box>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="subtitle1" noWrap>{folder.name}</Typography>
                    <Typography variant="caption" color="text.secondary">ID：{folder.folderId}</Typography>
                  </Box>
                </Stack>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  <Chip label={`收藏 ${folder.value}`} color="primary" variant="outlined" size="small" />
                  <Chip label={`占比 ${ratio.toFixed(1)}%`} variant="outlined" size="small" />
                  <Chip label={`库中 ${count} 个视频`} variant="outlined" size="small" />
                </Stack>
                <Box sx={{ height: 6, bgcolor: 'action.hover', borderRadius: 3, mt: 2 }}>
                  <Box sx={{ height: '100%', width: `${ratio}%`, bgcolor: categoryColor(index), borderRadius: 3 }} />
                </Box>
              </CardContent>
            </Card>
          );
        })}
      </Box>
    </Stack>
  );
}
