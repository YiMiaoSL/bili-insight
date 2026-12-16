import type { ReactNode } from 'react';
import { Box, Card, CardContent, Stack, Typography } from '@mui/material';
import {
  FolderRounded,
  GroupsRounded,
  SellRounded,
  StarRounded,
  VisibilityRounded,
} from '@mui/icons-material';
import type { Overview } from '../types';
import { formatNumber } from '../lib/filter';
import { CHART_COLORS } from '../theme';
import { useData } from '../store/DataContext';

interface OverviewCardsProps {
  overview?: Overview;
}

interface CardDef {
  label: string;
  value: string;
  hint: string;
  color: string;
  icon: ReactNode;
}

/** 五张核心指标卡：观看记录 / 收藏视频 / 收藏率 / 覆盖 UP 主 / 收藏夹。 */
export default function OverviewCards({ overview }: OverviewCardsProps): JSX.Element {
  const { overview: contextOverview } = useData();
  const data = overview ?? contextOverview;

  const cards: CardDef[] = [
    {
      label: '观看记录',
      value: formatNumber(data.viewCount),
      hint: `涉及 ${formatNumber(data.videoCount)} 个视频`,
      color: CHART_COLORS.view,
      icon: <VisibilityRounded />,
    },
    {
      label: '收藏视频',
      value: formatNumber(data.favVideoCount),
      hint: `共 ${formatNumber(data.favCount)} 条收藏记录`,
      color: CHART_COLORS.fav,
      icon: <StarRounded />,
    },
    {
      label: '收藏率',
      value: `${(data.favRate * 100).toFixed(1)}%`,
      hint: `平均观看进度 ${data.avgProgress}%`,
      color: CHART_COLORS.progress,
      icon: <SellRounded />,
    },
    {
      label: '覆盖 UP 主',
      value: formatNumber(data.uploaderCount),
      hint: `涉及 ${formatNumber(data.tagCount)} 个分区/标签`,
      color: CHART_COLORS.primary,
      icon: <GroupsRounded />,
    },
    {
      label: '收藏夹',
      value: formatNumber(data.folderCount),
      hint: '用于整理已收藏视频',
      color: CHART_COLORS.folder,
      icon: <FolderRounded />,
    },
  ];

  return (
    <Box className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
      {cards.map((card) => (
        <Card key={card.label} className="hover-lift">
          <CardContent sx={{ py: 2, '&:last-child': { pb: 2 } }}>
            <Stack direction="row" alignItems="center" spacing={1.5}>
              <Box
                sx={{
                  width: 42,
                  height: 42,
                  borderRadius: 2,
                  display: 'grid',
                  placeItems: 'center',
                  color: '#fff',
                  bgcolor: card.color,
                  flexShrink: 0,
                }}
              >
                {card.icon}
              </Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="caption" color="text.secondary" display="block">{card.label}</Typography>
                <Typography variant="h5" lineHeight={1.2} color="text.primary">{card.value}</Typography>
                <Typography variant="caption" color="text.secondary" noWrap display="block">{card.hint}</Typography>
              </Box>
            </Stack>
          </CardContent>
        </Card>
      ))}
    </Box>
  );
}
