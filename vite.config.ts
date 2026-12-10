import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/tests/setup.ts',
    exclude: ['**/node_modules/**', '**/server/**', '**/dist/**'],
    // No cargar .env.local en tests — evita que VITE_API_BASE_URL active la API
    env: {
      VITE_API_BASE_URL: '',
    },
  },
});
