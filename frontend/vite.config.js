import { fileURLToPath } from 'node:url';
import tailwind from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, root, '');
  return {
    plugins: [react(), tailwind()],
    server: {
      host: '127.0.0.1',
      port: Number(env.FRONTEND_PORT || 5518),
      strictPort: true,
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:' + (env.BACKEND_PORT || 5517),
          changeOrigin: false,
        },
      },
    },
    build: {
      outDir: '../dist',
      emptyOutDir: true,
      // Serve small font subsets as files under the server's font-src 'self' policy.
      assetsInlineLimit: 0,
    },
  };
});
