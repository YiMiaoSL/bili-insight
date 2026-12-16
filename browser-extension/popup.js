/**
 * Bili Insight 采集器 — Popup 逻辑
 * 负责：检测当前页面、用扩展 API 注入采集脚本（豁免页面 CSP）、
 *       实时渲染进度/结果、超时诊断、恢复上次状态、配置分析网站地址。
 */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const els = {
    envBadge: $('envBadge'), pageHint: $('pageHint'),
    statVideos: $('statVideos'), statViews: $('statViews'),
    statFavs: $('statFavs'), statFolders: $('statFolders'),
    stageText: $('stageText'), detailText: $('detailText'), barFill: $('barFill'),
    collectBtn: $('collectBtn'), downloadBtn: $('downloadBtn'),
    resultBox: $('resultBox'), resultDetail: $('resultDetail'),
    errorBox: $('errorBox'), siteLink: $('siteLink'),
    siteInput: $('siteInput'), saveSiteBtn: $('saveSiteBtn'),
  };

  const PHASE_LABEL = { idle: '待命', running: '采集中', done: '完成', error: '出错' };
  const SITE_DEFAULT = 'http://127.0.0.1:4173/#/import';
  const LEGACY_SITE_DEFAULT = 'http://127.0.0.1:5173/#/import';

  let isBiliPage = false;
  let currentTabId = null;
  let running = false;
  let lastFilename = '';
  let watchdog = null; // 注入后无响应的看门狗计时器

  function setBadge(text, cls) {
    els.envBadge.textContent = text;
    els.envBadge.className = 'badge ' + cls;
  }

  function renderState(state) {
    const c = state.counters || {};
    els.statVideos.textContent = c.videos || 0;
    els.statViews.textContent = c.views || 0;
    els.statFavs.textContent = c.favorites || 0;
    els.statFolders.textContent = c.folders || 0;

    els.stageText.textContent = state.phase === 'running'
      ? (PHASE_LABEL.running + (state.stage ? ' · ' + state.stage : ''))
      : (PHASE_LABEL[state.phase] || '待命');
    els.detailText.textContent = state.detail || (state.phase === 'idle' ? '点击下方按钮开始采集' : '');

    let pct = 0;
    if (state.phase === 'running') {
      const stageMap = { '启动': 3, '登录': 8, '收藏': 20, '历史': 65, '导出': 96 };
      pct = stageMap[state.stage] || 10;
      if (state.stage === '收藏') pct = Math.min(60, 20 + Math.floor((c.favorites || 0) / 3));
      if (state.stage === '历史') pct = Math.min(95, 65 + Math.floor((c.views || 0) / 4));
    } else if (state.phase === 'done') pct = 100;
    els.barFill.style.width = pct + '%';

    running = state.phase === 'running';
    els.collectBtn.disabled = !isBiliPage || running;
    els.collectBtn.textContent = running ? '采集中…（请保持页面打开）' : '开始采集';

    els.errorBox.hidden = state.phase !== 'error';
    if (state.phase === 'error') els.errorBox.textContent = '采集失败：' + (state.message || '未知错误');

    els.resultBox.hidden = state.phase !== 'done';
    if (state.phase === 'done') {
      lastFilename = state.filename || '';
      const c2 = state.counters || {};
      els.resultDetail.textContent =
        (state.filename ? '文件：' + state.filename + '\n' : '') +
        '共 ' + (c2.videos || 0) + ' 个视频 / ' + (c2.views || 0) + ' 条观看 / ' +
        (c2.favorites || 0) + ' 条收藏，已下载到本地。' +
        (state.note ? '\n\n提示：' + state.note : '');
      els.downloadBtn.hidden = false;
    } else {
      els.downloadBtn.hidden = !lastFilename;
    }
  }

  async function detectPage() {
    return new Promise((resolve) => {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = tabs && tabs[0];
        currentTabId = tab ? tab.id : null;
        const url = (tab && tab.url) || '';
        isBiliPage = /^https?:\/\/(www|space)\.bilibili\.com\//.test(url);
        if (isBiliPage) {
          setBadge('B站页面 ✓', 'badge-ok');
          els.pageHint.className = 'hint hint-ok';
          els.pageHint.innerHTML = '已检测到 bilibili 页面，可直接采集。请确认<b>已登录</b>。';
        } else {
          setBadge('非B站页面', 'badge-warn');
          els.pageHint.className = 'hint hint-warn';
          els.pageHint.innerHTML = '请在已登录的 <b>bilibili.com</b> 页面打开本扩展。';
        }
        resolve();
      });
    });
  }

  function loadState() {
    chrome.runtime.sendMessage({ type: 'GET_STATE' }, (resp) => {
      if (resp && resp.ok) renderState(resp.state);
    });
  }

  function showInjectError(msg) {
    clearWatchdog();
    els.errorBox.hidden = false;
    els.errorBox.textContent = msg;
    els.collectBtn.disabled = false;
    els.collectBtn.textContent = '重新开始采集';
  }

  function clearWatchdog() {
    if (watchdog) { clearTimeout(watchdog); watchdog = null; }
  }

  function armWatchdog() {
    clearWatchdog();
    watchdog = setTimeout(() => {
      if (!running) return; // 已在跑（收到过进度）则不管
      showInjectError(
        '采集脚本未能启动（10 秒无响应）。请刷新 bilibili 页面后重试：' +
        '打开目标页面按 F5，再点扩展图标采集。若仍失败，请在扩展详情页确认已启用并重新加载扩展。'
      );
    }, 10000);
  }

  function injectScript() {
    // 优先 MAIN world；老版本浏览器不支持 world 参数时降级为默认（ISOLATED world 亦可同源 fetch）
    const tryInject = (world) => new Promise((resolve, reject) => {
      const details = { target: { tabId: currentTabId }, files: ['collector-main.js'] };
      if (world) details.world = world;
      try {
        chrome.scripting.executeScript(details, () => {
          const err = chrome.runtime.lastError;
          if (err) reject(new Error(err.message));
          else resolve();
        });
      } catch (e) { reject(e); }
    });

    return tryInject('MAIN').catch((err) => {
      // 不支持 MAIN world（Chrome <111）→ 降级重试
      if (/world|Invalid|unknown/i.test(err.message || '')) return tryInject(null);
      throw err;
    });
  }

  function startCollect() {
    if (!isBiliPage || !currentTabId || running) return;
    els.resultBox.hidden = true;
    els.errorBox.hidden = true;
    els.collectBtn.disabled = true;
    els.collectBtn.textContent = '正在启动采集…';

    injectScript().then(() => {
      // 脚本已注入；启动看门狗，若 10 秒内无任何进度则提示
      armWatchdog();
      els.stageText.textContent = '采集中 · 启动';
      els.detailText.textContent = '采集已开始，请保持页面打开…';
    }).catch((err) => {
      showInjectError('注入采集脚本失败：' + ((err && err.message) || err) +
        '。请刷新 bilibili 页面后重试。');
    });
  }

  function reDownload() {
    if (!lastFilename) return;
    alert('上次采集的文件「' + lastFilename + '」已下载到浏览器「下载」目录。\n如需再次采集，请点击「开始采集」。');
  }

  function loadSite() {
    chrome.storage.local.get('analysisSite', (r) => {
      const raw = r.analysisSite;
      // 旧版默认端口 5173 迁移到当前本地服务端口 4173；用户自定义地址保持不变
      const site = !raw || raw === LEGACY_SITE_DEFAULT ? SITE_DEFAULT : raw;
      els.siteInput.value = site;
      els.siteLink.href = site;
      if (raw === LEGACY_SITE_DEFAULT) chrome.storage.local.set({ analysisSite: site });
    });
  }

  function saveSite() {
    let v = els.siteInput.value.trim() || SITE_DEFAULT;
    if (!/^https?:\/\//.test(v)) v = 'http://' + v;
    chrome.storage.local.set({ analysisSite: v }, () => {
      els.siteLink.href = v;
      els.siteInput.value = v;
      els.saveSiteBtn.textContent = '已保存';
      setTimeout(() => { els.saveSiteBtn.textContent = '保存'; }, 1200);
    });
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || !msg.type) return;
    const p = msg.payload || {};
    switch (msg.type) {
      case 'COLLECT_STARTED':
        clearWatchdog();
        running = true;
        els.collectBtn.disabled = true;
        els.collectBtn.textContent = '采集中…（请保持页面打开）';
        els.resultBox.hidden = true;
        els.errorBox.hidden = true;
        break;
      case 'COLLECT_PROGRESS':
        clearWatchdog();
        running = true;
        renderState({ phase: 'running', stage: p.stage, detail: p.detail, counters: p.counters || {} });
        break;
      case 'COLLECT_DONE':
        clearWatchdog();
        running = false;
        // 先用消息自带的统计即时渲染，避免后台 writeState 尚未落盘时读到旧状态
        renderState({
          phase: 'done', stage: '完成', detail: '文件已下载到「下载」目录',
          counters: p.counters || p.stats || {}, filename: p.filename || '',
          note: p.note || '', message: '',
        });
        loadState();
        break;
      case 'COLLECT_ERROR':
        clearWatchdog();
        running = false;
        els.collectBtn.disabled = false;
        els.collectBtn.textContent = '开始采集';
        els.errorBox.hidden = false;
        els.errorBox.textContent = '采集失败：' + (p.message || '未知错误');
        break;
      default:
        break;
    }
  });

  els.collectBtn.addEventListener('click', startCollect);
  els.downloadBtn.addEventListener('click', reDownload);
  els.saveSiteBtn.addEventListener('click', saveSite);
  els.siteInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') saveSite(); });

  (async function init() {
    await detectPage();
    loadSite();
    loadState();
  })();
})();
