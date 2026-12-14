import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@hhf/core': fileURLToPath(new URL('../../packages/core/src/index.ts', import.meta.url)),
      '@hhf/adapters': fileURLToPath(new URL('../../packages/adapters/src/index.ts', import.meta.url)),
      '@hhf/ui': fileURLToPath(new URL('../../packages/ui/src', import.meta.url)),
      '@hhf/icons': fileURLToPath(new URL('../../packages/icons/src/index.ts', import.meta.url)),
    },
  },
  server: { host: '127.0.0.1', port: 5176, strictPort: true },
});
