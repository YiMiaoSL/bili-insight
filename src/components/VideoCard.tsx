import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Card, CardContent, Chip, LinearProgress, Stack, TableCell, TableRow, Tooltip, Typography } from '@mui/material';
import { BlockRounded, StarRounded, VisibilityRounded } from '@mui/icons-material';
import type { VideoVM } from '../types';
import { STATUS_LABEL } from '../types';
import { formatDate, formatNumber } from '../lib/filter';
import { CHART_COLORS } from '../theme';

/** bvid 哈希 → 确定性渐变背景，离线也可正常展示。 */
export function coverGradient(bvid: string): string {
  let hash = 2166136261;
  for (let i = 0; i < bvid.length; i += 1) {
    hash ^= bvid.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hueA = Math.abs(hash) % 360;
  const hueB = (hueA + 48 + (Math.abs(hash) % 40)) % 360;
  return `linear-gradient(135deg, hsl(${hueA} 72% 62%) 0%, hsl(${hueB} 68% 48%) 100%)`;
}

interface VideoCardProps {
  video: VideoVM;
}

/** 视频卡片视图。 */
export function VideoCard({ video }: VideoCardProps): JSX.Element {
  const navigate = useNavigate();
  const [imageFailed, setImageFailed] = useState(false);
  const showCover = Boolean(video.cover) && !imageFailed;

  return (
    <Card className="hover-lift" sx={{ height: '100%', display: 'flex', flexDirection: 'column', cursor: 'pointer' }} onClick={() => navigate(`/videos/${video.bvid}`)}>
      <Box className="cover-placeholder" sx={{ width: '100%', aspectRatio: '16 / 9', background: coverGradient(video.bvid) }}>
        {showCover && (
          <Box
            component="img"
            src={video.cover}
            alt={video.title}
            loading="lazy"
            onError={() => setImageFailed(true)}
            sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
          />
        )}
        {video.favTime > 0 && (
          <Chip
            size="small"
            icon={<StarRounded />}
            label="已收藏"
            sx={{ position: 'absolute', top: 8, right: 8, bgcolor: CHART_COLORS.fav, color: '#fff' }}
          />
        )}
        {video.invalid && (
          <Chip
            size="small"
            icon={<BlockRounded />}
            label="已失效"
            sx={{ position: 'absolute', bottom: 8, left: 8, bgcolor: 'rgba(0,0,0,.65)', color: '#fff' }}
          />
        )}
        <Chip
          size="small"
          label={Math.floor(video.duration / 60) + ':' + String(video.duration % 60).padStart(2, '0')}
          sx={{ position: 'absolute', bottom: 8, right: 8, bgcolor: 'rgba(0,0,0,.6)', color: '#fff' }}
        />
      </Box>

      <CardContent sx={{ flexGrow: 1, py: 1.5, '&:last-child': { pb: 1.5 } }}>
        <Tooltip title={video.title} placement="top">
          <Typography variant="subtitle2" sx={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', minHeight: 42, lineHeight: 1.4 }}>
            {video.title}
          </Typography>
        </Tooltip>
        <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>
          UP：{video.uploader?.name ?? '未知 UP 主'} · {video.tname || '未分类'}
        </Typography>

        <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
          <Chip size="small" variant="outlined" icon={<VisibilityRounded />} label={`观看 ${video.viewCount}`} sx={{ color: CHART_COLORS.view, borderColor: CHART_COLORS.view, fontSize: 11, height: 24 }} />
          {video.favTime > 0 && (
            <Chip size="small" variant="outlined" icon={<StarRounded />} label={video.folder?.name ?? '已收藏'} sx={{ color: CHART_COLORS.fav, borderColor: CHART_COLORS.fav, fontSize: 11, height: 24 }} />
          )}
        </Stack>

        <Box sx={{ mt: 1 }}>
          <Stack direction="row" justifyContent="space-between">
            <Typography variant="caption" color="text.secondary">观看进度 {video.maxProgress}%</Typography>
            <Typography variant="caption" color="text.secondary">{STATUS_LABEL[video.status]}</Typography>
          </Stack>
          <LinearProgress variant="determinate" value={video.maxProgress} sx={{ height: 5, borderRadius: 3, mt: 0.5 }} />
        </Box>
      </CardContent>
    </Card>
  );
}

interface VideoRowProps {
  video: VideoVM;
}

/** 视频表格行视图。 */
export function VideoRow({ video }: VideoRowProps): JSX.Element {
  const navigate = useNavigate();
  return (
    <TableRow hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/videos/${video.bvid}`)}>
      <TableCell sx={{ minWidth: 260 }}>
        <Stack direction="row" spacing={1} alignItems="center">
          {video.favTime > 0 && <StarRounded sx={{ color: CHART_COLORS.fav, fontSize: 18 }} />}
          <Typography variant="body2" noWrap>{video.title}</Typography>
          {video.invalid && <Chip size="small" label="已失效" />}
        </Stack>
      </TableCell>
      <TableCell>{video.uploader?.name ?? '未知'}</TableCell>
      <TableCell>{video.tname || '未分类'}</TableCell>
      <TableCell align="right">{formatNumber(video.viewCount)}</TableCell>
      <TableCell align="right">{video.maxProgress}%</TableCell>
      <TableCell>{STATUS_LABEL[video.status]}</TableCell>
      <TableCell>{formatDate(video.lastActionTime > 0 ? video.lastActionTime : video.pubdate, 'YYYY-MM-DD')}</TableCell>
      <TableCell><Typography variant="caption" color="text.secondary">{video.bvid}</Typography></TableCell>
    </TableRow>
  );
}

export default VideoCard;
