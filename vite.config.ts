import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative asset URLs let the same build run at a domain root or under a
  // sub-path such as https://<user>.github.io/universe-ascii/.
  base: './',
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    target: 'es2022',
    // Published next to credits.html, which links to it.
    license: { fileName: 'licenses.txt' },
    chunkSizeWarningLimit: 1500,
    rolldownOptions: {
      output: {
        // Libraries and tables of numbers change far less often than the rest, so that browsers can keep
        // them between visits.
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/](three|@react-three)[\\/]/ },
            { name: 'libraries', test: /node_modules[\\/]/ },
            { name: 'tables', test: /(\.json|Tables\.ts)$/ },
          ],
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
