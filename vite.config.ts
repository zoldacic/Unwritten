/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Relative paths, so the build runs from any folder (GitHub Pages serves it from /<repo>/).
  base: './',
  test: { globals: true },
});
