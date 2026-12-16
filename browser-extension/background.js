/**
 * Bili Insight 采集器 — 后台 Service Worker
 * 职责：缓存采集进度/结果到 session 存储，供 Popup 重新打开时恢复显示；
 *       不发起任何网络请求，数据不经手后台。
 */

const STATE_KEY = 'collectorState';

const DEFAULT_STATE = {
  phase: 'idle', // idle | running | done | error
  stage: '',
  detail: '',
  counters: { videos: 0, views: 0, favorites: 0, folders: 0, uploaders: 0 },
  filename: '',
  mid: 0,
  message: '',
  note: '',
  at: 0,
};

async function readState() {
  const result = await chrome.storage.session.get(STATE_KEY);
  return { ...DEFAULT_STATE, ...(result[STATE_KEY] || {}) };
}

async function writeState(patch) {
  const current = await readState();
  const next = { ...current, ...patch, at: Date.now() };
  await chrome.storage.session.set({ [STATE_KEY]: next });
  return next;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || !msg.type) return;
  const payload = msg.payload || {};

  switch (msg.type) {
    case 'COLLECT_STARTED':
      writeState({
        phase: 'running', stage: '启动', detail: '采集已开始，请保持页面打开…',
        counters: DEFAULT_STATE.counters, filename: '', message: '', note: '', mid: 0,
      });
      break;
    case 'COLLECT_PROGRESS':
      writeState({
        phase: 'running', stage: payload.stage || '', detail: payload.detail || '',
        counters: payload.counters || DEFAULT_STATE.counters,
      });
      break;
    case 'COLLECT_DONE': {
      const note = payload.note || '';
      writeState({
        phase: 'done', stage: '完成',
        detail: '文件已下载到「下载」目录',
        counters: payload.counters || payload.stats || DEFAULT_STATE.counters,
        filename: payload.filename || '', mid: payload.mid || 0, note: note, message: '',
      });
      break;
    }
    case 'COLLECT_ERROR':
      writeState({ phase: 'error', stage: '出错', detail: '', message: payload.message || '未知错误', note: '' });
      break;
    case 'GET_STATE':
      readState().then((state) => sendResponse({ ok: true, state }));
      return true; // 异步 sendResponse
    case 'RESET_STATE':
      writeState(DEFAULT_STATE).then((state) => sendResponse({ ok: true, state }));
      return true;
    default:
      break;
  }
});
