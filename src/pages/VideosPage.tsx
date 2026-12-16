import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Box,
  Button,
  Chip,
  Paper,
  Pagination,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import GridViewRounded from '@mui/icons-material/GridViewRounded';
import TableRowsRounded from '@mui/icons-material/TableRowsRounded';
import FilterPanel from '../components/FilterPanel';
import OverviewCards from '../components/OverviewCards';
import VideoCard, { VideoRow } from '../components/VideoCard';
import { applyFilters, createEmptyFilters, filtersToQuery, queryToFilters } from '../lib/filter';
import { RECORD_TYPE_LABEL, STATUS_LABEL } from '../types';
import type { FilterState } from '../types';
import { useData } from '../store/DataContext';

const PAGE_SIZE = 24;

/** 视频库：URL query 作为筛选唯一载体，支持卡片/表格切换与分页。 */
export default function VideosPage(): JSX.Element {
  const { dataset, videoVMs, overview } = useData();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const [view, setView] = useState<'grid' | 'table'>('grid');
  const [page, setPage] = useState(1);

  const search = searchParams.toString();
  const filters = useMemo<FilterState>(() => queryToFilters(new URLSearchParams(search)), [search]);
  const filtered = useMemo(() => applyFilters(videoVMs, filters), [videoVMs, filters]);
  const tnames = useMemo(() => Array.from(new Set(videoVMs.map((v) => v.tname).filter(Boolean))).sort(), [videoVMs]);

  useEffect(() => { setPage(1); }, [search]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageItems = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const updateFilters = (next: FilterState): void => {
    const query = filtersToQuery(next);
    setSearchParams(query ? new URLSearchParams(query) : {}, { replace: true });
  };

  const activeChips: string[] = [];
  if (filters.keyword) activeChips.push(`关键词：${filters.keyword}`);
  if (filters.uploaderMid !== null) {
    activeChips.push(`UP主：${dataset.uploaders.find((item) => item.mid === filters.uploaderMid)?.name ?? filters.uploaderMid}`);
  }
  if (filters.tname) activeChips.push(`分区：${filters.tname}`);
  if (filters.tagId !== null) activeChips.push(`标签：${dataset.tags.find((item) => item.id === filters.tagId)?.name ?? filters.tagId}`);
  if (filters.folderId !== null) activeChips.push(`收藏夹：${dataset.folders.find((item) => item.id === filters.folderId)?.name ?? filters.folderId}`);
  if (filters.types.length > 0) activeChips.push(`类型：${filters.types.map((type) => RECORD_TYPE_LABEL[type]).join('、')}`);
  if (filters.status) activeChips.push(`状态：${STATUS_LABEL[filters.status]}`);
  if (filters.minProgress > 0) activeChips.push(`进度≥${filters.minProgress}%`);
  if (filters.timeRange) activeChips.push('指定时间范围');

  return (
    <Stack spacing={3}>
      <OverviewCards overview={overview} />

      <Box className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <FilterPanel
          filters={filters}
          onChange={updateFilters}
          uploaders={dataset.uploaders}
          tags={dataset.tags}
          folders={dataset.folders}
          tnames={tnames}
        />

        <Box sx={{ minWidth: 0 }}>
          <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 2 }} flexWrap="wrap" useFlexGap spacing={1}>
            <Box>
              <Typography variant="h6">视频列表</Typography>
              <Typography variant="caption" color="text.secondary">共 {filtered.length} 个结果 · 第 {currentPage}/{pageCount} 页</Typography>
            </Box>
            <ToggleButtonGroup
              size="small" exclusive value={view}
              onChange={(_event, next: 'grid' | 'table' | null) => { if (next) setView(next); }}
            >
              <ToggleButton value="grid" aria-label="卡片视图"><GridViewRounded fontSize="small" /></ToggleButton>
              <ToggleButton value="table" aria-label="表格视图"><TableRowsRounded fontSize="small" /></ToggleButton>
            </ToggleButtonGroup>
          </Stack>

          {activeChips.length > 0 && (
            <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1} sx={{ mb: 2 }} alignItems="center">
              {activeChips.map((chip) => <Chip key={chip} size="small" label={chip} color="primary" variant="outlined" />)}
              <Button size="small" onClick={() => updateFilters(createEmptyFilters())}>清除全部筛选</Button>
            </Stack>
          )}

          {filtered.length === 0 ? (
            <Paper className="empty-state">
              <Typography variant="h6">没有找到符合条件的视频</Typography>
              <Typography variant="body2" color="text.secondary">
                {videoVMs.length === 0 ? '当前还没有数据，先采集或导入观看/收藏记录吧。' : '试试放宽筛选条件，或清除下钻参数。'}
              </Typography>
              <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                <Button variant="contained" onClick={() => navigate('/import')}>去采集 / 导入</Button>
                <Button variant="outlined" onClick={() => updateFilters(createEmptyFilters())}>清除筛选</Button>
              </Stack>
            </Paper>
          ) : view === 'grid' ? (
            <Box className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {pageItems.map((video) => <VideoCard key={video.bvid} video={video} />)}
            </Box>
          ) : (
            <TableContainer component={Paper} variant="outlined">
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>标题</TableCell>
                    <TableCell>UP主</TableCell>
                    <TableCell>分区</TableCell>
                    <TableCell align="right">观看次数</TableCell>
                    <TableCell align="right">最高进度</TableCell>
                    <TableCell>状态</TableCell>
                    <TableCell>最近行为</TableCell>
                    <TableCell>BV号</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {pageItems.map((video) => <VideoRow key={video.bvid} video={video} />)}
                </TableBody>
              </Table>
            </TableContainer>
          )}

          {filtered.length > PAGE_SIZE && (
            <Stack alignItems="center" sx={{ mt: 3 }}>
              <Pagination
                count={pageCount} page={currentPage} color="primary"
                onChange={(_event, value) => { setPage(value); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
              />
            </Stack>
          )}
        </Box>
      </Box>
    </Stack>
  );
}
