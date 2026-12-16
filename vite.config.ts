import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { copyFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url));

/** Vite 配置：React 插件、@/ 别名、固定开发端口与静态构建输出。 */
export default defineConfig({
  // GitHub Pages 部署在 https://<user>.github.io/<repo>/ 子路径下，需要设置 base；
  // 本地开发 / 预览保持根路径，由 CI 通过 GITHUB_PAGES 环境变量开启。
  base: process.env.GITHUB_PAGES ? '/bili-insight/' : '/',
  plugins: [
    react(),
    {
      // 把根目录唯一的扩展分发包放进 dist，供导入页「下载扩展包」直接下载；
      // 只从 zip 单一来源复制，避免出现第二份会过期的副本。
      name: 'copy-extension-zip',
      apply: 'build',
      closeBundle() {
        const source = resolve(ROOT, 'bili-insight-extension.zip');
        if (existsSync(source)) copyFileSync(source, resolve(ROOT, 'dist/bili-insight-extension.zip'));
      },
    },
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    host: '127.0.0.1',
    open: false,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
  },
});
