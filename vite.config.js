import { readFileSync, existsSync } from 'node:fs';
import { defineConfig } from 'vite';

// read as text, so that an older version of src/ put back from 04_備用回溯 (without this setting) still runs
const settings = new URL('./src/settings.js', import.meta.url);
// GitHub (.github/workflows/deploy.yml) passes its own address in; otherwise the one filled in there counts
const SITE_URL = process.env.SITE_URL || (existsSync(settings) && /SITE_URL = ['"]([^'"]+)['"]/.exec(readFileSync(settings, 'utf8'))?.[1]) || '';

export default defineConfig({
  // every address in the built page is relative, so that the site works wherever it is put: at the top of an address or
  // in a folder of one, as on GitHub Pages (https://name.github.io/park/)
  base: './',
  build: {
    outDir: '../05_上線版本/網站檔案', // `npm run build` renews it, then pack.mjs makes the .zip
    emptyOutDir: true,
    chunkSizeWarningLimit: 1200, // three.js alone is about this big
  },
  server: { host: '127.0.0.1', port: 5173 },
  preview: { host: '127.0.0.1', port: 4173 },
  plugins: [
    {
      // LINE, Facebook… want the full address of the picture they show with a link
      name: 'share-picture',
      transformIndexHtml: (html) => (SITE_URL ? html.replace('content="share.jpg"', `content="${new URL('share.jpg', SITE_URL.replace(/\/?$/, '/'))}"`) : html),
    },
  ],
});
