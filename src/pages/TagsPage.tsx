import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Card, Chip, Paper, Stack, Typography } from '@mui/material';
import SellOutlined from '@mui/icons-material/SellOutlined';
import { computeRadar, computeTnameDistribution } from '../lib/analytics';
import { buildDrillFilters, filtersToQuery } from '../lib/filter';
import { categoryColor, CHART_COLORS } from '../theme';
import { useData } from '../store/DataContext';

/** 分区标签浏览：以 B站 tname（分区）为主，按大类分组，点击下钻。 */
export default function TagsPage(): JSX.Element {
  const { dataset, videoVMs } = useData();
  const navigate = useNavigate();
  const tnames = useMemo(() => computeTnameDistribution(videoVMs), [videoVMs]);
  const radar = useMemo(() => computeRadar(videoVMs, dataset), [videoVMs, dataset]);
  const categoryByTname = new Map(dataset.tags.map((tag) => [tag.name, tag.category]));
  const maxValue = Math.max(1, ...tnames.map((item) => item.value));

  if (tnames.length === 0) {
    return (
      <Paper className="empty-state">
        <Typography variant="h6">还没有分区数据</Typography>
        <Typography variant="body2" color="text.secondary">导入带 tname 的观看/收藏记录后，这里会展示你的内容领域分布。</Typography>
      </Paper>
    );
  }

  const categories = Array.from(new Set(tnames.map((item) => categoryByTname.get(item.tname) || '其他')));

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h5" gutterBottom>分区 / 标签分类</Typography>
        <Typography variant="body2" color="text.secondary">
          共 {tnames.length} 个分区、{categories.length} 个大类，另有 {radar.length} 个兴趣维度。点击任意分区查看对应视频。
        </Typography>
      </Box>

      {categories.map((category) => (
        <Box key={category}>
          <Typography variant="subtitle1" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <SellOutlined fontSize="small" sx={{ color: CHART_COLORS.primary }} />
            {category}
          </Typography>
          <Box className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
            {tnames
              .filter((item) => (categoryByTname.get(item.tname) || '其他') === category)
              .map((item, index) => (
                <Card
                  key={item.tname}
                  className="hover-lift"
                  sx={{ cursor: 'pointer', p: 2, borderLeft: 4, borderColor: categoryColor(index) }}
                  onClick={() => {
                    const query = filtersToQuery(buildDrillFilters({ tname: item.tname }));
                    navigate(`/videos?${query}`);
                  }}
                >
                  <Typography variant="subtitle1" noWrap>{item.tname}</Typography>
                  <Typography variant="caption" color="text.secondary" display="block">
                    视频 {item.value} 个 · 观看 {item.views} 次
                  </Typography>
                  <Box sx={{ height: 5, bgcolor: 'action.hover', borderRadius: 3, mt: 1 }}>
                    <Box sx={{ height: '100%', width: `${(item.value / maxValue) * 100}%`, bgcolor: categoryColor(index), borderRadius: 3 }} />
                  </Box>
                  <Chip size="small" sx={{ mt: 1 }} label={`收藏 ${item.fav}`} variant="outlined" />
                </Card>
              ))}
          </Box>
        </Box>
      ))}
    </Stack>
  );
}
