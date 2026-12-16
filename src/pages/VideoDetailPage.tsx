import { useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  LinearProgress,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import { ArrowBackRounded, OpenInNewRounded, StarRounded, VisibilityRounded } from '@mui/icons-material';
import { coverGradient } from '../components/VideoCard';
import { STATUS_LABEL } from '../types';
import { formatDate } from '../lib/filter';
import { CHART_COLORS } from '../theme';
import { useData } from '../store/DataContext';

/** 单视频详情：基础信息、观看/收藏时间线、进度。 */
export default function VideoDetailPage(): JSX.Element {
  const { bvid } = useParams<{ bvid: string }>();
  const { dataset, videoVMs } = useData();
  const navigate = useNavigate();
  const [imageFailed, setImageFailed] = useState(false);
  const video = videoVMs.find((item) => item.bvid === bvid);

  if (!video) {
    return (
      <Paper className="empty-state">
        <Typography variant="h6">没有找到这个视频</Typography>
        <Typography variant="body2" color="text.secondary">BV 号：{bvid ?? '未知'}，可能已被清空或从未导入。</Typography>
        <Button variant="contained" onClick={() => navigate('/videos')}>返回视频库</Button>
      </Paper>
    );
  }

  const views = dataset.views.filter((item) => item.bvid === video.bvid).sort((a, b) => b.view_time - a.view_time);
  const favs = dataset.favorites.filter((item) => item.bvid === video.bvid).sort((a, b) => b.fav_time - a.fav_time);

  const timeline: Array<{ id: number; icon: ReactNode; text: string; time: number }> = [
    ...views.map((item) => ({
      id: item.id,
      icon: <VisibilityRounded sx={{ color: CHART_COLORS.view }} />,
      text: `观看 · 进度 ${item.progress}% · ${item.device}`,
      time: item.view_time,
    })),
    ...favs.map((item) => ({
      id: item.id + 1000000,
      icon: <StarRounded sx={{ color: CHART_COLORS.fav }} />,
      text: `收藏 · ${dataset.folders.find((folder) => folder.id === item.folder_id)?.name ?? `收藏夹 ${item.folder_id}`}`,
      time: item.fav_time,
    })),
  ].sort((a, b) => b.time - a.time);

  return (
    <Stack spacing={3}>
      <Button startIcon={<ArrowBackRounded />} sx={{ alignSelf: 'flex-start' }} onClick={() => navigate('/videos')}>返回视频库</Button>

      <Card>
        <Box className="cover-placeholder" sx={{ width: '100%', aspectRatio: { xs: '16 / 9', md: '21 / 6' }, background: coverGradient(video.bvid) }}>
          {video.cover && !imageFailed && (
            <Box component="img" src={video.cover} alt={video.title} onError={() => setImageFailed(true)}
              sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
          )}
          {video.favTime > 0 && (
            <Chip label={`收藏于 ${formatDate(video.favTime)}`} sx={{ position: 'absolute', left: 16, bottom: 16, bgcolor: CHART_COLORS.fav, color: '#fff' }} />
          )}
        </Box>
        <CardContent>
          <Typography variant="h5" gutterBottom>{video.title}</Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap alignItems="center">
            <Chip size="small" label={`UP主：${video.uploader?.name ?? '未知 UP 主'}`} />
            <Chip size="small" variant="outlined" label={`分区：${video.tname || '未分类'}`} />
            <Chip size="small" variant="outlined" label={`BV号：${video.bvid}`} />
            <Chip size="small" variant="outlined" label={`发布于 ${formatDate(video.pubdate, 'YYYY-MM-DD')}`} />
            <Chip size="small" variant="outlined" label={`状态：${STATUS_LABEL[video.status]}`} />
            {video.invalid && <Chip size="small" color="warning" label="已失效" />}
          </Stack>

          <Divider sx={{ my: 2 }} />

          <Box className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              { label: '观看次数', value: String(video.viewCount), color: CHART_COLORS.view },
              { label: '最高进度', value: `${video.maxProgress}%`, color: CHART_COLORS.progress },
              { label: '平均进度', value: `${video.avgProgress}%`, color: CHART_COLORS.folder },
              { label: '收藏夹', value: video.folder?.name ?? '未收藏', color: CHART_COLORS.fav },
            ].map((item) => (
              <Paper key={item.label} variant="outlined" sx={{ p: 2, borderTop: 3, borderColor: item.color }}>
                <Typography variant="caption" color="text.secondary" display="block">{item.label}</Typography>
                <Typography variant="subtitle2" noWrap>{item.value}</Typography>
              </Paper>
            ))}
          </Box>

          <Box sx={{ mt: 2 }}>
            <Typography variant="caption" color="text.secondary">最高观看进度 {video.maxProgress}%</Typography>
            <LinearProgress variant="determinate" value={video.maxProgress} sx={{ height: 6, borderRadius: 3, mt: 0.5 }} />
          </Box>

          <Divider sx={{ my: 2 }} />

          <Typography variant="subtitle2" gutterBottom>分区标签</Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {video.tags.length > 0 ? (
              video.tags.map((tag) => (
                <Chip key={tag.id} size="small" color="primary" variant="outlined"
                  label={`${tag.name}（${tag.category}）`} onClick={() => navigate(`/videos?tag=${tag.id}`)} />
              ))
            ) : (
              <Typography variant="body2" color="text.secondary">该视频无额外标签，按分区「{video.tname || '未分类'}」归类</Typography>
            )}
          </Stack>

          <Button variant="contained" startIcon={<OpenInNewRounded />} sx={{ mt: 3 }}
            href={`https://www.bilibili.com/video/${video.bvid}`} target="_blank" rel="noopener noreferrer">
            去 B站观看原视频
          </Button>
        </CardContent>
      </Card>

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography variant="subtitle1" gutterBottom>行为时间线</Typography>
        {timeline.length === 0 ? (
          <Box className="empty-state"><Typography variant="body2" color="text.secondary">暂无记录</Typography></Box>
        ) : (
          <List dense>
            {timeline.map((item) => (
              <ListItem key={item.id} divider>
                <ListItemIcon sx={{ minWidth: 36 }}>{item.icon}</ListItemIcon>
                <ListItemText primary={item.text} secondary={`时间：${formatDate(item.time)}`} />
              </ListItem>
            ))}
          </List>
        )}
      </Paper>
    </Stack>
  );
}
