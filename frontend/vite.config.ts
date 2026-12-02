import { defineConfig } from 'vitest/config';
import { ServerResponse } from 'node:http';
import { loadEnv, type ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.API_PROXY_TARGET || 'http://localhost:8085';
  const apiProxy: ProxyOptions = {
    target,
    changeOrigin: true,
    configure(proxy) {
      proxy.on('error', (error, _request, response) => {
        if ((error as NodeJS.ErrnoException).code !== 'ECONNREFUSED') return;
        if (!(response instanceof ServerResponse) || response.headersSent || response.writableEnded) return;
        response.writeHead(502, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify({ code: 'NETWORK', message: 'Could not reach the gateway.' }));
      });
    },
  };

  return {
    plugins: [react()],
    server: {
      port: 5173,
      strictPort: true,
      proxy: { '/api': apiProxy },
    },
    preview: {
      port: 4173,
      proxy: { '/api': apiProxy },
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      css: false,
      restoreMocks: true,
    },
  };
});
