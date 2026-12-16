import type { RawImportData, Uploader, Video } from '../types';

/**
 * B站数据采集模块。
 *
 * 可稳定获取的两类数据：
 * - 收藏：/x/v3/fav/folder/created/list-all + /x/v3/fav/resource/list（可翻页取全量）
 * - 历史：/x/web-interface/history/cursor（约 90 天 / 1200 条，滚动游标翻页）
 *
 * 关键接口事实（已按真实返回结构校正）：
 * - history list 项的 bvid 在 `item.history.bvid`，UP 主在 `author_mid/author_name/author_face`，
 *   子分区名在 `tag_name`；旧版误读顶层 `bvid/owner/tname` 导致观看记录全部丢失。
 * - fav resource 的 medias 没有 tname/tid，分区只能靠历史 `tag_name` 或按 bvid 补全。
 * - view 接口返回 `data.tid`，`data.tname` 可能为空，需用静态分区表兜底。
 *
 * 三种采集途径（扩展主脚本 / 控制台脚本 / Cookie API 直连）共用本文件的解析约定；
 * 浏览器扩展脚本因为运行在隔离上下文，复制同样的纯函数逻辑，行为保持一致。
 */

export interface CollectProgress {
  stage: string;
  detail: string;
}

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

/** 分区补全上限：避免 3000+ 收藏视频全部请求 view 接口触发风控。 */
export const TNAME_COMPLETION_LIMIT = 600;
/** 分区补全并发数。 */
export const TNAME_COMPLETION_CONCURRENCY = 3;
/** 每批补全之间的间隔（毫秒）。 */
export const TNAME_COMPLETION_BATCH_DELAY_MS = 200;

/**
 * B站经典 tid → tname 静态映射（公开分区表，覆盖常见主分区与二级分区）。
 * view 接口 tid 有值但 tname 为空时用它兜底；查不到的保持「未分类」。
 */
export const TID_TO_TNAME: Readonly<Record<number, string>> = Object.freeze({
  1: '动画', 24: 'MAD·AMV', 25: 'MMD·3D', 47: '同人·手书', 257: '配音',
  210: '手办·模玩', 86: '特摄', 253: '动漫杂谈', 27: '动画综合',
  13: '番剧', 51: '番剧资讯', 152: '官方延伸', 32: '完结动画', 33: '连载动画',
  167: '国创', 153: '国产动画', 168: '国产原创相关', 169: '布袋戏', 170: '国创资讯', 195: '动态漫·广播剧',
  3: '音乐', 28: '原创音乐', 29: '音乐现场', 31: '翻唱', 59: '演奏', 243: '乐评盘点',
  30: 'VOCALOID·UTAU', 193: 'MV', 266: '音乐粉丝饭拍', 265: 'AI音乐', 267: '电台',
  244: '音乐教学', 130: '音乐综合', 194: '电音',
  129: '舞蹈', 20: '宅舞', 198: '街舞', 199: '明星舞蹈', 200: '国风舞蹈',
  255: '颜值·网红舞', 154: '舞蹈综合', 156: '舞蹈教程',
  4: '游戏', 17: '单机游戏', 171: '电子竞技', 172: '手机游戏', 65: '网络游戏',
  173: '桌游棋牌', 121: 'GMV', 136: '音游', 19: 'Mugen',
  36: '知识', 201: '科学科普', 124: '社科·法律·心理', 228: '人文历史', 207: '财经商业',
  208: '校园学习', 209: '职业职场', 229: '设计·创意', 122: '野生技术协会',
  188: '科技', 95: '数码', 230: '软件应用', 231: '计算机技术', 232: '科工机械', 233: '极客DIY',
  234: '运动', 235: '篮球', 249: '足球', 164: '健身', 236: '竞技体育', 237: '运动文化', 238: '运动综合',
  223: '汽车', 258: '汽车知识科普', 227: '购车攻略', 247: '新能源车', 245: '赛车',
  246: '改装玩车', 240: '摩托车', 248: '房车', 176: '汽车生活', 224: '汽车文化', 225: '汽车极客', 226: '智能出行',
  160: '生活', 138: '搞笑', 254: '亲子', 250: '出行', 251: '三农', 239: '家居房产',
  161: '手工', 162: '绘画', 21: '日常', 76: '美食制作', 75: '动物综合', 163: '运动', 174: '生活其他',
  211: '美食', 212: '美食侦探', 213: '美食测评', 214: '田园美食', 215: '美食记录',
  217: '动物圈', 218: '喵星人', 219: '汪星人', 222: '小宠异宠', 221: '野生动物', 220: '动物二创',
  119: '鬼畜', 22: '鬼畜调教', 26: '音MAD', 126: '人力VOCALOID', 216: '鬼畜剧场', 127: '教程演示',
  155: '时尚', 157: '美妆护肤', 252: '仿妆cos', 158: '穿搭', 159: '时尚潮流', 192: '风尚标',
  202: '资讯', 203: '热点', 204: '环球', 205: '社会', 206: '资讯综合',
  165: '广告', 166: '广告',
  5: '娱乐', 241: '娱乐杂谈', 262: 'CP安利', 263: '颜值安利', 242: '娱乐粉丝创作', 264: '娱乐资讯',
  137: '明星综合', 71: '综艺', 131: 'Korea相关',
  181: '影视', 182: '影视杂谈', 183: '影视剪辑', 260: '影视整活', 259: 'AI影像',
  184: '预告·资讯', 85: '小剧场', 256: '短片', 261: '影视综合',
  177: '纪录片', 37: '人文·历史', 178: '科学·探索·自然', 179: '军事', 180: '社会·美食·旅行',
  23: '电影', 147: '华语电影', 145: '欧美电影', 146: '日本电影', 83: '其他国家',
  11: '电视剧', 185: '国产剧', 187: '海外剧',
});

/** tid → tname，找不到返回空串（调用方保持「未分类」）。 */
export function tnameFromTid(tid: number): string {
  return TID_TO_TNAME[tid] ?? '';
}

/* ========== 纯解析函数：三条采集路径与测试共用约定 ========== */

/** 历史游标（接口使用 max / view_at / business 三元组）。 */
export interface HistoryCursor {
  max: number;
  viewAt: number;
  business: string;
}

/** 首屏游标：只传 max=0 / view_at=0 / ps=20 / type=archive，不传 business。 */
export const FIRST_HISTORY_CURSOR: HistoryCursor = Object.freeze({ max: 0, viewAt: 0, business: '' });

export interface HistoryCursorData {
  list: Record<string, unknown>[];
  cursor: HistoryCursor | null;
}

/** 解析后的历史条目（把嵌套字段摊平）。 */
export interface ParsedHistoryItem {
  bvid: string;
  aid: number;
  title: string;
  cover: string;
  duration: number;
  pubdate: number;
  uploader: { mid: number; name: string; face: string };
  tname: string;
  viewTime: number;
  progress: number;
  device: string;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function toRecords(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.filter((item): item is Record<string, unknown> => Boolean(asRecord(item)))
    : [];
}

function toText(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

function toNumber(value: unknown): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

/** 读 /x/web-interface/history/cursor 的 data，统一 list 与 cursor 的结构。 */
export function readHistoryCursor(data: unknown): HistoryCursorData {
  const root = asRecord(data) ?? {};
  const rawCursor = asRecord(root.cursor);
  const cursor: HistoryCursor | null = rawCursor
    ? {
        max: toNumber(rawCursor.max),
        viewAt: toNumber(rawCursor.view_at),
        business: toText(rawCursor.business),
      }
    : null;
  return { list: toRecords(root.list), cursor };
}

/**
 * 解析 history list 项。真实结构：
 * `{ title, cover, author_name, author_face, author_mid, view_at, progress,
 *    duration, tag_name, history: { bvid, aid, ... } }`。
 * 返回 null 表示该项没有可用 bvid（直播/文章等动态），调用方应跳过。
 */
export function parseHistoryCursorItem(raw: Record<string, unknown>): ParsedHistoryItem | null {
  const nested = asRecord(raw.history) ?? {};
  const owner = asRecord(raw.owner) ?? {};
  const bvid = toText(nested.bvid) || toText(raw.bvid);
  if (!bvid) return null;

  const uploaderMid = toNumber(raw.author_mid) || toNumber(nested.mid) || toNumber(owner.mid);
  const uploaderName =
    toText(raw.author_name) || toText(owner.name) || toText(nested.author_name) || '未知 UP 主';
  const uploaderFace = toText(raw.author_face) || toText(owner.face) || toText(nested.author_face);

  return {
    bvid,
    aid: toNumber(nested.aid) || toNumber(raw.aid),
    title: toText(raw.title) || toText(nested.title) || bvid,
    cover: toText(nested.cover) || toText(raw.cover),
    duration: toNumber(nested.duration) || toNumber(raw.duration),
    pubdate: toNumber(nested.pubdate) || toNumber(raw.pubdate),
    uploader: { mid: uploaderMid, name: uploaderName, face: uploaderFace },
    tname: toText(raw.tag_name) || toText(nested.tag_name) || toText(raw.tname),
    viewTime: toNumber(raw.view_at) || toNumber(raw.ctime),
    progress: Math.min(100, Math.max(0, toNumber(raw.progress))),
    device: toText(raw.business) || '未知设备',
  };
}

/** 根据游标构造历史请求 URL；首屏不带 business，后续带接口返回的 business。 */
export function buildHistoryCursorUrl(cursor: HistoryCursor): string {
  const params = [`max=${cursor.max}`, `view_at=${cursor.viewAt}`, 'ps=20', 'type=archive'];
  if (cursor.business) params.push(`business=${encodeURIComponent(cursor.business)}`);
  return `https://api.bilibili.com/x/web-interface/history/cursor?${params.join('&')}`;
}

/** 三元组游标 + 空页共同决定是否继续翻页，避免死循环与重复。 */
export function hasMoreHistory(data: HistoryCursorData, previous: HistoryCursor): boolean {
  if (data.list.length === 0 || !data.cursor) return false;
  const next = data.cursor;
  if (next.max <= 0 || next.viewAt <= 0) return false;
  return !(
    next.max === previous.max &&
    next.viewAt === previous.viewAt &&
    next.business === previous.business
  );
}

/** 从 /x/web-interface/view 的 data 中取分区名；tname 为空时用 tid 静态映射。 */
export function parseViewTname(data: unknown): string {
  const root = asRecord(data);
  if (!root) return '';
  const direct = toText(root.tname);
  return direct || tnameFromTid(toNumber(root.tid));
}

/** 挑出 tname 为空的视频 bvid（去重、限量），作为分区补全目标。 */
export function pickTnameCompletionTargets(videos: Video[], limit = TNAME_COMPLETION_LIMIT): string[] {
  const targets: string[] = [];
  const seen = new Set<string>();
  for (const video of videos) {
    if (video.tname || seen.has(video.bvid) || targets.length >= limit) continue;
    seen.add(video.bvid);
    targets.push(video.bvid);
  }
  return targets;
}

/* ========== 采集上下文：去重 + 空字段互补 ========== */

interface VideoInput {
  bvid: string;
  aid: number;
  title: string;
  cover: string;
  duration: number;
  pubdate: number;
  uploaderMid: number;
  uploaderName: string;
  uploaderFace: string;
  tname: string;
}

interface CollectContext {
  raw: RawImportData;
  videoByBvid: Map<string, Video>;
  uploaderByMid: Map<number, Uploader>;
  viewKeys: Set<string>;
  favKeys: Set<string>;
}

function createContext(): CollectContext {
  return {
    raw: { videos: [], uploaders: [], tags: [], folders: [], views: [], favorites: [] },
    videoByBvid: new Map(),
    uploaderByMid: new Map(),
    viewKeys: new Set(),
    favKeys: new Set(),
  };
}

function addUploader(ctx: CollectContext, mid: number, name: string, face: string): void {
  if (mid <= 0) return;
  const existing = ctx.uploaderByMid.get(mid);
  if (existing) {
    if (!existing.name || existing.name === '未知 UP 主') existing.name = name || existing.name;
    if (!existing.face && face) existing.face = face;
    return;
  }
  const uploader: Uploader = { mid, name: name || '未知 UP 主', face: face || '' };
  ctx.uploaderByMid.set(mid, uploader);
  ctx.raw.uploaders.push(uploader);
}

/**
 * 写入视频。收藏接口没有 tname、历史接口有 tag_name，因此同一 bvid 的
 * 空字段要互相补齐，否则「涉及分区」永远为 0。
 */
function addVideo(ctx: CollectContext, input: VideoInput): void {
  if (!input.bvid) return;
  let video = ctx.videoByBvid.get(input.bvid);
  if (!video) {
    video = {
      bvid: input.bvid,
      aid: input.aid,
      title: input.title || input.bvid,
      cover: input.cover,
      duration: input.duration,
      pubdate: input.pubdate,
      uploader_mid: input.uploaderMid,
      tname: input.tname,
      tag_ids: [],
      invalid: false,
    };
    ctx.videoByBvid.set(input.bvid, video);
    ctx.raw.videos.push(video);
  } else {
    if (!video.tname && input.tname) video.tname = input.tname;
    if (!video.uploader_mid && input.uploaderMid) video.uploader_mid = input.uploaderMid;
    if ((!video.title || video.title === video.bvid) && input.title) video.title = input.title;
    if (!video.cover && input.cover) video.cover = input.cover;
    if (!video.duration && input.duration) video.duration = input.duration;
    if (!video.pubdate && input.pubdate) video.pubdate = input.pubdate;
    if (!video.aid && input.aid) video.aid = input.aid;
  }
  addUploader(ctx, input.uploaderMid, input.uploaderName, input.uploaderFace);
}

function addView(ctx: CollectContext, item: ParsedHistoryItem): void {
  const key = `${item.bvid}|${item.viewTime}`;
  if (ctx.viewKeys.has(key)) return;
  ctx.viewKeys.add(key);
  ctx.raw.views.push({
    bvid: item.bvid,
    view_time: item.viewTime,
    progress: item.progress,
    device: item.device,
    source: 'api',
    snapshot_ts: nowSeconds(),
  });
}

function addFavorite(ctx: CollectContext, media: Record<string, unknown>, folderId: number): void {
  const bvid = toText(media.bvid ?? media.bv_id);
  if (!bvid) return;
  const upper = asRecord(media.upper) ?? {};
  addVideo(ctx, {
    bvid,
    aid: toNumber(media.aid),
    title: toText(media.title) || bvid,
    cover: toText(media.cover),
    duration: toNumber(media.duration),
    pubdate: toNumber(media.pubdate ?? media.ctime),
    uploaderMid: toNumber(upper.mid),
    uploaderName: toText(upper.name),
    uploaderFace: toText(upper.face),
    // fav resource 实测没有 tname/tid，这里允许为空，后续由历史或补全阶段填充。
    tname: toText(media.tname),
  });
  const key = `${bvid}|${folderId}`;
  if (ctx.favKeys.has(key)) return;
  ctx.favKeys.add(key);
  ctx.raw.favorites.push({
    bvid,
    fav_time: toNumber(media.fav_time) || nowSeconds(),
    folder_id: folderId,
    source: 'api',
    snapshot_ts: nowSeconds(),
  });
}

interface ApiRequestResult {
  code: number;
  data: unknown;
  message: string;
}

interface CompletionResult {
  attempted: number;
  filled: number;
  stopped: boolean;
  reason: string;
}

function isRateLimited(code: number, error: unknown): boolean {
  if (code === 412 || code === -412) return true;
  const status = (error as { status?: number } | null)?.status;
  return status === 412;
}

/**
 * 有上限的 tname 补全：仅处理 tname 为空的视频，并发 3、每批间隔 200ms；
 * 遇到 412/-412 立即停止（已采数据保留，剩余视频保持「未分类」）。
 */
async function completeTnames(
  ctx: CollectContext,
  request: (url: string) => Promise<ApiRequestResult>,
  onProgress?: (progress: CollectProgress) => void,
): Promise<CompletionResult> {
  const targets = pickTnameCompletionTargets(ctx.raw.videos);
  const result: CompletionResult = { attempted: 0, filled: 0, stopped: false, reason: '' };
  if (targets.length === 0) return result;

  onProgress?.({ stage: '分区补全', detail: `待补全分区 ${targets.length} 条，开始补全…` });
  for (let offset = 0; offset < targets.length; offset += TNAME_COMPLETION_CONCURRENCY) {
    if (result.stopped) break;
    const batch = targets.slice(offset, offset + TNAME_COMPLETION_CONCURRENCY);
    await Promise.all(batch.map(async (bvid) => {
      if (result.stopped) return;
      result.attempted += 1;
      try {
        const response = await request(`https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(bvid)}`);
        if (isRateLimited(response.code, null)) {
          result.stopped = true;
          result.reason = '触发风控 412，已停止补全';
          return;
        }
        if (response.code !== 0) return;
        const tname = parseViewTname(response.data);
        if (result.stopped || !tname) return;
        const video = ctx.videoByBvid.get(bvid);
        if (video && !video.tname) {
          video.tname = tname;
          result.filled += 1;
        }
      } catch (error) {
        if (isRateLimited(0, error)) {
          result.stopped = true;
          result.reason = '触发风控 412，已停止补全';
        }
      }
    }));
    const done = Math.min(offset + batch.length, targets.length);
    onProgress?.({
      stage: '分区补全',
      detail: `正在补全分区 ${done}/${targets.length}（已补全 ${result.filled} 条）${result.stopped ? '，触发风控已停止' : ''}`,
    });
    if (!result.stopped) await delay(TNAME_COMPLETION_BATCH_DELAY_MS);
  }
  return result;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 尝试从浏览器直连采集（会因 CORS 失败时抛出异常，调用方需捕获并引导控制台脚本）。 */
export async function fetchCollectFromApi(
  cookie: string,
  mid: number,
  onProgress?: (progress: CollectProgress) => void,
): Promise<RawImportData> {
  if (!cookie.trim()) throw new Error('请先填写 Cookie（至少包含 SESSDATA）。');
  if (!Number.isFinite(mid) || mid <= 0) throw new Error('请填写有效的 B站 UID（mid）。');
  const headers = headersFromCookie(cookie);
  const ctx = createContext();

  const request = async (url: string): Promise<ApiRequestResult> => {
    const response = await fetch(url, { headers, credentials: 'omit' });
    if (!response.ok) {
      const error = new Error(`请求失败 HTTP ${response.status}（可能被风控 412 或 CORS 拦截）`) as Error & { status?: number };
      error.status = response.status;
      throw error;
    }
    const json = (await response.json()) as { code?: number; message?: string; data?: unknown };
    return { code: Number(json.code ?? 0), data: json.data ?? {}, message: toText(json.message) };
  };
  const get = async (url: string): Promise<unknown> => {
    const response = await request(url);
    if (response.code !== 0) {
      throw new Error(`接口返回 code=${response.code}：${response.message || '请检查登录状态'}`);
    }
    return response.data;
  };

  // 1) 收藏夹列表
  onProgress?.({ stage: '收藏夹', detail: '正在获取收藏夹列表…' });
  const folderData = await get(
    `https://api.bilibili.com/x/v3/fav/folder/created/list-all?up_mid=${mid}&type=2`,
  );
  const folderRoot = asRecord(folderData);
  const folders = toRecords(Array.isArray(folderData) ? folderData : folderRoot?.list);
  for (const folder of folders) {
    const id = toNumber(folder.id);
    if (id <= 0) continue;
    ctx.raw.folders.push({
      id,
      name: toText(folder.title) || `收藏夹 ${id}`,
      total: toNumber(folder.media_count),
    });
  }

  // 2) 逐收藏夹翻页取收藏视频（medias 无 tname，允许为空）
  for (const folder of folders) {
    const folderId = toNumber(folder.id);
    if (folderId <= 0) continue;
    onProgress?.({ stage: '收藏', detail: `正在获取「${toText(folder.title)}」…` });
    let page = 1;
    while (page <= 100) {
      const data = asRecord(await get(
        `https://api.bilibili.com/x/v3/fav/resource/list?media_id=${folderId}&pn=${page}&ps=20&order=mtime&type=0&tid=0`,
      ));
      const medias = toRecords(data?.medias);
      for (const media of medias) addFavorite(ctx, media, folderId);
      if (!data?.has_more || medias.length === 0) break;
      page += 1;
      await delay(2500);
    }
  }
  onProgress?.({ stage: '收藏', detail: `收藏采集完成，共 ${ctx.raw.favorites.length} 条` });

  // 3) 历史：max / view_at / business 三元组游标翻页
  onProgress?.({ stage: '历史', detail: '正在获取观看历史…' });
  let cursor: HistoryCursor = FIRST_HISTORY_CURSOR;
  for (let i = 0; i < 100; i += 1) {
    const historyData = readHistoryCursor(await get(buildHistoryCursorUrl(cursor)));
    for (const item of historyData.list) {
      const parsed = parseHistoryCursorItem(item);
      if (!parsed) continue;
      addVideo(ctx, {
        bvid: parsed.bvid,
        aid: parsed.aid,
        title: parsed.title,
        cover: parsed.cover,
        duration: parsed.duration,
        pubdate: parsed.pubdate,
        uploaderMid: parsed.uploader.mid,
        uploaderName: parsed.uploader.name,
        uploaderFace: parsed.uploader.face,
        // history 项的 tag_name 是本接口唯一可直接得到的分区名。
        tname: parsed.tname,
      });
      addView(ctx, parsed);
    }
    onProgress?.({ stage: '历史', detail: `已采集观看历史 ${ctx.raw.views.length} 条…` });
    if (!hasMoreHistory(historyData, cursor)) break;
    cursor = historyData.cursor as HistoryCursor;
    await delay(2500);
  }
  onProgress?.({ stage: '历史', detail: `观看历史采集完成，共 ${ctx.raw.views.length} 条` });

  // 4) 有上限的分区补全
  const completion = await completeTnames(ctx, request, onProgress);
  onProgress?.({
    stage: '完成',
    detail: `采集完成：视频 ${ctx.raw.videos.length} / 观看 ${ctx.raw.views.length} / 收藏 ${ctx.raw.favorites.length}；` +
      `分区补全 ${completion.filled}/${completion.attempted}${completion.stopped ? `（${completion.reason}）` : ''}`,
  });
  return ctx.raw;
}

function parseCookie(cookie: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const part of cookie.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    result[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
  }
  return result;
}

function headersFromCookie(cookie: string): Record<string, string> {
  const jar = parseCookie(cookie);
  const headers: Record<string, string> = {
    'User-Agent': UA,
    Referer: 'https://www.bilibili.com/',
    Cookie: cookie,
  };
  if (jar.bili_jct) headers['x-csrf-token'] = jar.bili_jct;
  return headers;
}

/**
 * 生成在 bilibili.com 登录态下运行的控制台采集脚本。
 * 脚本内逻辑与 fetchCollectFromApi / 扩展主脚本一致，避免三套行为漂移。
 */
export function buildConsoleScript(mid: number): string {
  const safeMid = Number.isFinite(mid) && mid > 0 ? Math.floor(mid) : 0;
  return `/* Bili Insight 观看/收藏采集脚本 —— 在已登录的 bilibili.com 页面控制台运行 */
(async () => {
  const MID = ${safeMid};
  const TID_TO_TNAME = ${JSON.stringify(TID_TO_TNAME)};
  const MAX_TNAME_FILL = ${TNAME_COMPLETION_LIMIT};
  const FILL_CONCURRENCY = ${TNAME_COMPLETION_CONCURRENCY};
  const FILL_GAP_MS = ${TNAME_COMPLETION_BATCH_DELAY_MS};
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const get = async (url) => {
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) { const err = new Error('HTTP ' + res.status); err.status = res.status; throw err; }
    const json = await res.json();
    return { code: Number(json.code || 0), data: json.data || {} };
  };
  const getOk = async (url) => {
    const res = await get(url);
    if (res.code !== 0) throw new Error('接口返回 code=' + res.code);
    return res.data;
  };
  const isRecord = (v) => v && typeof v === 'object' && !Array.isArray(v);
  const asRecord = (v) => isRecord(v) ? v : {};
  const records = (v) => Array.isArray(v) ? v.filter(isRecord) : [];
  const text = (v) => v == null ? '' : (typeof v === 'object' ? '' : String(v));
  const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const now = () => Math.floor(Date.now() / 1000);
  const is412 = (code, err) => code === 412 || code === -412 || (err && err.status === 412);
  const parseHistoryItem = (raw) => {
    const nested = asRecord(raw.history);
    const owner = asRecord(raw.owner);
    const bvid = text(nested.bvid) || text(raw.bvid);
    if (!bvid) return null;
    return {
      bvid: bvid,
      aid: num(nested.aid) || num(raw.aid),
      title: text(raw.title) || text(nested.title) || bvid,
      cover: text(nested.cover) || text(raw.cover),
      duration: num(nested.duration) || num(raw.duration),
      pubdate: num(nested.pubdate) || num(raw.pubdate),
      uploaderMid: num(raw.author_mid) || num(nested.mid) || num(owner.mid),
      uploaderName: text(raw.author_name) || text(owner.name) || text(nested.author_name) || '未知 UP 主',
      uploaderFace: text(raw.author_face) || text(owner.face) || text(nested.author_face),
      tname: text(raw.tag_name) || text(nested.tag_name) || text(raw.tname),
      viewTime: num(raw.view_at) || num(raw.ctime),
      progress: Math.min(100, Math.max(0, num(raw.progress))),
      device: text(raw.business) || '未知设备'
    };
  };
  const readCursor = (data) => {
    const root = asRecord(data);
    const c = asRecord(root.cursor);
    return { list: records(root.list), cursor: root.cursor ? { max: num(c.max), viewAt: num(c.view_at), business: text(c.business) } : null };
  };
  const buildHistoryUrl = (cursor) => {
    let url = 'https://api.bilibili.com/x/web-interface/history/cursor?max=' + cursor.max +
      '&view_at=' + cursor.viewAt + '&ps=20&type=archive';
    if (cursor.business) url += '&business=' + encodeURIComponent(cursor.business);
    return url;
  };
  const hasMore = (data, previous) => {
    if (data.list.length === 0 || !data.cursor) return false;
    const next = data.cursor;
    if (next.max <= 0 || next.viewAt <= 0) return false;
    return !(next.max === previous.max && next.viewAt === previous.viewAt && next.business === previous.business);
  };
  const out = { videos: [], uploaders: [], tags: [], folders: [], views: [], favorites: [] };
  const seenVideo = new Map(), seenUp = new Map(), seenView = new Set(), seenFav = new Set();
  const addUploader = (mid, name, face) => {
    if (!mid) return;
    if (seenUp.has(mid)) {
      const up = seenUp.get(mid);
      if (!up.name || up.name === '未知 UP 主') up.name = name || up.name;
      if (!up.face && face) up.face = face;
      return;
    }
    const up = { mid: mid, name: name || '未知 UP 主', face: face || '' };
    seenUp.set(mid, up); out.uploaders.push(up);
  };
  const addVideo = (v) => {
    if (!v.bvid) return;
    let video = seenVideo.get(v.bvid);
    if (!video) {
      video = { bvid: v.bvid, aid: v.aid || 0, title: v.title || v.bvid, cover: v.cover || '',
        duration: v.duration || 0, pubdate: v.pubdate || 0, uploader_mid: v.uploaderMid || 0,
        tname: v.tname || '', tag_ids: [], invalid: false };
      seenVideo.set(v.bvid, video); out.videos.push(video);
    } else {
      if (!video.tname && v.tname) video.tname = v.tname;
      if (!video.uploader_mid && v.uploaderMid) video.uploader_mid = v.uploaderMid;
      if ((!video.title || video.title === video.bvid) && v.title) video.title = v.title;
      if (!video.cover && v.cover) video.cover = v.cover;
      if (!video.duration && v.duration) video.duration = v.duration;
      if (!video.pubdate && v.pubdate) video.pubdate = v.pubdate;
      if (!video.aid && v.aid) video.aid = v.aid;
    }
    addUploader(v.uploaderMid, v.uploaderName, v.uploaderFace);
  };
  const addView = (h) => {
    const key = h.bvid + '|' + h.viewTime;
    if (seenView.has(key)) return;
    seenView.add(key);
    out.views.push({ bvid: h.bvid, view_time: h.viewTime, progress: Math.min(100, h.progress || 0),
      device: h.device || '未知设备', source: 'console', snapshot_ts: now() });
  };
  const addFavorite = (m, folderId) => {
    const bvid = text(m.bvid || m.bv_id);
    if (!bvid) return;
    const upper = asRecord(m.upper);
    addVideo({ bvid: bvid, aid: num(m.aid), title: text(m.title) || bvid, cover: text(m.cover),
      duration: num(m.duration), pubdate: num(m.pubdate || m.ctime), uploaderMid: num(upper.mid),
      uploaderName: text(upper.name), uploaderFace: text(upper.face),
      tname: text(m.tname) });
    const key = bvid + '|' + folderId;
    if (seenFav.has(key)) return;
    seenFav.add(key);
    out.favorites.push({ bvid: bvid, fav_time: num(m.fav_time) || now(), folder_id: folderId,
      source: 'console', snapshot_ts: now() });
  };

  const myMid = MID || num(asRecord(await getOk('https://api.bilibili.com/x/web-interface/nav')).mid);
  console.log('[采集] 当前用户 mid =', myMid);

  const folderData = await getOk('https://api.bilibili.com/x/v3/fav/folder/created/list-all?up_mid=' + myMid + '&type=2');
  const folderRoot = asRecord(folderData);
  const folders = records(Array.isArray(folderData) ? folderData : folderRoot.list);
  for (const f of folders) {
    const folderId = num(f.id);
    if (!folderId) continue;
    out.folders.push({ id: folderId, name: text(f.title) || '收藏夹 ' + folderId, total: num(f.media_count) || 0 });
    let pn = 1;
    while (pn <= 100) {
      const data = asRecord(await getOk('https://api.bilibili.com/x/v3/fav/resource/list?media_id=' + folderId +
        '&pn=' + pn + '&ps=20&order=mtime&type=0&tid=0'));
      const medias = records(data.medias);
      for (const m of medias) addFavorite(m, folderId);
      if (!data.has_more || medias.length === 0) break;
      pn++; await sleep(1200);
    }
    console.log('[采集] 收藏夹「' + (text(f.title) || folderId) + '」完成，累计收藏 ' + out.favorites.length + ' 条');
  }

  let cursor = { max: 0, viewAt: 0, business: '' };
  for (let i = 0; i < 100; i++) {
    const data = readCursor(await getOk(buildHistoryUrl(cursor)));
    for (const item of data.list) {
      const h = parseHistoryItem(item);
      if (!h) continue;
      addVideo(h); addView(h);
    }
    console.log('[采集] 已采集历史 ' + out.views.length + ' 条');
    if (!hasMore(data, cursor)) break;
    cursor = data.cursor;
    await sleep(1200);
  }
  console.log('[采集] 观看历史采集完成，共 ' + out.views.length + ' 条');

  const targets = [];
  const seenTarget = new Set();
  for (const video of out.videos) {
    if (video.tname || seenTarget.has(video.bvid) || targets.length >= MAX_TNAME_FILL) continue;
    seenTarget.add(video.bvid); targets.push(video.bvid);
  }
  let filled = 0, attempted = 0, stopped = false;
  if (targets.length > 0) {
    console.log('[采集] 待补全分区 ' + targets.length + ' 条，开始补全…');
    for (let offset = 0; offset < targets.length && !stopped; offset += FILL_CONCURRENCY) {
      const batch = targets.slice(offset, offset + FILL_CONCURRENCY);
      await Promise.all(batch.map(async (bvid) => {
        if (stopped) return;
        attempted++;
        try {
          const res = await get('https://api.bilibili.com/x/web-interface/view?bvid=' + encodeURIComponent(bvid));
          if (is412(res.code, null)) { stopped = true; return; }
          if (res.code !== 0) return;
          const detail = asRecord(res.data);
          const tname = text(detail.tname) || TID_TO_TNAME[num(detail.tid)] || '';
          if (stopped || !tname) return;
          const video = seenVideo.get(bvid);
          if (video && !video.tname) { video.tname = tname; filled++; }
        } catch (err) { if (is412(0, err)) stopped = true; }
      }));
      console.log('[采集] 正在补全分区 ' + Math.min(offset + batch.length, targets.length) + '/' + targets.length +
        '（已补全 ' + filled + ' 条）' + (stopped ? '，触发风控已停止' : ''));
      if (!stopped) await sleep(FILL_GAP_MS);
    }
  }

  console.log('[采集] 完成：视频 ' + out.videos.length + ' / 观看 ' + out.views.length + ' / 收藏 ' + out.favorites.length +
    '；分区补全 ' + filled + '/' + attempted + (stopped ? '（触发风控 412，剩余保持未分类）' : ''));
  const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'bili-history-fav.json';
  a.click();
  URL.revokeObjectURL(a.href);
  return out;
})();`;
}
