/**
 * Bili Insight — 页面主世界采集脚本
 *
 * 由 popup 通过 chrome.scripting.executeScript({ world: 'MAIN', files: ['collector-main.js'] }) 注入。
 * 运行在 bilibili 页面「主世界」：同源 fetch 自动携带登录 Cookie、无 CORS 问题，
 * 等价于在控制台手动运行采集脚本；由扩展注入，因此不受页面 CSP 限制。
 * 进度/结果通过 window.postMessage 回传给 content.js（隔离世界），再转发给扩展后台。
 *
 * 解析约定与 src/lib/collector.ts 保持一致：
 * - history 项 bvid 在 item.history.bvid，UP 主在 author_mid/author_name/author_face，
 *   分区名在 tag_name；游标用 max + view_at + business 三元组，首屏不传 business。
 * - fav resource 的 medias 没有 tname，允许为空，之后有上限地按 bvid 补全。
 */
(function () {
  'use strict';

  var SRC = 'bili-insight-collector';

  // B站经典 tid → tname 静态映射（公开分区表，覆盖常见主分区与二级分区）。
  var TID_TO_TNAME = {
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
    11: '电视剧', 185: '国产剧', 187: '海外剧'
  };
  var MAX_TNAME_FILL = 600;       // 分区补全上限，防止 3000+ 收藏全部打 view 接口
  var FILL_CONCURRENCY = 3;       // 并发 3
  var FILL_GAP_MS = 200;          // 每批间隔约 200ms

  // 防重复注入：同一页面只允许一个采集任务在跑
  if (window.__biliInsightCollecting) {
    window.postMessage({ __source: SRC, type: 'error', payload: { message: '采集正在进行中，请稍候' } }, '*');
    return;
  }
  window.__biliInsightCollecting = true;

  function emit(type, payload) {
    window.postMessage({ __source: SRC, type: type, payload: payload || {} }, '*');
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function now() { return Math.floor(Date.now() / 1000); }
  function get(url) {
    return fetch(url, { credentials: 'include' }).then(function (res) {
      if (!res.ok) {
        var err = new Error('HTTP ' + res.status + '（可能触发风控 412，请稍后重试）');
        err.status = res.status;
        throw err;
      }
      return res.json();
    }).then(function (json) {
      return { code: Number(json.code || 0), data: json.data || {} };
    });
  }
  function getOk(url) {
    return get(url).then(function (r) {
      if (r.code !== 0) throw new Error('接口返回 code=' + r.code + '：' + (r.message || '请检查登录状态'));
      return r.data;
    });
  }
  function isRecord(v) { return Boolean(v) && typeof v === 'object' && !Array.isArray(v); }
  function asRecord(v) { return isRecord(v) ? v : {}; }
  function records(v) { return Array.isArray(v) ? v.filter(isRecord) : []; }
  function text(v) { return v == null ? '' : (typeof v === 'object' ? '' : String(v)); }
  function num(v) { var n = Number(v); return Number.isFinite(n) ? n : 0; }
  function is412(code, err) { return code === 412 || code === -412 || Boolean(err && err.status === 412); }

  function parseHistoryItem(raw) {
    var nested = asRecord(raw.history);
    var owner = asRecord(raw.owner);
    var bvid = text(nested.bvid) || text(raw.bvid);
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
  }
  function readCursor(data) {
    var root = asRecord(data);
    var c = asRecord(root.cursor);
    return {
      list: records(root.list),
      cursor: root.cursor ? { max: num(c.max), viewAt: num(c.view_at), business: text(c.business) } : null
    };
  }
  function buildHistoryUrl(cursor) {
    var url = 'https://api.bilibili.com/x/web-interface/history/cursor?max=' + cursor.max +
      '&view_at=' + cursor.viewAt + '&ps=20&type=archive';
    if (cursor.business) url += '&business=' + encodeURIComponent(cursor.business);
    return url;
  }
  function hasMore(data, previous) {
    if (data.list.length === 0 || !data.cursor) return false;
    var next = data.cursor;
    if (next.max <= 0 || next.viewAt <= 0) return false;
    return !(next.max === previous.max && next.viewAt === previous.viewAt && next.business === previous.business);
  }

  (async function () {
    var counters = {
      videos: 0, views: 0, favorites: 0, folders: 0, uploaders: 0,
      tnameFilled: 0, tnameAttempted: 0
    };
    var guard = null;
    var timedOut = false;

    function progress(stage, detail) {
      emit('progress', { stage: stage, detail: detail, counters: counters });
    }
    function checkTimeout() {
      if (timedOut) throw new Error('采集超时（超过 8 分钟），可能网络较慢或接口限流，请稍后重试');
    }

    try {
      // 总体超时保护：8 分钟，防止某个 fetch 永久挂起导致"卡住不动"
      guard = setTimeout(function () { timedOut = true; }, 8 * 60 * 1000);

      progress('登录', '正在读取当前登录状态…');
      var nav = await getOk('https://api.bilibili.com/x/web-interface/nav');
      checkTimeout();
      var myMid = num(nav && nav.mid);
      if (!myMid) throw new Error('未登录，请先在 bilibili.com 登录后再采集');
      progress('登录', '已登录 UID ' + myMid);

      var out = { videos: [], uploaders: [], tags: [], folders: [], views: [], favorites: [] };
      var seenVideo = new Map();
      var seenUp = new Map();
      var seenView = new Set();
      var seenFav = new Set();

      function addUploader(mid, name, face) {
        if (!mid) return;
        if (seenUp.has(mid)) {
          var up = seenUp.get(mid);
          if (!up.name || up.name === '未知 UP 主') up.name = name || up.name;
          if (!up.face && face) up.face = face;
          return;
        }
        var created = { mid: mid, name: name || '未知 UP 主', face: face || '' };
        seenUp.set(mid, created);
        out.uploaders.push(created);
        counters.uploaders = out.uploaders.length;
      }
      function addVideo(v) {
        if (!v.bvid) return;
        var video = seenVideo.get(v.bvid);
        if (!video) {
          video = {
            bvid: v.bvid, aid: v.aid || 0, title: v.title || v.bvid, cover: v.cover || '',
            duration: v.duration || 0, pubdate: v.pubdate || 0, uploader_mid: v.uploaderMid || 0,
            tname: v.tname || '', tag_ids: [], invalid: false
          };
          seenVideo.set(v.bvid, video);
          out.videos.push(video);
          counters.videos = out.videos.length;
        } else {
          // 收藏接口无 tname、历史接口有 tag_name：同一视频的空字段互相补齐。
          if (!video.tname && v.tname) video.tname = v.tname;
          if (!video.uploader_mid && v.uploaderMid) video.uploader_mid = v.uploaderMid;
          if ((!video.title || video.title === video.bvid) && v.title) video.title = v.title;
          if (!video.cover && v.cover) video.cover = v.cover;
          if (!video.duration && v.duration) video.duration = v.duration;
          if (!video.pubdate && v.pubdate) video.pubdate = v.pubdate;
          if (!video.aid && v.aid) video.aid = v.aid;
        }
        addUploader(v.uploaderMid, v.uploaderName, v.uploaderFace);
      }
      function addView(h) {
        var key = h.bvid + '|' + h.viewTime;
        if (seenView.has(key)) return;
        seenView.add(key);
        out.views.push({
          bvid: h.bvid, view_time: h.viewTime, progress: Math.min(100, h.progress || 0),
          device: h.device || '未知设备', source: 'api', snapshot_ts: now()
        });
        counters.views = out.views.length;
      }
      function addFavorite(m, folderId) {
        var bvid = text(m.bvid || m.bv_id);
        if (!bvid) return;
        var upper = asRecord(m.upper);
        addVideo({
          bvid: bvid, aid: num(m.aid), title: text(m.title) || bvid, cover: text(m.cover),
          duration: num(m.duration), pubdate: num(m.pubdate || m.ctime),
          uploaderMid: num(upper.mid), uploaderName: text(upper.name), uploaderFace: text(upper.face),
          // fav resource 实测没有 tname/tid，这里允许为空。
          tname: text(m.tname)
        });
        var key = bvid + '|' + folderId;
        if (seenFav.has(key)) return;
        seenFav.add(key);
        out.favorites.push({
          bvid: bvid, fav_time: num(m.fav_time) || now(), folder_id: folderId,
          source: 'api', snapshot_ts: now()
        });
        counters.favorites = out.favorites.length;
      }

      // 1) 收藏：全部视频收藏夹 + 逐夹翻页
      progress('收藏', '正在获取收藏夹列表…');
      var folderData = await getOk('https://api.bilibili.com/x/v3/fav/folder/created/list-all?up_mid=' + myMid + '&type=2');
      var folderRoot = asRecord(folderData);
      var folders = records(Array.isArray(folderData) ? folderData : folderRoot.list);
      checkTimeout();
      for (var fi = 0; fi < folders.length; fi++) {
        var folderId = num(folders[fi].id);
        if (!folderId) continue;
        out.folders.push({
          id: folderId,
          name: text(folders[fi].title) || '收藏夹 ' + folderId,
          total: num(folders[fi].media_count) || 0
        });
      }
      counters.folders = out.folders.length;
      if (folders.length === 0) {
        progress('收藏', '未获取到视频收藏夹（可能收藏夹为空或未登录），跳过收藏采集');
      } else {
        progress('收藏', '共 ' + out.folders.length + ' 个收藏夹，开始采集…');
      }

      for (var f2 of out.folders) {
        progress('收藏', '收藏夹「' + f2.name + '」…');
        var pn = 1;
        while (pn <= 100) {
          var r = asRecord(await getOk('https://api.bilibili.com/x/v3/fav/resource/list?media_id=' + f2.id +
            '&pn=' + pn + '&ps=20&order=mtime&type=0&tid=0'));
          checkTimeout();
          var medias = records(r.medias);
          for (var m of medias) addFavorite(m, f2.id);
          progress('收藏', '收藏夹「' + f2.name + '」已累计 ' + out.favorites.length + ' 条收藏…');
          if (!r.has_more || medias.length === 0) break;
          pn++;
          await sleep(1200);
        }
        await sleep(1200);
      }
      progress('收藏', '收藏采集完成，共 ' + out.favorites.length + ' 条');

      // 2) 历史：max + view_at + business 三元组游标翻页；首屏不传 business
      progress('历史', '正在采集观看历史（约近 90 天）…');
      var cursor = { max: 0, viewAt: 0, business: '' };
      for (var i = 0; i < 100; i++) {
        var historyData = readCursor(await getOk(buildHistoryUrl(cursor)));
        checkTimeout();
        for (var h of historyData.list) {
          var parsed = parseHistoryItem(h);
          if (!parsed) continue;
          addVideo(parsed);
          addView(parsed);
        }
        progress('历史', '已采集历史 ' + out.views.length + ' 条…');
        if (!hasMore(historyData, cursor)) break;
        cursor = historyData.cursor;
        await sleep(1200);
      }
      progress('历史', '观看历史采集完成，共 ' + out.views.length + ' 条');

      // 3) 有上限的 tname 补全：仅对 tname 为空的视频，并发 3，412 立即停止
      var targets = [];
      var seenTarget = new Set();
      for (var v of out.videos) {
        if (v.tname || seenTarget.has(v.bvid) || targets.length >= MAX_TNAME_FILL) continue;
        seenTarget.add(v.bvid);
        targets.push(v.bvid);
      }
      var stopped = false;
      if (targets.length > 0) {
        progress('分区补全', '待补全分区 ' + targets.length + ' 条，开始补全…');
        for (var offset = 0; offset < targets.length && !stopped; offset += FILL_CONCURRENCY) {
          var batch = targets.slice(offset, offset + FILL_CONCURRENCY);
          await Promise.all(batch.map(async function (bvid) {
            if (stopped) return;
            counters.tnameAttempted++;
            try {
              var res = await get('https://api.bilibili.com/x/web-interface/view?bvid=' + encodeURIComponent(bvid));
              if (is412(res.code, null)) { stopped = true; return; }
              if (res.code !== 0) return;
              var detail = asRecord(res.data);
              var tname = text(detail.tname) || TID_TO_TNAME[num(detail.tid)] || '';
              if (stopped || !tname) return;
              var video = seenVideo.get(bvid);
              if (video && !video.tname) {
                video.tname = tname;
                counters.tnameFilled++;
              }
            } catch (err) {
              if (is412(0, err)) stopped = true;
            }
          }));
          var done = Math.min(offset + batch.length, targets.length);
          progress('分区补全', '正在补全分区 ' + done + '/' + targets.length +
            '（已补全 ' + counters.tnameFilled + ' 条）' + (stopped ? '，触发风控已停止' : ''));
          if (!stopped) await sleep(FILL_GAP_MS);
        }
      }

      // 4) 生成 JSON 并下载（在页面上下文，不受扩展消息大小限制）
      progress('导出', '正在生成 JSON 文件…');
      var d = new Date();
      function pad(n) { return String(n).padStart(2, '0'); }
      var filename = 'bili-insight-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) +
        '-' + pad(d.getHours()) + pad(d.getMinutes()) + '.json';
      var blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);

      if (guard) clearTimeout(guard);
      window.__biliInsightCollecting = false;
      emit('done', {
        filename: filename,
        stats: counters,
        counters: counters, // 与 progress/后台状态字段名保持一致
        mid: myMid,
        note: stopped
          ? '分区补全触发 412 已停止，剩余未分类视频不影响观看/收藏数据'
          : (targets.length > counters.tnameFilled
            ? '部分视频分区未能补全，仍保留为「未分类」，不影响观看/收藏数据'
            : '')
      });
    } catch (err) {
      if (guard) clearTimeout(guard);
      window.__biliInsightCollecting = false;
      emit('error', { message: (err && err.message) || String(err) });
    }
  })();
})();
