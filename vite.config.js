import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'fs'
import fsPromises from 'fs/promises'
import path from 'path'
import process from 'process'
import { Buffer } from 'node:buffer'
import { clientBundleSafety, isServerOnlyModule } from './scripts/client-bundle-safety.mjs'
import { LONG_VAN_MEDIA_ORIGIN } from './src/utils/longVanMedia.js'

const cloudflareApiPlugin = () => ({
  name: 'cloudflare-api',
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      if (req.url.startsWith('/api/')) {
        const bodyChunks = [];
        if (req.method === 'POST' || req.method === 'PUT' || req.method === 'DELETE') {
           for await (const chunk of req) {
              bodyChunks.push(Buffer.from(chunk));
           }
        }
        
        const basePath = req.url.split('?')[0]; 
        if (['/api/community-registrations', '/api/admin/community-registrations', '/api/admin/referral-leads'].includes(basePath)) {
          try {
            const bodyBuffer = Buffer.concat(bodyChunks);
            if (bodyBuffer.length > 32768) {
              res.writeHead(413, { 'content-type': 'application/json', 'cache-control': 'no-store' });
              res.end(JSON.stringify({ error: 'Dữ liệu gửi quá lớn.' }));
              return;
            }
            const request = new Request('http://localhost' + req.url, {
              method: req.method, headers: new Headers(req.headers),
              body: bodyBuffer.length ? bodyBuffer : undefined,
            });
            let response;
            if (basePath === '/api/admin/referral-leads') {
              // Read-only proxy to the existing durable intake. Production checks
              // the forwarded Firebase token; no Worker write binding is created.
              if (req.method !== 'GET') response = Response.json({ error: 'Method not allowed' }, { status: 405 });
              else response = await fetch('https://luathapdan.vn' + req.url, {
                headers: { authorization: request.headers.get('authorization') || '' },
                redirect: 'error', signal: AbortSignal.timeout(20000),
              });
            } else {
              const { communityDevApi } = await import('./scripts/community-dev-api.mjs');
              response = await communityDevApi({ request, clientIp: req.socket.remoteAddress });
            }
            res.writeHead(response.status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
            res.end(await response.text());
          } catch {
            res.writeHead(503, { 'content-type': 'application/json', 'cache-control': 'no-store' });
            res.end(JSON.stringify({ error: 'Chưa kết nối được nguồn dữ liệu website. Vui lòng làm mới để thử lại.' }));
          }
          return;
        }
        const functionPath = path.join(process.cwd(), 'functions', basePath + '.js');
        
        if (fs.existsSync(functionPath)) {
          console.log(`[cloudflare-api] Routing request to ${functionPath}`);
          try {
            // Skip OPTIONS so Vite can handle CORS preflight
            if (req.method === 'OPTIONS') {
               return next();
            }

            const mod = await import(`file://${functionPath}?t=${Date.now()}`);
            
            let handler = null;
            if (req.method === 'POST' && mod.onRequestPost) handler = mod.onRequestPost;
            else if (req.method === 'GET' && mod.onRequestGet) handler = mod.onRequestGet;
            else if (req.method === 'PUT' && mod.onRequestPut) handler = mod.onRequestPut;
            else if (req.method === 'DELETE' && mod.onRequestDelete) handler = mod.onRequestDelete;
            else if (mod.onRequest) handler = mod.onRequest;

            if (handler) {
               // Server-side API handlers may use secrets without the VITE_ prefix.
               // They are passed only to the local function context and are never
               // exposed through import.meta.env in the browser bundle.
               const env = loadEnv(server.config.mode, process.cwd(), '');
               const bodyBuffer = Buffer.concat(bodyChunks);
               const request = new Request('http://localhost' + req.url, {
                  method: req.method,
                  headers: new Headers(req.headers),
                  body: bodyBuffer.length > 0 ? bodyBuffer : undefined,
               });
               const context = { request, env };
               const response = await handler(context);
               
               const responseBodyStr = await response.text();
               
               const responseHeaders = {};
               for (const [key, val] of response.headers.entries()) {
                  responseHeaders[key] = val;
               }
               
               res.writeHead(response.status, responseHeaders);
               res.end(responseBodyStr);
               return;
            }
          } catch (err) {
             console.error(`[cloudflare-api] Error executing ${basePath}:`, err);
             res.statusCode = 500;
             res.end(JSON.stringify({error: err.message}));
             return;
          }
        } else {
             console.log(`[cloudflare-api] Function file not found: ${functionPath}`);
        }
      }
      next();
    });
  }
});

/**
 * Entry CSS do Vite chèn: rel=stylesheet chặn first paint → preload as=style + onload.
 */
const nonBlockingEntryCssPlugin = () => {
  let distDir;
  return ({
  name: 'non-blocking-entry-css',
  apply: 'build',
  configResolved(config) {
    distDir = path.resolve(config.root, config.build.outDir)
  },
  async closeBundle() {
    const indexPath = path.join(distDir, 'index.html')
    if (!fs.existsSync(indexPath)) return
    let html = await fsPromises.readFile(indexPath, 'utf-8')
    html = html.replace(
      /<link rel="stylesheet"([^>]*href="\/assets\/[^"]+\.css"[^>]*)>/g,
      (full, inner) => {
        const hrefMatch = inner.match(/href="(\/assets\/[^"]+\.css)"/)
        if (!hrefMatch) return full
        const href = hrefMatch[1]
        const attrs = inner.replace(/\s*href="[^"]+"/, '').replace(/\s*onload="[^"]*"/gi, '').trim()
        return `<link rel="preload" as="style" ${attrs} href="${href}" onload="this.onload=null;this.rel='stylesheet'">\n    <noscript><link rel="stylesheet" ${attrs} href="${href}"></noscript>`
      }
    )
    await fsPromises.writeFile(indexPath, html, 'utf-8')
  },
  })
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), cloudflareApiPlugin(), nonBlockingEntryCssPlugin(), clientBundleSafety()],
  server: {
    proxy: {
      '/s3-proxy': {
        target: LONG_VAN_MEDIA_ORIGIN,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/s3-proxy/, '')
      }
    }
  },
  define: {
    global: 'window',
  },
  build: {
    manifest: true,
    // Exclude functions folder from client bundle (Cloudflare Workers code)
    rollupOptions: {
      external: isServerOnlyModule
    }
  },
  optimizeDeps: {
    exclude: ['functions']
  }
});
// Trigger Vite restart
