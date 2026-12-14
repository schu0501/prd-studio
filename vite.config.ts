import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { prdStudioApiPlugin } from './server/apiPlugin.ts';

export default defineConfig({
  plugins: [react(), tailwindcss(), prdStudioApiPlugin()],
  server: {
    host: '127.0.0.1',
    port: 5178,
    strictPort: true,
  },
});
