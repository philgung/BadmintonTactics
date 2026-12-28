/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// BASE_PATH est défini par GitHub Actions pour GitHub Pages (ex. "/BadmintonTactics/").
// En local, l'app est servie à la racine.
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [react()],
  test: {
    environment: 'node',
  },
});
