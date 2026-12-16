import type {
  Dataset,
  FavoriteFolder,
  FavoriteRecord,
  RecordSource,
  Tag,
  Uploader,
  Video,
  ViewRecord,
} from '../types';

/** 固定时间锚点 2024-06-01，保证同 seed 确定性。 */
const DEMO_END_TS = 1_717_200_000;
const DEMO_START_TS = DEMO_END_TS - 180 * 86_400;

function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const UPLOADER_NAMES: Array<[string, number]> = [
  ['罗翔说刑法', 946974],
  ['老番茄', 546195],
  ['老师好我叫何同学', 80963908],
  ['影视飓风', 13907943],
  ['李子柒', 927643],
  ['半佛仙人', 406063],
  ['徐大sao', 22637261],
  ['木鱼水心', 5461951],
  ['所长林超', 6464967],
  ['极客湾Geekerwan', 510086],
  ['音乐人小柯', 283129],
  ['节拍实验室', 7719203],
];

/** [分区名, 大类] —— tname 是主要分类维度。 */
const TNAME_DEFS: Array<[string, string]> = [
  ['法律科普', '知识'],
  ['历史', '知识'],
  ['心理学', '知识'],
  ['财经', '知识'],
  ['单机游戏', '游戏'],
  ['手机游戏', '游戏'],
  ['电子竞技', '游戏'],
  ['美食制作', '生活'],
  ['日常vlog', '生活'],
  ['旅行', '生活'],
  ['数码评测', '科技'],
  ['编程开发', '科技'],
  ['人工智能', '科技'],
  ['音乐现场', '音乐'],
  ['原创音乐', '音乐'],
  ['电影解说', '影视'],
  ['纪录片', '影视'],
  ['动画', '影视'],
  ['野生动物', '知识'],
  ['汽车', '生活'],
];

const FOLDER_NAMES = ['默认收藏夹', '学习资料', '游戏稍后玩', '下饭视频', '灵感素材'];

const TITLES: string[] = [
  '【罗翔】张三的充电器到底算不算盗窃？',
  '刑法中的正当防卫：一口气讲清楚',
  '为什么我们总是拖延？心理学给出答案',
  '通货膨胀到底是怎么来的？',
  '三分钟看懂中国古代官制',
  '当我们在谈「内卷」时，究竟在谈什么',
  '如何用经济学思维做日常决策',
  '历史上的今天：一场改变世界的会议',
  '我在 Minecraft 里造了一座故宫',
  '《艾尔登法环》全 Boss 无伤通关',
  '这款独立游戏让我玩到凌晨三点',
  '手游新赛季上分思路全解析',
  '英雄联盟经典对局复盘：这一波太秀了',
  '游戏里的美术设计到底有多卷',
  '开箱！这台相机真的值一万块吗',
  '我把出租屋改造成了赛博朋克风格',
  '从零开始学 Python：第一期',
  'AI 会取代程序员吗？聊聊我的真实看法',
  '万字长文讲透显卡架构',
  '自制机械键盘：从焊台到成品',
  '一千块的耳机和一万块的差在哪',
  '一首歌从 Demo 到成品的全过程',
  '用古琴翻奏你熟悉的动漫主题曲',
  '为什么有些旋律一听就上头？',
  '这段钢琴演奏我练了三个月',
  '十首适合深夜循环的原创歌曲',
  '《千与千寻》里藏着的成长隐喻',
  '一口气看完这部 9.2 分纪录片',
  '这部国产动画凭什么封神',
  '十分钟讲完一部悬疑电影',
  '豆瓣高分剧集为什么让人上头',
  '镜头语言入门：如何看懂一部电影',
  '在家复刻米其林三星甜品',
  '一个人也要好好吃饭：一周便当',
  '川菜师傅教我的三个秘诀',
  '骑行 318 第七天：翻越折多山',
  '我把阳台种成了小菜园',
  '手工皮具入门：做一个卡包',
  '深夜食堂 vlog：聊聊这一周',
  '露营装备怎么选？新手避坑指南',
  '这家藏在巷子里的面馆太绝了',
  '搬家第一天：从零布置出租屋',
  '什么是黑洞？从零开始理解相对论',
  '量子力学真的那么玄吗',
  '为什么刑法要规定追诉时效',
  '一个 UP 主的全部数码装备分享',
  '我的年度游戏榜单：Top 10',
  '和粉丝一起完成的音乐企划',
  '科普：疫苗是如何保护我们的',
  '纪录片推荐：值得反复看的五部',
];

/** 与 TITLES 一一对应的 tname 索引（1-based）。 */
const TITLE_TNAME_IDS: number[] = [
  1, 1, 3, 4, 2, 20, 4, 2, 5, 5, 5, 6, 7, 5, 11, 9, 12, 13, 11, 11, 11, 15, 14, 14, 14, 15,
  16, 17, 18, 16, 18, 16, 8, 8, 8, 10, 8, 8, 9, 10, 8, 10, 19, 19, 1, 11, 5, 14, 19, 17,
];

const BV_CHARS = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function makeBvid(random: () => number, used: Set<string>): string {
  let bvid = '';
  do {
    let value = 'BV1';
    for (let i = 0; i < 9; i += 1) value += BV_CHARS[Math.floor(random() * BV_CHARS.length)];
    bvid = value;
  } while (used.has(bvid));
  used.add(bvid);
  return bvid;
}

function clampWindow(ts: number): number {
  return Math.floor(Math.min(Math.max(ts, DEMO_START_TS), DEMO_END_TS - 3600));
}

function pickUploaderIndex(tnameId: number, random: () => number): number {
  if (tnameId <= 4 || tnameId === 19) return [0, 8][Math.floor(random() * 2)];
  if (tnameId <= 7) return [1, 9][Math.floor(random() * 2)];
  if (tnameId <= 10 || tnameId === 20) return [4, 6][Math.floor(random() * 2)];
  if (tnameId === 11 || tnameId === 12 || tnameId === 13) return [2, 9][Math.floor(random() * 2)];
  if (tnameId === 14 || tnameId === 15) return [10, 11][Math.floor(random() * 2)];
  return [3, 5, 7][Math.floor(random() * 3)];
}

/**
 * 固定种子生成演示数据集：50 视频 / 12 UP主 / 20 分区(6 大类) / 5 收藏夹，
 * 约 150 条观看记录 + 约 60 条收藏记录。相同 seed 结果完全一致。
 */
export function generateDemoDataset(seed = 20_240_601): Dataset {
  const random = createRandom(seed);
  const source: RecordSource = 'demo';

  const uploaders: Uploader[] = UPLOADER_NAMES.map(([name, mid]) => ({ mid, name, face: '' }));

  const tags: Tag[] = TNAME_DEFS.map(([name, category], index) => ({
    id: index + 1,
    name,
    category,
  }));

  const folders: FavoriteFolder[] = FOLDER_NAMES.map((name, index) => ({
    id: 1000 + index,
    name,
    total: 0,
  }));

  const usedBvids = new Set<string>();
  const videos: Video[] = TITLES.map((title, index) => {
    const tnameId = TITLE_TNAME_IDS[index];
    const tname = tags[tnameId - 1].name;
    return {
      bvid: makeBvid(random, usedBvids),
      aid: 90_000_000 + index * 137 + Math.floor(random() * 100),
      title,
      cover: '',
      duration: 90 + Math.floor(random() * 2400),
      pubdate: clampWindow(DEMO_START_TS + Math.floor(random() * 150 * 86_400)),
      uploader_mid: uploaders[pickUploaderIndex(tnameId, random)].mid,
      tname,
      tag_ids: [tnameId],
      invalid: random() < 0.04,
    };
  });

  // 补齐未被分配的 UP 主：确保 12 个 UP 主都有视频，覆盖数名副其实。
  const usedMids = new Set(videos.map((video) => video.uploader_mid));
  uploaders.forEach((uploader, index) => {
    if (!usedMids.has(uploader.mid)) {
      videos[index % videos.length].uploader_mid = uploader.mid;
      usedMids.add(uploader.mid);
    }
  });

  const views: ViewRecord[] = [];
  const favorites: FavoriteRecord[] = [];
  let viewId = 1;
  let favId = 1;

  videos.forEach((video, index) => {
    // 每个视频 1~4 次观看，观看时间落在发布时间之后。
    const viewTimes = 1 + Math.floor(random() * 4);
    for (let i = 0; i < viewTimes; i += 1) {
      const base = video.pubdate + (1 + random() * 40) * 86_400 + i * 3600 * (2 + random() * 8);
      const viewTime = clampWindow(base);
      // 观看进度：偏好看完（≥90%）与浅尝（<30%）两端，中间较少。
      const roll = random();
      const progress = roll < 0.34
        ? 92 + Math.floor(random() * 9)
        : roll < 0.55
          ? 60 + Math.floor(random() * 30)
          : Math.floor(random() * 30);
      views.push({
        id: viewId,
        bvid: video.bvid,
        view_time: viewTime,
        progress: Math.min(100, progress),
        device: random() > 0.42 ? '手机端' : '网页端',
        source,
        snapshot_ts: viewTime + 86_400,
      });
      viewId += 1;
    }

    // 约 58% 视频被收藏，前段视频收藏率更高（演示三连分布的自然过渡）。
    const favChance = index < 30 ? 0.82 : 0.25;
    if (random() < favChance) {
      const favTime = clampWindow(video.pubdate + (2 + random() * 30) * 86_400);
      const folderId = folders[Math.floor(random() * folders.length)].id;
      favorites.push({
        id: favId,
        bvid: video.bvid,
        fav_time: favTime,
        folder_id: folderId,
        source,
        snapshot_ts: favTime + 86_400,
      });
      favId += 1;
    }
  });

  // 回填收藏夹计数。
  folders.forEach((folder) => {
    folder.total = favorites.filter((item) => item.folder_id === folder.id).length;
  });

  return {
    meta: {
      isDemo: true,
      demoDismissed: false,
      importedAt: null,
      version: 2,
    },
    uploaders,
    tags,
    folders,
    videos,
    views,
    favorites,
  };
}
