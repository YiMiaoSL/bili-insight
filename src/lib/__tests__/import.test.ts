import { describe, expect, it } from 'vitest';
import type { Dataset, RawImportData, Video, ViewRecord, FavoriteRecord } from '../../types';
import { generateDemoDataset } from '../demoData';
import { mergeDataset, parseImportFile, validateRaw } from '../import';

const T0 = 1_700_000_000;

function makeVideo(bvid = 'BV1'): Video {
  return {
    bvid, aid: 1, title: '测试标题', cover: '', duration: 100, pubdate: T0,
    uploader_mid: 1, tname: '知识', tag_ids: [1], invalid: false,
  };
}

function makeView(bvid: string, viewTime: number, snapshot: number): Omit<ViewRecord, 'id'> {
  return { bvid, view_time: viewTime, progress: 80, device: '网页端', source: 'import', snapshot_ts: snapshot };
}

function makeFav(bvid: string, favTime: number, folderId: number, snapshot: number): Omit<FavoriteRecord, 'id'> {
  return { bvid, fav_time: favTime, folder_id: folderId, source: 'import', snapshot_ts: snapshot };
}

function makeCurrentDataset(): Dataset {
  return {
    meta: { isDemo: false, demoDismissed: false, importedAt: null, version: 2 },
    uploaders: [{ mid: 1, name: 'UP1', face: '' }],
    tags: [{ id: 1, name: '知识', category: '知识' }],
    folders: [{ id: 10, name: '默认', total: 1 }],
    videos: [makeVideo()],
    views: [{ ...makeView('BV1', T0, 100), id: 1 }],
    favorites: [{ ...makeFav('BV1', T0, 10, 100), id: 1 }],
  };
}

function makeFile(name: string, text: string): File {
  return { name, text: async () => text } as unknown as File;
}

describe('mergeDataset：去重合并', () => {
  it('完全重复导入：新增 0，观看/收藏全部跳过，条数不增长', () => {
    const current = makeCurrentDataset();
    const incoming: RawImportData = {
      uploaders: [], tags: [], folders: [], videos: [],
      views: [makeView('BV1', T0, 100)],
      favorites: [makeFav('BV1', T0, 10, 100)],
    };
    const result = mergeDataset(current, incoming);
    expect(result.added).toBe(0);
    expect(result.skipped).toBe(2);
    expect(result.dataset.views).toHaveLength(1);
    expect(result.dataset.favorites).toHaveLength(1);
  });

  it('观看 snapshot_ts 更大时覆盖更新并保留本地 id', () => {
    const current = makeCurrentDataset();
    const localId = current.views[0].id;
    const incoming: RawImportData = {
      uploaders: [], tags: [], folders: [], videos: [],
      views: [makeView('BV1', T0, 200)], favorites: [],
    };
    const result = mergeDataset(current, incoming);
    expect(result.updated).toBe(1);
    expect(result.dataset.views).toHaveLength(1);
    expect(result.dataset.views[0].snapshot_ts).toBe(200);
    expect(result.dataset.views[0].id).toBe(localId);
  });

  it('snapshot_ts 更小或相等时跳过', () => {
    for (const snapshot of [50, 100]) {
      const current = makeCurrentDataset();
      const result = mergeDataset(current, {
        uploaders: [], tags: [], folders: [], videos: [],
        views: [makeView('BV1', T0, snapshot)], favorites: [],
      });
      expect(result.skipped).toBe(1);
      expect(result.dataset.views[0].snapshot_ts).toBe(100);
    }
  });

  it('唯一键不同（view_time / folder_id 不同）的记录共存', () => {
    const current = makeCurrentDataset();
    const result = mergeDataset(current, {
      uploaders: [], tags: [], folders: [], videos: [],
      views: [makeView('BV1', T0 + 10, 100)],
      favorites: [makeFav('BV1', T0, 11, 100)],
    });
    expect(result.added).toBe(2);
    expect(result.dataset.views).toHaveLength(2);
    expect(result.dataset.favorites).toHaveLength(2);
  });

  it('首次真实导入替换内置演示数据', () => {
    const demo = generateDemoDataset();
    const result = mergeDataset(demo, {
      uploaders: [], tags: [], folders: [], videos: [makeVideo('BV-real')],
      views: [makeView('BV-real', T0, 100)], favorites: [],
    });
    expect(result.dataset.videos).toHaveLength(1);
    expect(result.dataset.views).toHaveLength(1);
    expect(result.dataset.meta.isDemo).toBe(false);
  });

  it('二次导入的空 tname 不抹掉旧数据已补全的分区（字段级互补）', () => {
    const current = makeCurrentDataset();
    const incoming: RawImportData = {
      uploaders: [], tags: [], folders: [],
      videos: [{ ...makeVideo(), tname: '', cover: '', tag_ids: [], pubdate: 0, title: '' }],
      views: [], favorites: [],
    };
    const result = mergeDataset(current, incoming);
    const video = result.dataset.videos.find((item) => item.bvid === 'BV1');
    expect(video?.tname).toBe('知识');
    expect(video?.title).toBe('测试标题');
    expect(video?.pubdate).toBe(T0);
    expect(video?.tag_ids).toEqual([1]);
    expect(result.dataset.videos).toHaveLength(1);
  });

  it('新数据字段有值时仍正常覆盖旧值', () => {
    const current = makeCurrentDataset();
    const result = mergeDataset(current, {
      uploaders: [], tags: [], folders: [],
      videos: [{ ...makeVideo(), tname: '计算机技术', title: '新标题', cover: 'https://x/c.jpg' }],
      views: [], favorites: [],
    });
    const video = result.dataset.videos.find((item) => item.bvid === 'BV1');
    expect(video?.tname).toBe('计算机技术');
    expect(video?.title).toBe('新标题');
    expect(video?.cover).toBe('https://x/c.jpg');
  });
});

describe('validateRaw：逐字段校验', () => {
  it('收集非法 bvid / pubdate / view_time / fav_time 问题但不中断', () => {
    const raw: RawImportData = {
      videos: [makeVideo('BV-ok'), { ...makeVideo(''), pubdate: -1 }],
      uploaders: [], tags: [], folders: [],
      views: [makeView('BV-ok', T0, 100), { ...makeView('', T0 + 1, 100), view_time: 0 }],
      favorites: [{ ...makeFav('BV-ok', T0, 10, 100), fav_time: -1 }],
    };
    const preview = validateRaw(raw, 'json');
    expect(preview.format).toBe('json');
    expect(preview.issues.some((issue) => issue.field === 'bvid')).toBe(true);
    expect(preview.issues.some((issue) => issue.field === 'pubdate')).toBe(true);
    expect(preview.issues.some((issue) => issue.field === 'view_time')).toBe(true);
    expect(preview.issues.some((issue) => issue.field === 'fav_time')).toBe(true);
    expect(preview.invalidCount).toBe(preview.issues.length);
  });
});

describe('parseImportFile：JSON / CSV 解析', () => {
  it('解析新结构 JSON（views / favorites）', async () => {
    const text = JSON.stringify({
      videos: [{ bvid: 'BVJSON', title: '标题', pubdate: T0, uploader_mid: 1, tname: '知识', tag_ids: [1] }],
      views: [{ bvid: 'BVJSON', view_time: T0, progress: 90, device: '手机端', source: 'console', snapshot_ts: 100 }],
      favorites: [{ bvid: 'BVJSON', fav_time: T0, folder_id: 10, source: 'console', snapshot_ts: 100 }],
    });
    const preview = await parseImportFile(makeFile('data.json', text));
    expect(preview.issues).toHaveLength(0);
    expect(preview.raw.videos).toHaveLength(1);
    expect(preview.raw.views[0].progress).toBe(90);
    expect(preview.raw.favorites[0].folder_id).toBe(10);
  });

  it('兼容旧字段 history 映射为 view', async () => {
    const text = JSON.stringify({
      videos: [{ bvid: 'BVH', title: '标题', pubdate: T0, uploader_mid: 1 }],
      history: [{ bvid: 'BVH', view_time: T0, progress: 50 }],
    });
    const preview = await parseImportFile(makeFile('old.json', text));
    expect(preview.raw.views).toHaveLength(1);
    expect(preview.raw.videos[0].tname).toBe('');
  });

  it('损坏 JSON 收集错误而非抛异常', async () => {
    const preview = await parseImportFile(makeFile('bad.json', '{not json'));
    expect(preview.issues.some((issue) => issue.message.includes('JSON 解析失败'))).toBe(true);
    expect(preview.raw.views).toEqual([]);
  });

  it('解析含 kind 列 CSV：view / fav / folder', async () => {
    const csv = [
      'kind,bvid,view_time,progress,fav_time,folder_id,snapshot_ts',
      `view,BVCSV,${T0},85,,,100`,
      `fav,BVCSV,,${T0 + 10},10,100`,
      `video,BVCSV,,,,,,`,
    ].join('\n');
    const preview = await parseImportFile(makeFile('data.csv', csv));
    expect(preview.format).toBe('csv');
    expect(preview.raw.views).toHaveLength(1);
    expect(preview.raw.views[0].progress).toBe(85);
    expect(preview.raw.favorites).toHaveLength(1);
    expect(preview.raw.videos).toHaveLength(1);
  });

  it('缺少 kind 列的 CSV 收集表头错误', async () => {
    const preview = await parseImportFile(makeFile('bad.csv', 'bvid,view_time\nBV1,1700000000\n'));
    expect(preview.issues.some((issue) => issue.field === 'kind')).toBe(true);
  });
});
