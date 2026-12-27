import { fileURLToPath, URL } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Proxy same-origin pour le mode navigateur / aperçu.
 * En desktop (Tauri), le client HTTP passe par la commande Rust `api_fetch`.
 * Les chemins doivent rester alignés avec src/lib/http.ts.
 */
const UPSTREAMS = [
  { prefix: '/wf-api', target: 'https://api.warframestat.us' },
  { prefix: '/wf-market', target: 'https://api.warframe.market' },
  { prefix: '/wf-aleca', target: 'https://stats.alecaframe.com' },
  { prefix: '/wf-gh', target: 'https://cdn.jsdelivr.net' },
  // Images du marché servies same-origin en mode navigateur (le CDN direct est bloqué par certains navigateurs/proxys).
  { prefix: '/wf-assets', target: 'https://warframe.market/static/assets' },
];

function apiProxy(): Plugin {
  const middleware = async (req: any, res: any, next: () => void) => {
    const url: string = req.url ?? '';
    const upstream = UPSTREAMS.find((entry) => url === entry.prefix || url.startsWith(`${entry.prefix}/`) || url.startsWith(`${entry.prefix}?`));
    if (!upstream) return next();

    const target = upstream.target + url.slice(upstream.prefix.length);
    // Liste blanche d'en-têtes : ne jamais relayer les en-têtes du tunnel ou du proxy entrant
    // (cf-ray, cdn-loop, x-forwarded-*, cookie…), sinon les API amont refusent la requête.
    // Même politique que le backend Rust (src-tauri/src/api.rs).
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': 'TennoScope/0.1 (compagnon communautaire Warframe)',
    };
    for (const key of ['accept', 'accept-language', 'language', 'platform', 'crossplay']) {
      const value = req.headers?.[key];
      if (typeof value === 'string' && value.trim()) headers[key] = value.trim().slice(0, 256);
    }
    if (req.headers?.accept) headers.Accept = String(req.headers.accept).slice(0, 128);

    try {
      const response = await fetch(target, { method: 'GET', headers, redirect: 'follow' });
      const body = Buffer.from(await response.arrayBuffer());
      res.statusCode = response.status;
      res.setHeader('Content-Type', response.headers.get('content-type') ?? 'application/octet-stream');
      res.setHeader('Cache-Control', upstream.prefix === '/wf-assets' ? 'public, max-age=86400' : 'no-store');
      res.setHeader('X-TennoScope-Proxy', '1');
      res.end(body);
    } catch (error) {
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'proxy_unreachable', message: error instanceof Error ? error.message : String(error) }));
    }
  };

  return {
    name: 'tennoscope-api-proxy',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), apiProxy()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 3002,
    strictPort: false,
  },
  preview: {
    host: '0.0.0.0',
    port: 3001,
  },
  clearScreen: false,
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1800,
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        overlay: fileURLToPath(new URL('./overlay.html', import.meta.url)),
      },
    },
  },
});
