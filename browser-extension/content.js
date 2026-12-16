/**
 * Bili Insight 采集器 — 内容脚本（隔离世界消息桥）
 *
 * 职责（不再负责注入采集脚本，注入改由 popup 用 chrome.scripting.executeScript 完成，
 * 以豁免 bilibili 页面 CSP）：
 * 1. 监听页面主世界 collector-main.js 通过 window.postMessage 发出的进度/结果，
 *    转发给扩展后台（chrome.runtime）；
 * 2. 响应 PING，供 popup 探测脚本是否已注入。
 */
(function () {
  'use strict';

  var MESSAGE_SOURCE = 'bili-insight-collector';

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.__source !== MESSAGE_SOURCE) return;
    var type = data.type;
    var payload = data.payload || {};
    if (type === 'progress') {
      chrome.runtime.sendMessage({ type: 'COLLECT_PROGRESS', payload: payload });
    } else if (type === 'done') {
      chrome.runtime.sendMessage({ type: 'COLLECT_DONE', payload: payload });
    } else if (type === 'error') {
      chrome.runtime.sendMessage({ type: 'COLLECT_ERROR', payload: payload });
    }
  });

  chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
    if (!msg) return;
    if (msg.type === 'PING') {
      sendResponse({ ok: true, url: location.href });
    } else if (msg.type === 'START_COLLECT') {
      // 兼容旧入口：若仍收到该消息，回一个明确提示，引导走新的执行脚本注入路径。
      sendResponse({ ok: false, message: '请使用弹窗中的「开始采集」按钮' });
    }
  });
})();
