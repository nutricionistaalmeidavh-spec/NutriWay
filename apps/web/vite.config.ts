import path from 'node:path';
import { createHash } from 'node:crypto';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'patient-static-offline',
      apply: 'build',
      enforce: 'post',
      generateBundle(_options, bundle) {
        const assets = [
          '/',
          '/patient-manifest.webmanifest',
          '/patient-icon.svg',
          ...Object.keys(bundle)
            .filter((k) => k.startsWith('assets/'))
            .map((k) => '/' + k),
        ];
        const version = createHash('sha256').update(assets.join('|')).digest('hex').slice(0, 16);
        this.emitFile({
          type: 'asset',
          fileName: 'patient-sw.js',
          source: `const CACHE='nutriway-static-${version}',ASSETS=${JSON.stringify(assets)};self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS))));self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('nutriway-static-')&&k!==CACHE).map(k=>caches.delete(k))))));self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin||u.pathname.startsWith('/api/')||u.pathname==='/health')return;if(e.request.mode==='navigate'){e.respondWith(fetch(e.request).catch(()=>caches.match('/')));return;}if(ASSETS.includes(u.pathname))e.respondWith(caches.match(u.pathname).then(r=>r||fetch(e.request)));});`,
        });
      },
    },
  ],
  build: {
    // A CSP (desktop e self-host) só permite fontes de 'self'; fontes nunca viram data: URI.
    assetsInlineLimit: (file) => (/\.(woff2?|ttf|otf)$/.test(file) ? false : undefined),
  },
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
});
