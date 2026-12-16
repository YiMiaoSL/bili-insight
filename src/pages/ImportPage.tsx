import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Paper,
  Snackbar,
  Stack,
  Tab,
  Tabs,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { useData } from '../store/DataContext';
import type { ImportPreview, MergeResult, RawImportData } from '../types';
import { formatNumber } from '../lib/filter';
import { mergeDataset, parseImportFile, validateRaw } from '../lib/import';
import { buildConsoleScript, fetchCollectFromApi, type CollectProgress } from '../lib/collector';

type Mode = 0 | 1 | 2;
type SubMode = 'script' | 'extension';

/** 数据采集 / 导入页：三种方式——本地文件、控制台脚本 / 浏览器扩展、Cookie API 直连。 */
export default function ImportPage(): JSX.Element {
  const { dataset, importData } = useData();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<Mode>(0);

  // 本地文件导入状态
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Cookie API 状态
  const [cookie, setCookie] = useState('');
  const [mid, setMid] = useState('');
  const [apiProgress, setApiProgress] = useState<CollectProgress | null>(null);
  const [apiLoading, setApiLoading] = useState(false);
  const [apiPreview, setApiPreview] = useState<ImportPreview | null>(null);

  // 方式二内的两种做法：直接复制脚本运行 / 安装浏览器扩展
  const [subMode, setSubMode] = useState<SubMode>('script');

  // 控制台脚本状态
  const [scriptMid, setScriptMid] = useState('');
  const [copied, setCopied] = useState(false);
  const script = useMemo(() => buildConsoleScript(Number(scriptMid) || 0), [scriptMid]);

  const predicted = useMemo<MergeResult | null>(
    () => (preview ? mergeDataset(dataset, preview.raw) : null),
    [preview, dataset],
  );
  const apiPredicted = useMemo<MergeResult | null>(
    () => (apiPreview ? mergeDataset(dataset, apiPreview.raw) : null),
    [apiPreview, dataset],
  );

  const handleFile = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError('');
    setPreview(null);
    try {
      setPreview(await parseImportFile(file));
    } catch (caught) {
      setError(`文件解析失败：${caught instanceof Error ? caught.message : '未知错误'}`);
    }
  };

  const confirmImport = (data: ImportPreview): void => {
    const result = importData(data);
    setNotice(`导入完成：新增 ${result.added} 条、更新 ${result.updated} 条、跳过 ${result.skipped} 条。`);
    navigate('/videos');
  };

  const handleApiCollect = async (): Promise<void> => {
    setError('');
    setApiPreview(null);
    setApiLoading(true);
    try {
      const raw: RawImportData = await fetchCollectFromApi(cookie, Number(mid), setApiProgress);
      setApiPreview(validateRaw(raw, 'json'));
    } catch (caught) {
      setError(
        `直连采集失败：${caught instanceof Error ? caught.message : '未知错误'}。` +
        '这通常是浏览器 CORS 拦截导致的，请改用「方式二：脚本 / 扩展采集」在 B站页面内采集。',
      );
    } finally {
      setApiLoading(false);
      setApiProgress(null);
    }
  };

  const copyScript = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(script);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('复制失败，请手动选中脚本文本复制。');
    }
  };

  const handleScriptFile = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError('');
    setPreview(null);
    try {
      setPreview(await parseImportFile(file));
      setMode(0);
      setNotice(`已读取脚本导出文件 ${file.name}，请在下方确认入库。`);
    } catch (caught) {
      setError(`文件解析失败：${caught instanceof Error ? caught.message : '未知错误'}`);
    }
  };

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h5" gutterBottom>数据采集 / 导入</Typography>
        <Typography variant="body2" color="text.secondary">
          本站只分析能稳定获取的「观看历史 + 收藏」。当前聚焦两类数据；点赞/投币因 B站仅有最近 20 条窗口，不予采集。
          所有数据只在本机浏览器内处理，不会上传到任何服务器。
        </Typography>
      </Box>

      <Alert severity="info">
        <strong>为什么优先「观看历史 + 收藏」？</strong>收藏接口可翻页取全量；历史接口可取约 90 天 / 1200 条。
        相比点赞/投币仅 20 条窗口，这两类数据才值得做长期趋势与偏好分析。
      </Alert>

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Tabs value={mode} onChange={(_event, value: Mode) => setMode(value)} centered>
          <Tab label="方式一 · 本地文件导入" />
          <Tab label="方式二 · 脚本 / 扩展采集（推荐）" />
          <Tab label="方式三 · Cookie 直连" />
        </Tabs>

        {/* 方式一：本地文件 */}
        {mode === 0 && (
          <Box sx={{ pt: 3 }}>
            <Stack spacing={2} alignItems="center">
              <Typography variant="body2">上传采集脚本导出的 JSON，或按约定格式的 CSV。</Typography>
              <input ref={inputRef} type="file" accept=".json,.csv,application/json,text/csv" onChange={handleFile} style={{ display: 'none' }} />
              <Button variant="contained" onClick={() => inputRef.current?.click()}>选择 JSON / CSV 文件</Button>
              <Typography variant="caption" color="text.secondary" textAlign="center">
                JSON 字段：videos / uploaders / tags / folders / views / favorites<br />
                CSV 需含 kind 列：video / uploader / tag / folder / view / fav
              </Typography>
            </Stack>
            {preview && (
              <Box sx={{ mt: 3 }}>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
                  <Chip label={`格式：${preview.format.toUpperCase()}`} color="primary" variant="outlined" />
                  <Chip label={`有效：${formatNumber(preview.validCount)}`} color="success" variant="outlined" />
                  <Chip label={`问题：${formatNumber(preview.invalidCount)}`} color={preview.invalidCount > 0 ? 'warning' : 'default'} variant="outlined" />
                  <Chip label={`观看 ${preview.raw.views.length}`} variant="outlined" />
                  <Chip label={`收藏 ${preview.raw.favorites.length}`} variant="outlined" />
                </Stack>
                {predicted && (
                  <Alert severity="info" sx={{ mb: 2 }}>
                    合并预览：新增 <strong>{predicted.added}</strong> 条、更新 <strong>{predicted.updated}</strong> 条、跳过 <strong>{predicted.skipped}</strong> 条。
                    {dataset.meta.isDemo && ' 当前为演示数据，首次真实导入会替换演示内容。'}
                  </Alert>
                )}
                {preview.issues.length > 0 && (
                  <TableContainer sx={{ maxHeight: 220, mb: 2 }}>
                    <Table size="small" stickyHeader>
                      <TableHead><TableRow><TableCell>行</TableCell><TableCell>字段</TableCell><TableCell>说明</TableCell></TableRow></TableHead>
                      <TableBody>
                        {preview.issues.slice(0, 50).map((issue, index) => (
                          <TableRow key={`${issue.row}-${issue.field}-${index}`}>
                            <TableCell>{issue.row}</TableCell>
                            <TableCell>{issue.field}</TableCell>
                            <TableCell>{issue.message}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                )}
                <Button variant="contained" onClick={() => confirmImport(preview)} disabled={preview.validCount === 0}>
                  确认入库
                </Button>
              </Box>
            )}
          </Box>
        )}

        {/* 方式二：页面内采集（A 直接复制脚本运行 / B 安装浏览器扩展） */}
        {mode === 1 && (
          <Box sx={{ pt: 3 }}>
            <Alert severity="success" sx={{ mb: 2 }}>
              这是<strong>最可靠</strong>的一类方式：在已登录的 B站页面内采集，同源请求不受 CORS 限制、Cookie 自动带上。
              下面两种做法任选其一，导出的 JSON 格式完全一致。
            </Alert>
            <Tabs
              value={subMode}
              onChange={(_event, value: SubMode) => setSubMode(value)}
              variant="fullWidth"
              sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}
            >
              <Tab label="A · 直接复制脚本运行" value="script" />
              <Tab label="B · 安装浏览器扩展" value="extension" />
            </Tabs>

            {/* A：保留原有的控制台脚本教程引导 */}
            {subMode === 'script' && (
              <Box>
                <ol style={{ margin: 0, paddingLeft: 22, lineHeight: 2 }}>
                  <li>填写你的 B站 UID（可留空，脚本会自动读取当前登录账号）。</li>
                  <li>点击「复制脚本」，打开并登录 bilibili.com，按 <strong>F12</strong> → <strong>Console / 控制台</strong>。</li>
                  <li>粘贴脚本并回车运行，等待采集完成，浏览器会自动下载 <code>bili-history-fav.json</code>。</li>
                  <li>回到本站方式一上传该文件，确认入库即可。</li>
                </ol>
                <Stack direction="row" spacing={2} alignItems="center" sx={{ my: 2 }}>
                  <TextField
                    size="small" label="B站 UID（可选）" value={scriptMid}
                    onChange={(event) => setScriptMid(event.target.value.replace(/\D/g, ''))}
                    placeholder="留空则自动读取当前账号" sx={{ maxWidth: 280 }}
                  />
                  <Button variant="contained" onClick={copyScript} disabled={copied}>
                    {copied ? '已复制 ✓' : '复制脚本'}
                  </Button>
                </Stack>
                <Paper variant="outlined" sx={{ p: 2, bgcolor: 'background.default' }}>
                  <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>采集脚本（可手动全选复制）</Typography>
                  <Box
                    component="pre"
                    sx={{ m: 0, maxHeight: 220, overflow: 'auto', fontSize: 11, whiteSpace: 'pre-wrap', wordBreak: 'break-all', userSelect: 'text' }}
                  >
                    {script}
                  </Box>
                </Paper>
                <Box sx={{ mt: 2 }}>
                  <Typography variant="body2" sx={{ mb: 1 }}>脚本已下载 JSON？也可在此直接选择：</Typography>
                  <input type="file" accept=".json,application/json" onChange={handleScriptFile} />
                </Box>
              </Box>
            )}

            {/* B：通过添加浏览器扩展实现数据采集 */}
            {subMode === 'extension' && (
              <Stack spacing={2}>
                <Alert severity="info">
                  适合不想每次手动粘贴脚本的场景：装一次扩展，之后点一下按钮即可采集，导出的 JSON 与上面的控制台脚本完全一致。
                </Alert>

                <Box>
                  <Typography variant="subtitle2" gutterBottom>① 安装扩展（一次即可）</Typography>
                  <ol style={{ margin: 0, paddingLeft: 22, lineHeight: 2 }}>
                    <li>点击下方「下载扩展包」得到 <code>bili-insight-extension.zip</code>，解压到一个固定文件夹；也可直接使用项目根目录下的 <code>browser-extension/</code> 目录。</li>
                    <li>地址栏打开 <code>chrome://extensions</code>（Edge 为 <code>edge://extensions</code>），打开右上角「开发者模式」。</li>
                    <li>点击「加载已解压的扩展程序」，选择解压后的 <strong>browser-extension 文件夹</strong>（不要直接选 zip）。</li>
                    <li>地址栏右侧出现粉色「币」图标，可点图钉固定到工具栏。</li>
                  </ol>
                  <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
                    <Button variant="contained" href="bili-insight-extension.zip" download>
                      下载扩展包（v1.0.3）
                    </Button>
                    <Typography variant="caption" color="text.secondary">
                      扩展源码与完整说明见 <code>browser-extension/README.md</code>
                    </Typography>
                  </Stack>
                </Box>

                <Box>
                  <Typography variant="subtitle2" gutterBottom>② 采集数据</Typography>
                  <ol style={{ margin: 0, paddingLeft: 22, lineHeight: 2 }}>
                    <li>在浏览器<strong>登录并停留在 bilibili.com</strong>（保持标签页在前台）。</li>
                    <li>点击扩展图标，弹窗显示「B站页面 ✓」后点击「开始采集」。</li>
                    <li>保持页面打开直到出现「完成 / 文件已下载」，确认统计里<strong>观看数 &gt; 0</strong>。</li>
                    <li>浏览器「下载」目录得到 <code>bili-insight-YYYYMMDD-HHMM.json</code>，回到本站方式一上传，或在下方直接选择该文件。</li>
                  </ol>
                </Box>

                <Box>
                  <Typography variant="subtitle2" gutterBottom>③ 注意事项</Typography>
                  <ul style={{ margin: 0, paddingLeft: 22, lineHeight: 2 }}>
                    <li>更新扩展后，在 <code>chrome://extensions</code> 点「重新加载」并刷新 B站页面，否则浏览器仍会用旧脚本。</li>
                    <li>采集中提示「触发风控已停止」属预期降级：观看 / 收藏完整保留，仅部分视频分区为「未分类」，可稍后重试一次。</li>
                    <li>收藏夹多时耗时数分钟，内置 1.2 秒/页限速、8 分钟超时保护；分区补全上限 600 条。</li>
                    <li>请确认使用 <strong>v1.0.3</strong>：旧版（≤ v1.0.2）存在观看数为 0、完成统计显示 0 等问题。</li>
                  </ul>
                </Box>

                <Box>
                  <Typography variant="body2" sx={{ mb: 1 }}>扩展已下载 JSON？可在此直接选择：</Typography>
                  <input type="file" accept=".json,application/json" onChange={handleScriptFile} />
                </Box>
              </Stack>
            )}
          </Box>
        )}

        {/* 方式三：Cookie 直连 */}
        {mode === 2 && (
          <Box sx={{ pt: 3 }}>
            <Alert severity="warning" sx={{ mb: 2 }}>
              本站直连 B站接口可能被浏览器 <strong>CORS</strong> 拦截而失败；且需填写登录 Cookie。若失败请改用方式二。
              本站不会保存 Cookie，仅在本次请求中使用。
            </Alert>
            <Stack spacing={2}>
              <TextField
                size="small" fullWidth label="B站 UID（mid）" value={mid}
                onChange={(event) => setMid(event.target.value.replace(/\D/g, ''))}
                placeholder="在 B站个人主页 URL 中的数字"
              />
              <TextField
                size="small" fullWidth multiline minRows={3} label="Cookie（至少包含 SESSDATA）" value={cookie}
                onChange={(event) => setCookie(event.target.value)}
                placeholder="SESSDATA=xxx; bili_jct=xxx; buvid3=xxx ..."
              />
              <Box>
                <Button variant="contained" onClick={handleApiCollect} disabled={apiLoading}>
                  {apiLoading ? <><CircularProgress size={16} sx={{ mr: 1 }} />采集中…</> : '开始直连采集'}
                </Button>
              </Box>
              {apiProgress && (
                <Alert severity="info">[{apiProgress.stage}] {apiProgress.detail}</Alert>
              )}
              {apiPreview && (
                <Box>
                  <Alert severity="success" sx={{ mb: 2 }}>
                    采集到 {apiPreview.raw.videos.length} 个视频 / {apiPreview.raw.views.length} 条观看 / {apiPreview.raw.favorites.length} 条收藏。
                  </Alert>
                  {apiPredicted && (
                    <Alert severity="info" sx={{ mb: 2 }}>
                      合并预览：新增 {apiPredicted.added}、更新 {apiPredicted.updated}、跳过 {apiPredicted.skipped}。
                    </Alert>
                  )}
                  <Button variant="contained" onClick={() => confirmImport(apiPreview)}>确认入库</Button>
                </Box>
              )}
            </Stack>
          </Box>
        )}
      </Paper>

      <Paper variant="outlined" sx={{ p: 3 }}>
        <Typography variant="subtitle1" gutterBottom>数据字段说明（统一 Schema）</Typography>
        <Typography variant="body2" color="text.secondary" component="div">
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            <li><code>views[]</code>：bvid、view_time（秒）、progress（0~100）、device（来源设备）。</li>
            <li><code>favorites[]</code>：bvid、fav_time（秒）、folder_id（收藏夹）。</li>
            <li><code>videos[]</code>：bvid、title、cover、duration、pubdate、uploader_mid、tname（分区）、tag_ids（可选）。</li>
            <li><code>uploaders[]</code>：mid、name、face；<code>folders[]</code>：id、name、total；<code>tags[]</code>（可选）。</li>
            <li>去重键：观看 = bvid + view_time；收藏 = bvid + folder_id；重复导入不会增长条数。</li>
          </ul>
        </Typography>
      </Paper>

      {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
      <Snackbar open={Boolean(notice)} autoHideDuration={5000} onClose={() => setNotice('')} message={notice} />
    </Stack>
  );
}
