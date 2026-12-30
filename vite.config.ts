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
  { prefix: '/wf-gh', target: 'https://cdn.jsdelivr.net' },
  // Images du marché servies same-origin en mode navigateur (le CDN direct est bloqué par certains navigateurs/proxys).
  { prefix: '/wf-assets', target: 'https://warframe.market/static/assets' },
];

const MAX_BODY_BYTES = 64 * 1024;
const MAX_RESPONSE_BYTES = 32 * 1024 * 1024;
const PROXY_TIMEOUT_MS = 20_000;
const ALLOWED_ORIGINS = new Set(UPSTREAMS.map((entry) => new URL(entry.target).origin));
const ALLOWED_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']);

/** Construit l'URL amont en refusant toute traversée de chemin (brute ou encodée). */
function buildUpstreamUrl(target: string, rawPath: string): URL | null {
  if (!rawPath.startsWith('/')) return null;
  if (rawPath.includes('\0') || rawPath.includes('\\')) return null;
  if (/%2e/i.test(rawPath) || /%2f/i.test(rawPath) || /%5c/i.test(rawPath)) return null;
  if (/(^|\/)\.\.?(\/|\?|$)/.test(rawPath)) return null;
  let base: URL;
  let url: URL;
  try {
    base = new URL(target);
    url = new URL(target + rawPath);
  } catch {
    return null;
  }
  if (url.origin !== base.origin) return null;
  const basePath = base.pathname.endsWith('/') ? base.pathname : `${base.pathname}/`;
  if (!url.pathname.startsWith(basePath)) return null;
  return url;
}

/**
 * Suit au plus 3 redirections, uniquement vers la même origine HTTPS.
 * Le jeton Authorization et le corps ne sont jamais envoyés à un autre hôte ;
 * un 301/302/303 sur une écriture repasse en GET sans corps.
 */
async function fetchWithSafeRedirects(start: URL, init: RequestInit): Promise<Response> {
  let current = start;
  let currentInit: RequestInit = { ...init };
  for (let hop = 0; hop <= 3; hop += 1) {
    const response = await fetch(current, { ...currentInit, redirect: 'manual' });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      await response.body?.cancel().catch(() => undefined);
      if (!location || hop === 3) throw new Error('redirection_refusee');
      const next = new URL(location, current);
      if (next.protocol !== 'https:' || next.origin !== start.origin || !ALLOWED_ORIGINS.has(next.origin)) {
        throw new Error('redirection_refusee');
      }
      const method = String(currentInit.method ?? 'GET').toUpperCase();
      if ((response.status === 301 || response.status === 302 || response.status === 303) && method !== 'GET') {
        const headers = { ...(currentInit.headers as Record<string, string> | undefined) };
        delete headers['content-type'];
        delete headers['Content-Type'];
        currentInit = { ...currentInit, method: 'GET', headers };
        delete currentInit.body;
      }
      current = next;
      continue;
    }
    return response;
  }
  throw new Error('redirection_refusee');
}

/** Lit le corps de la réponse avec une borne de 32 Mo. */
async function readLimitedBody(response: Response): Promise<Buffer> {
  const declared = Number(response.headers.get('content-length') ?? '');
  if (Number.isFinite(declared) && declared > MAX_RESPONSE_BYTES) throw new Error('response_too_large');
  if (!response.body) return Buffer.alloc(0);
  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > MAX_RESPONSE_BYTES) {
      await reader.cancel().catch(() => undefined);
      throw new Error('response_too_large');
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}
// Seules ces réponses sont recopiées vers l'interface (jamais de cookie ni d'en-tête de proxy).
const FORWARDED_RESPONSE_HEADERS = ['authorization', 'retry-after', 'x-ratelimit-remaining'];

function readBody(req: any): Promise<Buffer | null> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let tooLarge = false;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        tooLarge = true;
        return;
      }
      chunks.push(Buffer.from(chunk));
    });
    req.on('end', () => {
      if (tooLarge) reject(new Error('body_too_large'));
      else resolve(chunks.length > 0 ? Buffer.concat(chunks) : null);
    });
    req.on('error', reject);
  });
}

function apiProxy(): Plugin {
  const middleware = async (req: any, res: any, next: () => void) => {
    const url: string = req.url ?? '';
    const upstream = UPSTREAMS.find(
      (entry) =>
        url === entry.prefix ||
        url.startsWith(`${entry.prefix}/`) ||
        url.startsWith(`${entry.prefix}?`),
    );
    if (!upstream) return next();

    const method = String(req.method ?? 'GET').toUpperCase();
    if (!ALLOWED_METHODS.has(method)) {
      res.statusCode = 405;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'method_not_allowed' }));
      return;
    }
    if (method === 'OPTIONS') {
      res.statusCode = 204;
      res.setHeader('Allow', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.end();
      return;
    }
    // Même politique que le backend Rust (src-tauri/src/api.rs) : les écritures
    // sont réservées à Warframe Market.
    if (method !== 'GET' && upstream.prefix !== '/wf-market') {
      res.statusCode = 405;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'method_not_allowed' }));
      return;
    }

    const rawPath = url.slice(upstream.prefix.length) || '/';
    const target = buildUpstreamUrl(upstream.target, rawPath);
    if (!target) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.end(JSON.stringify({ error: 'invalid_path' }));
      return;
    }
    // Jamais d'interprétation HTML/SVG sur l'origine de l'application.
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // Liste blanche d'en-têtes : ne jamais relayer les en-têtes du tunnel ou du proxy entrant
    // (cf-ray, cdn-loop, x-forwarded-*, cookie…), sinon les API amont refusent la requête.
    // Même politique que le backend Rust (src-tauri/src/api.rs).
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': 'TennoAtlas/0.0.2 (compagnon communautaire Warframe)',
    };
    for (const key of ['accept', 'accept-language', 'language', 'platform', 'crossplay']) {
      const value = req.headers?.[key];
      if (typeof value === 'string' && value.trim()) headers[key] = value.trim().slice(0, 256);
    }
    if (req.headers?.accept) headers.Accept = String(req.headers.accept).slice(0, 128);

    // Le jeton Warframe Market n’est envoyé qu’à api.warframe.market.
    const authorization = upstream.prefix === '/wf-market' ? req.headers?.authorization : undefined;
    if (typeof authorization === 'string' && authorization.trim()) {
      const clean = authorization.replace(/[\r\n\0]/g, '').trim();
      if (clean && clean.length <= 4096) headers.authorization = clean;
    }

    let body: Buffer | null = null;
    if (method !== 'GET') {
      const contentType = req.headers?.['content-type'];
      const cleanType = typeof contentType === 'string' ? contentType.trim() : '';
      if (cleanType && /^application\/json\b/i.test(cleanType) && cleanType.length <= 256) {
        headers['content-type'] = 'application/json';
      }
      try {
        body = await readBody(req);
      } catch (error) {
        const tooLarge = error instanceof Error && error.message === 'body_too_large';
        res.statusCode = tooLarge ? 413 : 400;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: tooLarge ? 'body_too_large' : 'body_unreadable' }));
        return;
      }
    }

    try {
      const response = await fetchWithSafeRedirects(target, {
        method,
        headers,
        ...(body && body.length > 0 ? { body: body.toString('utf8') } : {}),
        signal: AbortSignal.timeout(PROXY_TIMEOUT_MS),
      });
      const contentType = response.headers.get('content-type') ?? 'application/octet-stream';
      // Les images du marché ne peuvent servir que des images (pas de HTML/SVG sur cette origine).
      if (upstream.prefix === '/wf-assets' && !/^image\/(png|jpe?g|webp|gif|avif|ico)\b/i.test(contentType)) {
        res.statusCode = 502;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: 'invalid_asset_type' }));
        return;
      }
      const responseBody = await readLimitedBody(response);
      res.statusCode = response.status;
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', upstream.prefix === '/wf-assets' ? 'public, max-age=86400' : 'no-store');
      res.setHeader('X-TennoAtlas-Proxy', '1');
      for (const name of FORWARDED_RESPONSE_HEADERS) {
        const value = response.headers.get(name);
        if (value) res.setHeader(name, value.slice(0, 4096));
      }
      res.end(responseBody);
    } catch (error) {
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          error: 'proxy_unreachable',
          message: error instanceof Error ? error.message : String(error),
        }),
      );
    }
  };

  return {
    name: 'tennoatlas-api-proxy',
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
    // Tauri charge toujours http://localhost:3002 : pas de bascule silencieuse vers un autre port.
    strictPort: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 3002,
    strictPort: true,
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
