import type { ReactNode } from 'react';
import dayjs from 'dayjs';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar as ReRadar,
  RadarChart as ReRadarChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { Box, Paper, Typography } from '@mui/material';
import LightbulbOutlined from '@mui/icons-material/LightbulbOutlined';
import type {
  FilterState,
  FolderDatum,
  Granularity,
  HeatmapDatum,
  HourDatum,
  ProgressSlice,
  RadarDatum,
  TagDatum,
  TnameDatum,
  TrendPoint,
  UploaderDatum,
} from '../types';
import { buildInsight, computeFolderRankData, TREND_POINT_LIMIT } from '../lib/analytics';
import { formatNumber } from '../lib/filter';
import { categoryColor, CHART_COLORS } from '../theme';

export type DrillHandler = (patch: Partial<FilterState>) => void;

interface ChartCardProps {
  title: string;
  subtitle?: string;
  insight: string;
  children: ReactNode;
  action?: ReactNode;
}

/** 统一图表容器：标题 + 洞察文案 + 图表主体。 */
export function ChartCard({ title, subtitle, insight, children, action }: ChartCardProps): JSX.Element {
  return (
    <Paper variant="outlined" sx={{ p: 2, height: '100%' }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1, mb: 1 }}>
        <Box>
          <Typography variant="subtitle1">{title}</Typography>
          {subtitle && <Typography variant="caption" color="text.secondary">{subtitle}</Typography>}
        </Box>
        {action}
      </Box>
      <Box sx={{ height: 300, width: '100%' }}>{children}</Box>
      <Box sx={{ mt: 1, display: 'flex', gap: 0.8, alignItems: 'flex-start', color: 'text.secondary' }}>
        <LightbulbOutlined sx={{ fontSize: 16, flexShrink: 0, mt: 0.15, color: CHART_COLORS.progress }} />
        <Typography variant="caption" sx={{ lineHeight: 1.6 }}>{insight}</Typography>
      </Box>
    </Paper>
  );
}

function payloadOf(data: unknown): Record<string, unknown> | null {
  if (!data || typeof data !== 'object') return null;
  const candidate = data as { payload?: unknown; activePayload?: unknown[] };
  if (Array.isArray(candidate.activePayload) && candidate.activePayload.length > 0) {
    const first = candidate.activePayload[0] as { payload?: unknown };
    if (first && first.payload && typeof first.payload === 'object') {
      return first.payload as Record<string, unknown>;
    }
  }
  if (candidate.payload && typeof candidate.payload === 'object') {
    return candidate.payload as Record<string, unknown>;
  }
  return candidate as Record<string, unknown>;
}

function numberField(record: Record<string, unknown>, key: string): number {
  const value = Number(record[key]);
  return Number.isFinite(value) ? value : 0;
}

function shortLabel(name: string, maxChars = 12): string {
  const chars = Array.from(name);
  return chars.length > maxChars ? `${chars.slice(0, maxChars).join('')}…` : name;
}

function Empty({ message = '暂无数据' }: { message?: string }): JSX.Element {
  return <Box className="empty-state"><Typography variant="body2" color="text.secondary">{message}</Typography></Box>;
}

/** 观看/收藏趋势折线。 */
export function TrendChart({
  data,
  granularity,
  onDrill,
}: {
  data: TrendPoint[];
  granularity: Granularity;
  onDrill: DrillHandler;
}): JSX.Element {
  const granularityText = granularity === 'day' ? '按日' : granularity === 'week' ? '按周' : '按月';
  const truncated = data.length >= TREND_POINT_LIMIT[granularity];
  const subtitle = `${granularityText}统计，点击数据点下钻` +
    (truncated ? `，仅显示最近 ${data.length} 个时间桶` : '');
  return (
    <ChartCard
      title="观看与收藏趋势"
      subtitle={subtitle}
      insight={buildInsight('trend', data)}
    >
      {data.length === 0 ? <Empty /> : (
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 10, right: 16, left: -12, bottom: 4 }} onClick={(state: unknown) => {
            const payload = payloadOf(state);
            if (!payload) return;
            const from = numberField(payload, 'startTs');
            const to = numberField(payload, 'endTs');
            if (from > 0 && to >= from) onDrill({ timeRange: { from, to } });
          }}>
            <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
            <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
            <Tooltip formatter={(value: number | string) => `${formatNumber(Number(value))} 次`} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Line type="monotone" dataKey="view" name="观看" stroke={CHART_COLORS.view} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
            <Line type="monotone" dataKey="fav" name="收藏" stroke={CHART_COLORS.fav} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
          </LineChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}

/** 行为时段分布（24 小时）：无观看但有收藏时标题自适应。 */
export function HourlyChart({ data, onDrill }: { data: HourDatum[]; onDrill: DrillHandler }): JSX.Element {
  const viewTotal = data.reduce((sum, point) => sum + point.view, 0);
  const favTotal = data.reduce((sum, point) => sum + point.fav, 0);
  const title = viewTotal === 0 && favTotal > 0 ? '行为时段分布（收藏）' : '观看时段分布';
  return (
    <ChartCard
      title={title}
      subtitle="按行为发生的小时统计，点击柱形下钻到该时段视频"
      insight={buildInsight('hourly', data)}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
          <XAxis dataKey="label" tick={{ fontSize: 9 }} interval={1} />
          <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
          <Tooltip formatter={(value: number | string) => `${formatNumber(Number(value))} 次`} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Bar dataKey="view" name="观看" fill={CHART_COLORS.view} radius={[3, 3, 0, 0]} onClick={(state: unknown) => {
            const payload = payloadOf(state);
            if (!payload) return;
            // 时段时间范围不便跨日期筛选，这里下钻到观看类型列表。
            onDrill({ types: ['view'] });
          }} />
          <Bar dataKey="fav" name="收藏" fill={CHART_COLORS.fav} radius={[3, 3, 0, 0]} onClick={() => onDrill({ types: ['fav'] })} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

/** 观看完成度分布环形图。 */
export function ProgressDonutChart({ data, onDrill }: { data: ProgressSlice[]; onDrill: DrillHandler }): JSX.Element {
  const total = data.reduce((sum, slice) => sum + slice.value, 0);
  const colors = [CHART_COLORS.view, CHART_COLORS.progress, CHART_COLORS.folder, CHART_COLORS.other];
  return (
    <ChartCard title="观看完成度" subtitle="按每个视频的最高观看进度分桶，点击下钻" insight={buildInsight('progress', data)}>
      {total === 0 ? <Empty message="暂无观看完成度数据（观看历史为空或未采集）" /> : (
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius={62}
              outerRadius={100}
              paddingAngle={2}
              onClick={(state: unknown) => {
                const payload = payloadOf(state);
                if (!payload) return;
                const progressMap: Record<string, number> = { watched: 90, most: 60, half: 30, little: 1 };
                const key = String(payload.key ?? '');
                if (key in progressMap) onDrill({ minProgress: progressMap[key] });
              }}
              label={(entry: unknown) => {
                const payload = payloadOf(entry);
                if (!payload || total === 0) return '';
                return `${String(payload.name ?? '')} ${((numberField(payload, 'value') / total) * 100).toFixed(0)}%`;
              }}
              labelLine={{ stroke: CHART_COLORS.grid }}
            >
              {data.map((slice, index) => <Cell key={slice.key} fill={colors[index % colors.length]} />)}
            </Pie>
            <Tooltip formatter={(value: number | string, name: string) => [`${formatNumber(Number(value))} 个视频`, name]} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
          </PieChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}

/** 分区（tname）分布条形图。未分类已由统计层固定在末尾。 */
export function TnameBarChart({ data, onDrill }: { data: TnameDatum[]; onDrill: DrillHandler }): JSX.Element {
  return (
    <ChartCard title="分区分布" subtitle="按视频数排序（B站 tname），点击下钻" insight={buildInsight('tname', data)}>
      {data.length === 0 ? <Empty /> : (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data.slice(0, 10)} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
            <XAxis dataKey="tname" tick={{ fontSize: 11 }} interval={0} angle={-20} textAnchor="end" height={58} />
            <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
            <Tooltip formatter={(value: number | string) => `${formatNumber(Number(value))} 个视频`} />
            <Bar dataKey="value" name="视频数" fill={CHART_COLORS.primary} radius={[4, 4, 0, 0]} onClick={(state: unknown) => {
              const payload = payloadOf(state);
              if (payload) onDrill({ tname: String(payload.tname ?? '') });
            }} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}

/** 标签分布条形图（B站接口不返回标签，仅第三方导入携带 tag_ids 时有数据）。 */
export function TagBarChart({ data, onDrill }: { data: TagDatum[]; onDrill: DrillHandler }): JSX.Element {
  return (
    <ChartCard title="标签分布" subtitle="导入携带标签时展示，点击下钻" insight={buildInsight('tag', data)}>
      {data.length === 0 ? <Empty message="B站接口不提供视频标签，此图仅在导入含标签的数据时显示" /> : (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data.slice(0, 10)} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
            <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-20} textAnchor="end" height={58} />
            <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
            <Tooltip formatter={(value: number | string) => `${formatNumber(Number(value))} 个视频`} />
            <Bar dataKey="value" name="视频数" fill={CHART_COLORS.folder} radius={[4, 4, 0, 0]} onClick={(state: unknown) => {
              const payload = payloadOf(state);
              if (payload) onDrill({ tagId: numberField(payload, 'tagId') });
            }} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}

/** UP主热度排行：value = 观看 + 收藏，Tooltip 展示明细。 */
export function UploaderRankChart({ data, onDrill }: { data: UploaderDatum[]; onDrill: DrillHandler }): JSX.Element {
  return (
    <ChartCard title="UP主热度排行" subtitle="按观看+收藏热度排序，点击下钻" insight={buildInsight('uploader', data)}>
      {data.length === 0 ? <Empty /> : (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data.slice(0, 8)} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} horizontal={false} />
            <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
            <YAxis type="category" dataKey="name" width={92} tick={{ fontSize: 11 }} />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload || payload.length === 0) return null;
                const row = payload[0].payload as UploaderDatum;
                return (
                  <Paper variant="outlined" sx={{ px: 1.5, py: 1, boxShadow: 'none' }}>
                    <Typography variant="body2">{row.name}</Typography>
                    <Typography variant="caption" display="block">
                      热度 {formatNumber(row.value)}（观看 {formatNumber(row.views)} / 收藏 {formatNumber(row.favs)}）
                    </Typography>
                    <Typography variant="caption" display="block">视频 {formatNumber(row.videoCount)} 个</Typography>
                  </Paper>
                );
              }}
            />
            <Bar dataKey="value" name="热度" fill={CHART_COLORS.view} radius={[0, 4, 4, 0]} onClick={(state: unknown) => {
              const payload = payloadOf(state);
              if (payload) onDrill({ uploaderMid: numberField(payload, 'mid') });
            }} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}

interface FolderChartDatum {
  folderId: number;
  name: string;
  shortName: string;
  fullName: string;
  value: number;
  isOther: boolean;
}

/**
 * 收藏夹分布：Top 10 收藏夹 + 其他，水平条形图。
 * 100 个收藏夹再画饼图/标签会挤成一片，这里长名字截断并在 Tooltip 中显示全名。
 */
export function FolderPieChart({ data, onDrill }: { data: FolderDatum[]; onDrill: DrillHandler }): JSX.Element {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  const chartData: FolderChartDatum[] = computeFolderRankData(data, 10).map((item) => ({
    folderId: item.folderId,
    name: item.name,
    shortName: shortLabel(item.name),
    fullName: item.isOther ? `其余收藏夹（共 ${data.length - 10} 个）` : item.name,
    value: item.value,
    isOther: item.isOther,
  }));
  return (
    <ChartCard
      title="收藏夹分布"
      subtitle={`Top 10 收藏夹 + 其他，共 ${data.length} 个收藏夹，点击下钻`}
      insight={buildInsight('folder', data)}
    >
      {total === 0 ? <Empty /> : (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} horizontal={false} />
            <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
            <YAxis type="category" dataKey="shortName" width={118} tick={{ fontSize: 10 }} />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload || payload.length === 0) return null;
                const row = payload[0].payload as FolderChartDatum;
                return (
                  <Paper variant="outlined" sx={{ px: 1.5, py: 1, boxShadow: 'none' }}>
                    <Typography variant="body2">{row.fullName}</Typography>
                    <Typography variant="caption" display="block">{formatNumber(row.value)} 个视频</Typography>
                  </Paper>
                );
              }}
            />
            <Bar
              dataKey="value"
              name="收藏视频数"
              radius={[0, 4, 4, 0]}
              onClick={(state: unknown) => {
                const payload = payloadOf(state);
                if (!payload || payload.isOther === true) return;
                onDrill({ folderId: numberField(payload, 'folderId') });
              }}
            >
              {chartData.map((item, index) => (
                <Cell key={item.folderId || `other-${index}`} fill={item.isOther ? CHART_COLORS.other : categoryColor(index)} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}

/** 兴趣偏好雷达图（至少需要 3 个大类才能构成多边形）。 */
export function RadarChart({ data }: { data: RadarDatum[] }): JSX.Element {
  return (
    <ChartCard title="兴趣偏好雷达" subtitle="按 B站主分区大类归一化（0~100）" insight={buildInsight('radar', data)}>
      {data.length < 3 ? (
        <Empty message="可用的分区大类不足 3 个，无法绘制雷达图；补全分区后再来看看" />
      ) : (
        <ResponsiveContainer width="100%" height="100%">
          <ReRadarChart data={data} outerRadius="72%">
            <PolarGrid stroke={CHART_COLORS.grid} />
            <PolarAngleAxis dataKey="category" tick={{ fontSize: 12 }} />
            <PolarRadiusAxis angle={90} domain={[0, 100]} tick={{ fontSize: 10 }} />
            <ReRadar name="偏好强度" dataKey="value" stroke={CHART_COLORS.fav} fill={CHART_COLORS.fav} fillOpacity={0.35} />
            <Tooltip formatter={(value: number | string) => [`${value} / 100`, '偏好强度']} />
          </ReRadarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}

/** 分区 × 月份观看热力图。 */
export function TagHeatmap({ data, onDrill }: { data: HeatmapDatum[]; onDrill: DrillHandler }): JSX.Element {
  const max = Math.max(1, ...data.map((item) => item.value));
  const tnames = Array.from(new Set(data.map((item) => item.tname))).slice(0, 10);
  const displayed = data.filter((item) => tnames.includes(item.tname));
  return (
    <ChartCard title="分区 × 时间热力图" subtitle="每格表示该月该分区的观看次数，点击下钻" insight={buildInsight('heatmap', data)}>
      {displayed.length === 0 ? <Empty /> : (
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 8, right: 12, left: 8, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
            <XAxis type="category" dataKey="period" name="月份" tick={{ fontSize: 10 }} interval={0} allowDuplicatedCategory={false} />
            <YAxis type="category" dataKey="tname" name="分区" width={72} tick={{ fontSize: 10 }} allowDuplicatedCategory={false} />
            <ZAxis type="number" range={[260, 260]} />
            <Tooltip cursor={{ strokeDasharray: '3 3' }} formatter={(value: number | string, name: string) => [`${value} 次观看`, name]} />
            <Scatter
              name="观看次数"
              data={displayed}
              shape="square"
              onClick={(state: unknown) => {
                const payload = payloadOf(state);
                if (!payload) return;
                const period = String(payload.period ?? '');
                const tname = String(payload.tname ?? '');
                if (/^\d{4}-\d{2}$/.test(period)) {
                  onDrill({
                    tname,
                    timeRange: {
                      from: dayjs(`${period}-01`).startOf('month').unix(),
                      to: dayjs(`${period}-01`).endOf('month').unix(),
                    },
                  });
                }
              }}
            >
              {displayed.map((item, index) => (
                <Cell key={`${item.tname}-${item.period}-${index}`} fill={`rgba(0, 174, 236, ${(0.18 + (item.value / max) * 0.82).toFixed(2)})`} />
              ))}
            </Scatter>
          </ScatterChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}
