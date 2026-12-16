import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Video } from '../../types';
import {
  buildConsoleScript,
  buildHistoryCursorUrl,
  FIRST_HISTORY_CURSOR,
  hasMoreHistory,
  parseHistoryCursorItem,
  parseViewTname,
  pickTnameCompletionTargets,
  readHistoryCursor,
  tnameFromTid,
} from '../collector';

const T0 = 1_700_000_000;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('历史接口解析：嵌套字段', () => {
  const raw = {
    title: '真实历史视频',
    cover: 'https://example.com/cover.jpg',
    author_name: 'UP 主',
    author_face: 'https://example.com/face.jpg',
    author_mid: 12345,
    view_at: T0 + 42,
    progress: 42,
    duration: 600,
    tag_name: '单机游戏',
    business: 'archive',
    // 顶层 bvid 是旧接口的残留，真实 bvid 在 history 里。
    bvid: 'BV-wrong-top-level',
    owner: { mid: 999, name: '错误 UP', face: '' },
    tname: '错误分区',
    history: { bvid: 'BV-right', aid: 888, duration: 600 },
  };

  it('bvid 优先取 item.history.bvid，而不是顶层字段', () => {
    const parsed = parseHistoryCursorItem(raw);
    expect(parsed).not.toBeNull();
    expect(parsed?.bvid).toBe('BV-right');
    expect(parsed?.aid).toBe(888);
    expect(parsed?.duration).toBe(600);
  });

  it('UP 主取 author_mid/author_name/author_face，分区取 tag_name', () => {
    const parsed = parseHistoryCursorItem(raw)!;
    expect(parsed.uploader).toEqual({ mid: 12345, name: 'UP 主', face: 'https://example.com/face.jpg' });
    expect(parsed.tname).toBe('单机游戏');
    expect(parsed.viewTime).toBe(T0 + 42);
    expect(parsed.progress).toBe(42);
    expect(parsed.device).toBe('archive');
  });

  it('无 bvid 的动态（直播/文章）返回 null，调用方跳过', () => {
    expect(parseHistoryCursorItem({ title: '直播', view_at: T0 })).toBeNull();
  });

  it('progress 被夹在 0~100', () => {
    expect(parseHistoryCursorItem({ history: { bvid: 'BV1' }, progress: 180 })?.progress).toBe(100);
    expect(parseHistoryCursorItem({ history: { bvid: 'BV1' }, progress: -10 })?.progress).toBe(0);
  });
});

describe('历史游标翻页', () => {
  it('读取 data.list 与 data.cursor 的三元组', () => {
    const data = readHistoryCursor({
      list: [{ history: { bvid: 'BV1' } }],
      cursor: { max: 123, view_at: T0, business: 'archive' },
    });
    expect(data.list).toHaveLength(1);
    expect(data.cursor).toEqual({ max: 123, viewAt: T0, business: 'archive' });
  });

  it('首屏 URL 带 max=0&view_at=0&ps=20&type=archive，不带 business', () => {
    const url = buildHistoryCursorUrl(FIRST_HISTORY_CURSOR);
    expect(url).toContain('max=0&view_at=0&ps=20&type=archive');
    expect(url).not.toContain('business=');
  });

  it('后续页沿用 max/view_at/business 并继续带 type=archive', () => {
    const url = buildHistoryCursorUrl({ max: 123, viewAt: T0, business: 'archive' });
    expect(url).toContain('max=123');
    expect(url).toContain(`view_at=${T0}`);
    expect(url).toContain('business=archive');
    expect(url).toContain('type=archive');
  });

  it('游标未推进或列表为空时停止，避免死循环/重复', () => {
    const previous = { max: 123, viewAt: T0, business: 'archive' };
    expect(hasMoreHistory(readHistoryCursor({ list: [{}], cursor: { max: 123, view_at: T0, business: 'archive' } }), previous)).toBe(false);
    expect(hasMoreHistory(readHistoryCursor({ list: [], cursor: { max: 456, view_at: T0, business: 'archive' } }), previous)).toBe(false);
    expect(hasMoreHistory(readHistoryCursor({ list: [{}], cursor: { max: 456, view_at: T0, business: 'archive' } }), previous)).toBe(true);
    expect(hasMoreHistory(readHistoryCursor({ list: [{}] }), previous)).toBe(false);
  });
});

describe('tname 覆盖率与有上限补全', () => {
  function makeVideo(bvid: string, tname: string): Video {
    return {
      bvid, aid: 0, title: bvid, cover: '', duration: 0, pubdate: 0,
      uploader_mid: 0, tname, tag_ids: [], invalid: false,
    };
  }

  it('静态 tid 映射覆盖常见分区，view 接口 tname 为空时兜底', () => {
    expect(tnameFromTid(47)).toBeTruthy();
    expect(tnameFromTid(231)).toBe('计算机技术');
    expect(tnameFromTid(21)).toBe('日常');
    expect(tnameFromTid(999999)).toBe('');
    expect(parseViewTname({ tid: 231, tname: '' })).toBe('计算机技术');
    expect(parseViewTname({ tid: 999999, tname: '游戏综合' })).toBe('游戏综合');
  });

  it('只挑空 tname 的视频，去重且最多 600 条', () => {
    const videos = [
      makeVideo('BV1', ''),
      makeVideo('BV1', ''),
      makeVideo('BV2', '单机游戏'),
      ...Array.from({ length: 700 }, (_, index) => makeVideo(`BV-x${index}`, '')),
    ];
    const targets = pickTnameCompletionTargets(videos);
    expect(targets).toHaveLength(600);
    expect(new Set(targets).size).toBe(600);
    expect(targets).not.toContain('BV2');
  });
});

describe('控制台脚本与 API 直连保持一致', () => {
  it('控制台脚本包含嵌套解析、三元组游标和有上限补全逻辑', () => {
    const script = buildConsoleScript(123);
    expect(script).toContain('asRecord(raw.history)');
    expect(script).toContain('text(nested.bvid)');
    expect(script).toContain('author_mid');
    expect(script).toContain('tag_name');
    expect(script).toContain('view_at');
    expect(script).toContain("?max=' + cursor.max +");
    expect(script).toContain("'&view_at=' + cursor.viewAt + '&ps=20&type=archive'");
    expect(script).toContain("'&business=' + encodeURIComponent(cursor.business)");
    expect(script).not.toContain("&ps=20&business=archive");
    expect(script).toContain('TID_TO_TNAME');
    expect(script).toContain('正在补全分区');
    expect(script).toContain('MAX_TNAME_FILL');
  });

  it('Cookie API 直连按真实结构解析并补全 tname（mock fetch 端到端）', async () => {
    const calls: string[] = [];
    const fakeFetch = vi.fn(async (url: string) => {
      calls.push(url);
      let data: unknown = {};
      if (url.includes('/folder/created/list-all')) {
        data = { code: 0, data: { count: 1, list: [{ id: 10, title: '默认', media_count: 2 }] } };
      } else if (url.includes('/fav/resource/list')) {
        data = {
          code: 0,
          data: {
            medias: [
              { bvid: 'BV1', title: '收藏视频1', upper: { mid: 1, name: 'UP1', face: '' }, fav_time: T0 },
              { bvid: 'BV3', title: '收藏视频3', upper: { mid: 1, name: 'UP1', face: '' }, fav_time: T0 + 5 },
            ],
            has_more: false,
          },
        };
      } else if (url.includes('/history/cursor') && url.includes('max=0&view_at=0')) {
        data = {
          code: 0,
          data: {
            list: [{
              bvid: 'BV-should-be-ignored',
              title: '历史视频',
              author_mid: 1,
              author_name: 'UP1',
              author_face: '',
              view_at: T0 + 10,
              progress: 42,
              tag_name: '动画综合',
              history: { bvid: 'BV2', aid: 2 },
            }],
            cursor: { max: 123, view_at: T0 + 10, business: 'archive' },
          },
        };
      } else if (url.includes('/history/cursor')) {
        data = {
          code: 0,
          data: {
            list: [{
              title: '已收藏的历史视频',
              author_mid: 1,
              author_name: 'UP1',
              view_at: T0 + 20,
              tag_name: '编程开发',
              history: { bvid: 'BV1' },
            }],
            // 接口返回 max=0 表示到底，不应再请求第三页。
            cursor: { max: 0, view_at: 0, business: 'archive' },
          },
        };
      } else if (url.includes('/view?bvid=BV3')) {
        // 实测 tname 可能为空，需用 tid 静态映射兜底。
        data = { code: 0, data: { tid: 231, tname: '' } };
      }
      return { ok: true, status: 200, json: async () => data };
    });
    vi.stubGlobal('fetch', fakeFetch);

    const { fetchCollectFromApi } = await import('../collector');
    const progressDetails: string[] = [];
    const raw = await fetchCollectFromApi('SESSDATA=test', 12345, (progress) => {
      progressDetails.push(progress.detail);
    });

    expect(raw.views).toHaveLength(2);
    expect(raw.views.map((item) => item.bvid)).toEqual(['BV2', 'BV1']);
    expect(raw.favorites).toHaveLength(2);
    expect(raw.videos.find((item) => item.bvid === 'BV1')?.tname).toBe('编程开发');
    expect(raw.videos.find((item) => item.bvid === 'BV2')?.tname).toBe('动画综合');
    expect(raw.videos.find((item) => item.bvid === 'BV3')?.tname).toBe('计算机技术');
    expect(raw.uploaders).toHaveLength(1);
    expect(raw.uploaders[0].name).toBe('UP1');

    const historyUrls = calls.filter((url) => url.includes('/history/cursor'));
    expect(historyUrls).toHaveLength(2);
    expect(historyUrls[0]).toContain('max=0&view_at=0&ps=20&type=archive');
    expect(historyUrls[0]).not.toContain('business=');
    expect(historyUrls[1]).toContain('max=123');
    expect(historyUrls[1]).toContain('business=archive');
    expect(calls.filter((url) => url.includes('/view?bvid='))).toEqual([
      'https://api.bilibili.com/x/web-interface/view?bvid=BV3',
    ]);
    expect(progressDetails.some((detail) => detail.includes('已采集观看历史 2 条'))).toBe(true);
    expect(progressDetails.some((detail) => detail.includes('正在补全分区 1/1'))).toBe(true);
  }, 15_000);
});
