#!/usr/bin/env node
/**
 * 本地预览服务启停工具（仅使用 Node.js 内置模块，不新增任何依赖）。
 *
 * 支持的命令：start | stop | restart | status | -h/--help
 * 默认命令：start
 *
 * 底层服务命令：
 *   npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
 *
 * 运行时文件：
 *   .runtime/local-service.pid  记录本工具启动的服务进程 PID
 *   .runtime/local-service.log  服务进程 stdout / stderr 日志
 */

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** 固定监听地址，不启用静默换端口。 */
const HOST = '127.0.0.1';
const PORT = 4173;
const BASE_URL = `http://${HOST}:${PORT}/`;
const IMPORT_URL = `${BASE_URL}#/import`;

/** 写入 PID 文件的标记，便于人工核对记录来源。 */
const MARKER = 'bili-interaction-insight-local-service';

/** 所有路径都相对于本脚本所在的仓库根目录解析，避免受调用目录影响。 */
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.dirname(SCRIPT_DIR);
const RUNTIME_DIR = path.join(ROOT_DIR, '.runtime');
const PID_FILE = path.join(RUNTIME_DIR, 'local-service.pid');
const LOG_FILE = path.join(RUNTIME_DIR, 'local-service.log');

/** 向控制台输出一行提示。 */
function print(message = '') {
  console.log(message);
}

/** 向运行日志追加一行带时间戳的记录；日志失败不影响主流程。 */
function logLine(message) {
  try {
    fs.mkdirSync(RUNTIME_DIR, { recursive: true });
    fs.appendFileSync(LOG_FILE, `[${new Date().toISOString()}] ${message}\n`, 'utf8');
  } catch {
    // 忽略日志写入失败，避免影响服务启停主流程。
  }
}

/** 简单延时，用于轮询等待。 */
function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * 读取 PID 记录。兼容 JSON 记录与早期纯数字格式；文件损坏时返回 null。
 * @returns {{pid: number, host?: string, port?: number, url?: string, startedAt?: string, marker?: string}|null}
 */
function readPidRecord() {
  try {
    if (!fs.existsSync(PID_FILE)) return null;
    const raw = fs.readFileSync(PID_FILE, 'utf8').trim();
    if (!raw) return null;
    if (/^\d+$/.test(raw)) return { pid: Number(raw) };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.pid !== 'number' || parsed.pid <= 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** 写入 PID 记录（JSON 格式，便于人工排查）。 */
function writePidRecord(record) {
  fs.mkdirSync(RUNTIME_DIR, { recursive: true });
  fs.writeFileSync(PID_FILE, `${JSON.stringify(record, null, 2)}\n`, 'utf8');
}

/** 删除 PID 文件；不存在时静默忽略。 */
function removePidFile() {
  try {
    fs.unlinkSync(PID_FILE);
  } catch {
    // 文件不存在属于预期情况，无需处理。
  }
}

/**
 * 判断进程是否存在。signal 0 不发送实际信号，仅做存在性探测。
 * EPERM 表示进程存在但无权限发信号，同样视为存活。
 */
function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return Boolean(err && err.code === 'EPERM');
  }
}

/**
 * 只终止指定 PID 及其子进程树，绝不按端口或模糊进程名批量杀进程。
 * Windows 使用 taskkill /T /F；POSIX 使用进程组信号。
 * @returns {boolean} 进程是否已不在运行。
 */
function killProcessTree(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
      encoding: 'utf8',
      windowsHide: true,
    });
  } else {
    try {
      process.kill(-pid, 'SIGTERM');
    } catch {
      try {
        process.kill(pid, 'SIGTERM');
      } catch {
        // 进程可能已经退出，交由下方存活检查判定。
      }
    }
  }
  return !isProcessAlive(pid);
}

/**
 * TCP 端口探测。
 * @returns {Promise<boolean>} true 表示端口上有程序监听。
 */
function isPortOpen(host, port, timeoutMs = 500) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(value);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(port, host);
  });
}

/**
 * HTTP 探测，确认服务确实返回了响应。
 * @returns {Promise<{ok: boolean, statusCode?: number, reason?: string}>}
 */
function httpProbe(url, timeoutMs = 1000) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve({ ok: true, statusCode: res.statusCode });
    });
    req.setTimeout(timeoutMs, () => {
      req.destroy();
      resolve({ ok: false, reason: 'timeout' });
    });
    req.once('error', (err) => {
      resolve({ ok: false, reason: (err && err.code) || 'error' });
    });
  });
}

/** 轮询等待服务就绪，总超时约 9 秒。 */
async function waitForService(url, attempts = 30, delayMs = 300) {
  for (let i = 0; i < attempts; i += 1) {
    const result = await httpProbe(url);
    if (result.ok) return result;
    await sleep(delayMs);
  }
  return { ok: false, reason: 'timeout' };
}

/** 打印统一的访问地址信息。 */
function printUrls() {
  print(`  面板地址  : ${BASE_URL}`);
  print(`  数据导入页: ${IMPORT_URL}`);
}

/** 启动本地服务。 */
async function start() {
  const existing = readPidRecord();
  if (existing && isProcessAlive(existing.pid)) {
    const probe = await httpProbe(BASE_URL);
    if (probe.ok) {
      print(`[OK] 服务已在运行 (PID ${existing.pid}, HTTP ${probe.statusCode})。`);
      printUrls();
      return 0;
    }
    print(`[WARN] PID ${existing.pid} 的进程仍存在，但 ${HOST}:${PORT} 无 HTTP 响应。`);
    print('       将先终止该记录进程，再重新启动。');
    logLine(`start: stale process pid=${existing.pid}, terminating before restart`);
    killProcessTree(existing.pid);
    // 等待被终止的进程真正退出并释放端口，最多约 2 秒，
    // 避免刚杀掉旧进程就立刻探测端口、误判为被其他程序占用。
    for (let i = 0; i < 20 && isProcessAlive(existing.pid); i += 1) {
      await sleep(100);
    }
    removePidFile();
  } else if (existing) {
    print(`[INFO] PID 文件记录的进程 (PID ${existing.pid}) 已退出，自动清理失效记录。`);
    logLine(`start: stale pid file pid=${existing.pid}, self-healed`);
    removePidFile();
  }

  if (await isPortOpen(HOST, PORT)) {
    print(`[ERROR] 端口 ${HOST}:${PORT} 已被其他程序占用。`);
    print('        本工具不会终止未知进程，请自行关闭占用端口的程序后重试。');
    print(`        Windows 排查命令: netstat -ano | findstr :${PORT}`);
    print(`        日志文件: ${LOG_FILE}`);
    logLine(`start: port ${HOST}:${PORT} occupied by unknown process, aborted`);
    return 1;
  }

  fs.mkdirSync(RUNTIME_DIR, { recursive: true });
  const logFd = fs.openSync(LOG_FILE, 'a');
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const args = ['run', 'preview', '--', '--host', HOST, '--port', String(PORT), '--strictPort'];

  let child;
  try {
    child = spawn(npmCmd, args, {
      cwd: ROOT_DIR,
      detached: true,
      stdio: ['ignore', logFd, logFd],
      windowsHide: true,
      shell: process.platform === 'win32',
    });
  } catch (err) {
    fs.closeSync(logFd);
    print(`[ERROR] 服务进程启动失败: ${(err && err.message) || err}`);
    logLine(`start: spawn failed: ${(err && err.message) || err}`);
    return 1;
  }

  child.once('error', (err) => {
    logLine(`child error: ${(err && err.message) || err}`);
  });

  const record = {
    pid: child.pid,
    host: HOST,
    port: PORT,
    url: BASE_URL,
    importUrl: IMPORT_URL,
    startedAt: new Date().toISOString(),
    marker: MARKER,
  };
  writePidRecord(record);
  fs.closeSync(logFd);
  child.unref();

  logLine(`start: spawned pid=${child.pid}, command=${npmCmd} ${args.join(' ')}`);
  print(`正在启动本地服务 (PID ${child.pid}) ...`);

  const result = await waitForService(BASE_URL);
  if (!result.ok) {
    killProcessTree(child.pid);
    removePidFile();
    print(`[ERROR] 服务启动失败或超时 (${result.reason})。`);
    print(`        请查看日志: ${LOG_FILE}`);
    logLine(`start: service did not become ready (${result.reason}), cleaned up`);
    return 1;
  }

  print('[OK] 本地服务已就绪。');
  printUrls();
  print(`  日志文件  : ${LOG_FILE}`);
  logLine(`start: service ready pid=${child.pid}, HTTP ${result.statusCode}`);
  return 0;
}

/** 停止本地服务，只终止 PID 文件中记录的进程树。 */
async function stop() {
  const existing = readPidRecord();
  if (!existing) {
    removePidFile();
    print('[INFO] 未找到有效的 PID 记录，服务未在运行（或已被手动关闭）。');
    return 0;
  }
  if (!isProcessAlive(existing.pid)) {
    print(`[INFO] PID ${existing.pid} 对应的进程已退出，清理失效记录（自愈）。`);
    logLine(`stop: stale pid file pid=${existing.pid}, self-healed`);
    removePidFile();
    return 0;
  }

  print(`正在停止本地服务 (PID ${existing.pid}) ...`);
  const killed = killProcessTree(existing.pid);
  for (let i = 0; i < 20 && isProcessAlive(existing.pid); i += 1) {
    await sleep(100);
  }
  removePidFile();

  if (isProcessAlive(existing.pid)) {
    print(`[ERROR] 进程 ${existing.pid} 未能终止，请手动处理。`);
    if (process.platform === 'win32') {
      print(`        排查命令: tasklist /FI "PID eq ${existing.pid}"`);
    }
    logLine(`stop: failed to terminate pid=${existing.pid}`);
    return 1;
  }

  print('[OK] 本地服务已停止。');
  logLine(`stop: terminated pid=${existing.pid}, killed=${killed}`);
  return 0;
}

/** 重启：先停止再启动。 */
async function restart() {
  const stopCode = await stop();
  if (stopCode !== 0) {
    print('[WARN] 停止阶段未完全成功，仍将继续尝试启动。');
  }
  await sleep(300);
  return start();
}

/** 查看服务状态与端口探测结果。 */
async function status() {
  const existing = readPidRecord();
  const probe = await httpProbe(BASE_URL);
  const portText = probe.ok
    ? `可达 (HTTP ${probe.statusCode})`
    : `不可达 (${probe.reason || 'no response'})`;

  if (!existing) {
    print('状态: NOT RUNNING（无有效 PID 记录）');
    print(`进程: 无`);
  } else {
    const alive = isProcessAlive(existing.pid);
    const running = alive && probe.ok;
    print(`状态: ${running ? 'RUNNING' : 'NOT RUNNING'}`);
    print(`进程: PID ${existing.pid} (${alive ? '存活' : '已退出'})`);
    if (existing.startedAt) print(`启动时间: ${existing.startedAt}`);
  }
  print(`端口 ${HOST}:${PORT}: ${portText}`);
  printUrls();
  print(`  日志文件  : ${LOG_FILE}`);
  return 0;
}

/** 显示帮助信息。 */
function help() {
  print('用法: local-service.bat [命令]');
  print('');
  print('命令:');
  print('  start        启动本地服务（双击 bat 时的默认行为）');
  print('  stop         停止本工具记录的本地服务');
  print('  restart      先停止再启动');
  print('  status       查看运行状态、PID 与端口探测结果');
  print('  -h / --help  显示本帮助');
  print('');
  printUrls();
}

/** 主入口：解析命令并分发，统一处理异常与退出码。 */
async function main() {
  const command = String(process.argv[2] || 'start').toLowerCase();
  let exitCode = 0;
  try {
    switch (command) {
      case 'start':
        exitCode = await start();
        break;
      case 'stop':
        exitCode = await stop();
        break;
      case 'restart':
        exitCode = await restart();
        break;
      case 'status':
        exitCode = await status();
        break;
      case '-h':
      case '--help':
      case 'help':
        help();
        break;
      default:
        print(`[ERROR] 未知命令: ${command}`);
        help();
        exitCode = 1;
        break;
    }
  } catch (err) {
    const detail = (err && err.stack) || (err && err.message) || String(err);
    print(`[ERROR] 未预期的错误: ${detail}`);
    logLine(`fatal: ${detail}`);
    exitCode = 1;
  }
  process.exit(exitCode);
}

await main();
