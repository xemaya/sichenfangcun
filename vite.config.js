import { defineConfig } from 'vite';

export default defineConfig({
  // 让同一份 dist 能在本地根路径、GitHub Pages 项目子路径（/sichenfangcun/）下都正常加载。
  base: './',
  server: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true,
  },
  preview: {
    host: '127.0.0.1',
    port: 4174,
    strictPort: true,
  },
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
        },
      },
    },
  },
});
