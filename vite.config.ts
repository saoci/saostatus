import { defineConfig, loadEnv, type ViteDevServer, type PreviewServer } from 'vite';
import { readFileSync } from 'node:fs';
import type { Country } from 'world-countries';

const countries: Country[] = JSON.parse(readFileSync('node_modules/world-countries/countries.json', 'utf8'));
const coordinates = Object.fromEntries(countries.map((c) => [c.cca2, c.latlng]));
const publicMethods = new Set([
  'common:getNodes',
  'common:getNodesLatestStatus',
  'public:getPublicPingTasks',
  'public:queryMetrics',
  'public:getPingMetricStats'
]);

export default defineConfig(({ mode, command }) => {
  const origin = loadEnv(mode, process.cwd(), 'KOMARI_').KOMARI_ORIGIN;
  const demo = command === 'serve' && (mode === 'demo' || !origin);
  // Preview requests are constructed from scratch, without browser cookies or headers.
  function configurePublicAPI(server: ViteDevServer | PreviewServer) {
    if (demo) return;
    const upstream = new URL(origin);
    if (!['http:', 'https:'].includes(upstream.protocol) || upstream.username || upstream.password) {
      throw new Error('KOMARI_ORIGIN must be a public http(s) origin without credentials');
    }
    server.middlewares.use(async (req, res, next) => {
      const path = req.url;
      if (path !== '/api/public' && path !== '/api/rpc2') return next();
      try {
        const rpc = path === '/api/rpc2';
        if (req.method !== (rpc ? 'POST' : 'GET')) {
          res.writeHead(405).end();
          return;
        }
        let body = '';
        if (rpc) {
          for await (const chunk of req) {
            body += chunk;
            if (body.length > 65536) {
              res.writeHead(413).end();
              return;
            }
          }
          const request = JSON.parse(body);
          if (!publicMethods.has(request.method)) {
            res.writeHead(403).end();
            return;
          }
          body = JSON.stringify({
            jsonrpc: '2.0',
            method: request.method,
            params: request.params,
            id: request.id
          });
        }
        const response = await fetch(upstream.origin + path, {
          method: req.method,
          body: body || undefined,
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(14000),
          redirect: 'error'
        });
        res.writeHead(response.status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(await response.text());
      } catch {
        res.writeHead(502).end();
      }
    });
  }
  return {
    define: { __COORDINATES__: JSON.stringify(coordinates), __DEMO__: JSON.stringify(demo) },
    server: { host: '127.0.0.1' },
    preview: { host: '127.0.0.1' },
    build: {
      rolldownOptions: {
        output: { codeSplitting: { groups: [{ name: 'drawing', test: /node_modules\/zrender\// }] } }
      }
    },
    plugins: [
      {
        name: 'saostatus-public-preview',
        configureServer: configurePublicAPI,
        configurePreviewServer: configurePublicAPI
      }
    ]
  };
});
