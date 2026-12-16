import {
  Box,
  Button,
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Slider,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import dayjs from 'dayjs';
import type { FilterState, RecordType, Tag, Uploader, VideoStatus } from '../types';
import { RECORD_TYPE_LABEL, STATUS_LABEL } from '../types';
import { createEmptyFilters } from '../lib/filter';
import { CHART_COLORS } from '../theme';

interface FilterPanelProps {
  filters: FilterState;
  onChange: (next: FilterState) => void;
  uploaders: Uploader[];
  tags: Tag[];
  folders: Array<{ id: number; name: string }>;
  tnames: string[];
}

const CHECK_TYPES: RecordType[] = ['view', 'fav'];
const STATUSES: VideoStatus[] = ['favorited', 'watched'];

/** 左侧受控筛选面板。 */
export default function FilterPanel({ filters, onChange, uploaders, tags, folders, tnames }: FilterPanelProps): JSX.Element {
  const patch = (value: Partial<FilterState>): void => onChange({ ...filters, ...value });

  const toggleType = (type: RecordType): void => {
    const next = filters.types.includes(type)
      ? filters.types.filter((item) => item !== type)
      : [...filters.types, type];
    patch({ types: next });
  };

  const dateValue = (ts: number | undefined): string => (ts && ts > 0 ? dayjs.unix(ts).format('YYYY-MM-DD') : '');

  return (
    <Paper variant="outlined" sx={{ p: 2, position: { lg: 'sticky' }, top: { lg: 80 } }}>
      <Stack spacing={2}>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Typography variant="subtitle1">筛选条件</Typography>
          <Button size="small" onClick={() => onChange(createEmptyFilters())}>重置</Button>
        </Stack>

        <TextField
          size="small"
          fullWidth
          label="关键词（标题 / BV号 / 分区）"
          value={filters.keyword}
          onChange={(event) => patch({ keyword: event.target.value })}
        />

        <FormControl size="small" fullWidth>
          <InputLabel>UP 主</InputLabel>
          <Select
            value={filters.uploaderMid === null ? '' : String(filters.uploaderMid)}
            label="UP 主"
            onChange={(event) => {
              const raw = String(event.target.value);
              patch({ uploaderMid: raw ? Number(raw) : null });
            }}
          >
            <MenuItem value="">全部 UP 主</MenuItem>
            {uploaders.map((uploader) => (
              <MenuItem key={uploader.mid} value={String(uploader.mid)}>{uploader.name}</MenuItem>
            ))}
          </Select>
        </FormControl>

        <FormControl size="small" fullWidth>
          <InputLabel>分区（tname）</InputLabel>
          <Select
            value={filters.tname}
            label="分区（tname）"
            onChange={(event) => patch({ tname: String(event.target.value) })}
          >
            <MenuItem value="">全部分区</MenuItem>
            {tnames.map((tname) => (
              <MenuItem key={tname} value={tname}>{tname}</MenuItem>
            ))}
          </Select>
        </FormControl>

        {tags.length > 0 && (
          <FormControl size="small" fullWidth>
            <InputLabel>标签</InputLabel>
            <Select
              value={filters.tagId === null ? '' : String(filters.tagId)}
              label="标签"
              onChange={(event) => {
                const raw = String(event.target.value);
                patch({ tagId: raw ? Number(raw) : null });
              }}
            >
              <MenuItem value="">全部标签</MenuItem>
              {tags.map((tag) => (
                <MenuItem key={tag.id} value={String(tag.id)}>{tag.name}</MenuItem>
              ))}
            </Select>
          </FormControl>
        )}

        {folders.length > 0 && (
          <FormControl size="small" fullWidth>
            <InputLabel>收藏夹</InputLabel>
            <Select
              value={filters.folderId === null ? '' : String(filters.folderId)}
              label="收藏夹"
              onChange={(event) => {
                const raw = String(event.target.value);
                patch({ folderId: raw ? Number(raw) : null });
              }}
            >
              <MenuItem value="">全部收藏夹</MenuItem>
              {folders.map((folder) => (
                <MenuItem key={folder.id} value={String(folder.id)}>{folder.name}</MenuItem>
              ))}
            </Select>
          </FormControl>
        )}

        <Box>
          <Typography variant="caption" color="text.secondary">行为时间范围</Typography>
          <Stack direction="row" spacing={1} sx={{ mt: 0.5 }}>
            <TextField
              size="small" type="date" fullWidth
              value={dateValue(filters.timeRange?.from)}
              onChange={(event) => {
                const from = event.target.value ? dayjs(event.target.value).startOf('day').unix() : null;
                const to = filters.timeRange?.to ?? null;
                patch({ timeRange: from && to && to >= from ? { from, to } : from ? { from, to: from + 86_399 } : null });
              }}
              InputLabelProps={{ shrink: true }}
            />
            <TextField
              size="small" type="date" fullWidth
              value={dateValue(filters.timeRange?.to)}
              onChange={(event) => {
                const to = event.target.value ? dayjs(event.target.value).endOf('day').unix() : null;
                const from = filters.timeRange?.from ?? null;
                patch({ timeRange: to && from && to >= from ? { from, to } : to ? { from: to - 86_399, to } : null });
              }}
              InputLabelProps={{ shrink: true }}
            />
          </Stack>
        </Box>

        <Box>
          <Typography variant="caption" color="text.secondary">行为类型（满足任一）</Typography>
          <Stack direction="row" flexWrap="wrap" useFlexGap>
            {CHECK_TYPES.map((type) => (
              <FormControlLabel
                key={type}
                control={
                  <CheckboxLike
                    checked={filters.types.includes(type)}
                    onChange={() => toggleType(type)}
                    color={type === 'view' ? CHART_COLORS.view : CHART_COLORS.fav}
                  />
                }
                label={<Typography variant="body2">{RECORD_TYPE_LABEL[type]}</Typography>}
              />
            ))}
          </Stack>
        </Box>

        <FormControl size="small" fullWidth>
          <InputLabel>视频状态</InputLabel>
          <Select
            value={filters.status ?? ''}
            label="视频状态"
            onChange={(event) => patch({ status: (String(event.target.value) || null) as FilterState['status'] })}
          >
            <MenuItem value="">全部状态</MenuItem>
            {STATUSES.map((status) => (
              <MenuItem key={status} value={status}>{STATUS_LABEL[status]}</MenuItem>
            ))}
          </Select>
        </FormControl>

        <Box>
          <Typography variant="caption" color="text.secondary">最低观看进度：{filters.minProgress}%</Typography>
          <Slider
            size="small"
            value={filters.minProgress}
            min={0}
            max={100}
            step={10}
            onChange={(_event, value) => patch({ minProgress: Array.isArray(value) ? value[0] : value })}
            sx={{ color: CHART_COLORS.progress }}
          />
        </Box>

        {(filters.tname || filters.status || filters.minProgress > 0 || filters.folderId !== null) && (
          <Typography variant="caption" color="primary">当前含下钻筛选条件，点「重置」清除。</Typography>
        )}
      </Stack>
    </Paper>
  );
}

/** 轻量彩色勾选框，避免引入额外组件。 */
function CheckboxLike({ checked, onChange, color }: { checked: boolean; onChange: () => void; color: string }): JSX.Element {
  return (
    <Switch
      size="small"
      checked={checked}
      onChange={onChange}
      sx={{
        '& .MuiSwitch-switchBase.Mui-checked': { color },
        '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': { backgroundColor: color },
      }}
    />
  );
}
