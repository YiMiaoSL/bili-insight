import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, FormControlLabel, Stack, Switch, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import OverviewCards from '../components/OverviewCards';
import {
  FolderPieChart,
  HourlyChart,
  ProgressDonutChart,
  RadarChart,
  TagBarChart,
  TagHeatmap,
  TnameBarChart,
  TrendChart,
  UploaderRankChart,
  type DrillHandler,
} from '../components/charts';
import {
  computeFolderDistribution,
  computeHeatmap,
  computeHourlyDistribution,
  computeProgressDistribution,
  computeRadar,
  computeTagDistribution,
  computeTnameDistribution,
  computeTrend,
  computeUploaderRanking,
} from '../lib/analytics';
import { buildDrillFilters, filtersToQuery } from '../lib/filter';
import { GRANULARITY_LABEL } from '../types';
import type { FilterState, Granularity } from '../types';
import { useData } from '../store/DataContext';

/** 统计分析页：概览 + 新图表体系，全部支持下钻。 */
export default function AnalyticsPage(): JSX.Element {
  const { dataset, videoVMs, overview } = useData();
  const navigate = useNavigate();
  const [granularity, setGranularity] = useState<Granularity>('week');
  const [showAdvanced, setShowAdvanced] = useState(true);

  const trend = useMemo(() => computeTrend(dataset, granularity), [dataset, granularity]);
  const hourly = useMemo(() => computeHourlyDistribution(dataset), [dataset]);
  const progress = useMemo(() => computeProgressDistribution(videoVMs), [videoVMs]);
  const tnames = useMemo(() => computeTnameDistribution(videoVMs), [videoVMs]);
  const tags = useMemo(() => computeTagDistribution(videoVMs, dataset), [videoVMs, dataset]);
  const uploaders = useMemo(() => computeUploaderRanking(videoVMs, dataset, 10), [videoVMs, dataset]);
  const folders = useMemo(() => computeFolderDistribution(dataset), [dataset]);
  const radar = useMemo(() => computeRadar(videoVMs, dataset), [videoVMs, dataset]);
  const heatmap = useMemo(() => computeHeatmap(dataset, videoVMs, 6), [dataset, videoVMs]);

  const drill: DrillHandler = (patch: Partial<FilterState>): void => {
    const query = filtersToQuery(buildDrillFilters(patch));
    navigate(`/videos${query ? `?${query}` : ''}`);
  };

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h5" gutterBottom>统计分析</Typography>
        <Typography variant="body2" color="text.secondary">
          从时间、分区、UP主、收藏夹四个维度回顾你的观看与收藏行为；点击任意图表即可下钻到对应视频列表。
        </Typography>
      </Box>

      <OverviewCards overview={overview} />

      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" useFlexGap spacing={1}>
        <Typography variant="subtitle1">趋势粒度</Typography>
        <ToggleButtonGroup
          size="small" exclusive value={granularity}
          onChange={(_event, next: Granularity | null) => { if (next) setGranularity(next); }}
        >
          {(['day', 'week', 'month'] as Granularity[]).map((item) => (
            <ToggleButton key={item} value={item}>{GRANULARITY_LABEL[item]}</ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Stack>

      <TrendChart data={trend} granularity={granularity} onDrill={drill} />

      <Box className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <HourlyChart data={hourly} onDrill={drill} />
        <ProgressDonutChart data={progress} onDrill={drill} />
        <TnameBarChart data={tnames} onDrill={drill} />
        <UploaderRankChart data={uploaders} onDrill={drill} />
        <FolderPieChart data={folders} onDrill={drill} />
        {/* B站接口不返回视频标签，采集数据的 tags 恒为空；仅在导入含标签的数据时展示此卡 */}
        {tags.length > 0 && <TagBarChart data={tags} onDrill={drill} />}
      </Box>

      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="subtitle1">进阶洞察</Typography>
        <FormControlLabel
          control={<Switch checked={showAdvanced} onChange={(event) => setShowAdvanced(event.target.checked)} />}
          label="显示雷达图与热力图"
        />
      </Stack>

      {showAdvanced && (
        <Box className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <RadarChart data={radar} />
          <TagHeatmap data={heatmap} onDrill={drill} />
        </Box>
      )}
    </Stack>
  );
}
