/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages serverer appen under /<repo>/. Lokalt brukes rot.
const base = process.env.GITHUB_PAGES === 'true' ? '/bjelkeapp/' : '/';

export default defineConfig({
  base,
  plugins: [react()],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
