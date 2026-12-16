import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Avatar,
  Box,
  Chip,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { computeUploaderRanking } from '../lib/analytics';
import { buildDrillFilters, filtersToQuery, formatNumber } from '../lib/filter';
import { CHART_COLORS } from '../theme';
import { useData } from '../store/DataContext';

/** UP主档案：按观看次数排行，点击行下钻。 */
export default function UploadersPage(): JSX.Element {
  const { dataset, videoVMs } = useData();
  const navigate = useNavigate();
  const ranking = useMemo(
    () => computeUploaderRanking(videoVMs, dataset, dataset.uploaders.length || 10),
    [videoVMs, dataset],
  );

  if (ranking.length === 0) {
    return (
      <Paper className="empty-state">
        <Typography variant="h6">还没有 UP 主数据</Typography>
        <Typography variant="body2" color="text.secondary">导入包含 uploader_mid 的记录后即可查看创作者排行。</Typography>
      </Paper>
    );
  }

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h5" gutterBottom>UP主排行</Typography>
        <Typography variant="body2" color="text.secondary">按累计观看次数排序，点击任意一行查看该 UP 主的全部视频。</Typography>
      </Box>

      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>排名</TableCell>
              <TableCell>UP主</TableCell>
              <TableCell align="right">视频数</TableCell>
              <TableCell align="right">观看次数</TableCell>
              <TableCell align="right">收藏视频</TableCell>
              <TableCell align="right">收藏率</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {ranking.map((item, index) => (
              <TableRow key={item.mid} hover sx={{ cursor: 'pointer' }} onClick={() => {
                const query = filtersToQuery(buildDrillFilters({ uploaderMid: item.mid }));
                navigate(`/videos?${query}`);
              }}>
                <TableCell>
                  <Chip size="small" label={index + 1} color={index < 3 ? 'primary' : 'default'} variant={index < 3 ? 'filled' : 'outlined'} />
                </TableCell>
                <TableCell>
                  <Stack direction="row" spacing={1.5} alignItems="center">
                    <Avatar src={item.face || undefined} sx={{ width: 32, height: 32, bgcolor: CHART_COLORS.primary }}>
                      {item.name.slice(0, 1)}
                    </Avatar>
                    <Typography variant="body2">{item.name}</Typography>
                  </Stack>
                </TableCell>
                <TableCell align="right">{formatNumber(item.videoCount)}</TableCell>
                <TableCell align="right">{formatNumber(item.views)}</TableCell>
                <TableCell align="right">{formatNumber(item.favs)}</TableCell>
                <TableCell align="right">{item.videoCount > 0 ? `${((item.favs / item.videoCount) * 100).toFixed(1)}%` : '—'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Stack>
  );
}
