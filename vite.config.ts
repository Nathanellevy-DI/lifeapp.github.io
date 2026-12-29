import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { copyFileSync, existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

function ghPagesPlugin() {
  return {
    name: 'gh-pages-static-files',
    closeBundle() {
      const distDir = resolve(__dirname, 'dist');
      const indexHtml = resolve(distDir, 'index.html');
      if (existsSync(indexHtml)) {
        copyFileSync(indexHtml, resolve(distDir, '404.html'));
      }
      writeFileSync(resolve(distDir, '.nojekyll'), '');
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), ghPagesPlugin()],
  resolve: {
    alias: {
      'react-native': 'react-native-web',
    },
    extensions: ['.web.tsx', '.web.ts', '.web.jsx', '.web.js', '.tsx', '.ts', '.jsx', '.js'],
  },
  define: {
    global: 'globalThis',
    __DEV__: JSON.stringify(process.env.NODE_ENV !== 'production'),
  },
  optimizeDeps: {
    include: ['react-native-web'],
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-native-web'],
          icons: ['lucide-react'],
        },
      },
    },
  },
});
