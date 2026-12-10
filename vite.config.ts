import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';

const ROOT_DIR =
  typeof import.meta.dirname === 'string'
    ? import.meta.dirname
    : path.dirname(fileURLToPath(import.meta.url));

const NODE_ONLY_MODULES = new Set([
  'pg',
  'pg-native',
  'express',
  'dotenv',
  'dotenv/config',
  'fs',
  'fs/promises',
  'net',
  'tls',
  'dns',
  'child_process',
  'cluster',
  'dgram',
  'http2',
  'readline',
  'stripe',
]);

export default defineConfig(() => {
  return {
    base: '/',
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'block-node-modules-in-client',
        enforce: 'pre',
        resolveId(source, importer) {
          if (!importer) return null;
          const normalizedImporter = path.resolve(importer);
          const srcDir = path.resolve(ROOT_DIR, 'src') + path.sep;
          if (!normalizedImporter.startsWith(srcDir)) return null;
          if (NODE_ONLY_MODULES.has(source) || source.startsWith('node:')) {
            throw new Error(
              `[PainelFix] Módulo exclusivo de servidor ("${source}") não pode ser importado no front-end (${importer}).`
            );
          }
          return null;
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." still resolve in production builds.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(ROOT_DIR, 'dist');
          const srcAssets = path.resolve(ROOT_DIR, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': ROOT_DIR,
      },
    },
    optimizeDeps: {
      exclude: ['pg', 'pg-native', 'express', 'dotenv', 'fs', 'net', 'tls', 'dns', 'stripe'],
    },
    build: {
      outDir: 'dist',
      assetsDir: 'assets',
      emptyOutDir: true,
      rollupOptions: {
        external: [
          'pg',
          'pg-native',
          'express',
          'dotenv',
          'dotenv/config',
          'fs',
          'fs/promises',
          'net',
          'tls',
          'dns',
          'child_process',
          'stripe',
          /^node:/,
        ],
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
