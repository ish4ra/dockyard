import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function copyBrandIconsPlugin(): Plugin {
  const srcIconsDir = path.resolve(repoRoot, 'src/public/icon');
  return {
    name: 'dockyard-copy-brand-icons',
    configureServer(server) {
      server.middlewares.use('/icon', (req, res, next) => {
        const cleanName = path.basename((req.url || '').split('?')[0]);
        const target = path.join(srcIconsDir, cleanName);
        if (cleanName && fs.existsSync(target) && fs.statSync(target).isFile()) {
          res.setHeader('Content-Type', 'image/png');
          fs.createReadStream(target).pipe(res);
          return;
        }
        next();
      });
    },
    closeBundle() {
      const destIconsDir = path.resolve(repoRoot, '.output/companion/icon');
      fs.mkdirSync(destIconsDir, { recursive: true });
      for (const file of fs.readdirSync(srcIconsDir)) {
        if (file.endsWith('.png')) {
          fs.copyFileSync(path.join(srcIconsDir, file), path.join(destIconsDir, file));
        }
      }
    },
  };
}

export default defineConfig({
  root: __dirname,
  base: './',
  publicDir: path.resolve(__dirname, 'public'),
  plugins: [react(), tailwindcss(), copyBrandIconsPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(repoRoot, 'src'),
    },
  },
  build: {
    outDir: path.resolve(repoRoot, '.output/companion'),
    emptyOutDir: true,
    sourcemap: false,
  },
});
