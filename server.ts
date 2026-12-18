import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ApiValidationError,
  buildAiToolsSchema,
  buildLlmsTxt,
  buildOpenApiSpec,
  handleMcpRpc,
  parseRenderQueryParams,
  renderAudioApiRequest,
  renderBatchApiRequest,
} from './src/engine/apiService.ts';
import type { BatchApiItem, RenderApiInput } from './src/engine/apiService.ts';
import { ENGINE_PRESETS } from './src/engine/presets.ts';
import { EN_PRESET_COPY } from './src/i18n/presetTranslations.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getBaseUrl(req: express.Request): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim() || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim() || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

export function createApiRouter(): express.Router {
  const router = express.Router();

  router.use(express.json({ limit: '256kb' }));

  // Public synthesis API with permissive CORS for game pipelines and local scripts
  router.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
    next();
  });

  router.options(/.*/, (_req, res) => {
    res.status(204).end();
  });

  router.get('/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'MotorSynth API',
      version: '1.0.0',
      presetsCount: ENGINE_PRESETS.length,
    });
  });

  router.get('/llms.txt', (req, res) => {
    res.type('text/plain; charset=utf-8').send(buildLlmsTxt(getBaseUrl(req)));
  });

  router.get('/openapi.json', (req, res) => {
    res.json(buildOpenApiSpec(getBaseUrl(req)));
  });

  router.get('/tools.json', (req, res) => {
    res.json(buildAiToolsSchema(getBaseUrl(req)));
  });

  router.get('/presets', (req, res) => {
    const base = getBaseUrl(req);
    const category = typeof req.query.category === 'string' ? req.query.category.trim().toLowerCase() : 'all';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    const items = ENGINE_PRESETS.filter((p) => {
      const en = EN_PRESET_COPY[p.id];
      const name = en?.name ?? p.name;
      const desc = en?.description ?? p.description;
      const catOk = category === 'all' || (p.presetGroup ?? 'auto') === category;
      const qOk =
        !search ||
        p.id.toLowerCase().includes(search) ||
        name.toLowerCase().includes(search) ||
        desc.toLowerCase().includes(search);
      return catOk && qOk;
    }).map((p) => {
      const en = EN_PRESET_COPY[p.id];
      return {
      id: p.id,
      name: en?.name ?? p.name,
      shortName: en?.shortName ?? p.shortName,
      category: p.presetGroup ?? 'auto',
      categoryLabel: en?.category ?? p.category,
      description: en?.description ?? p.description,
      cylinders: p.cylinders,
      layout: p.layout,
      displacementL: p.displacementL,
      isDiesel: p.isDiesel,
      idleRpm: p.idleRpm,
      redlineRpm: p.redlineRpm,
      exhaustType: p.exhaustType,
      inductionType: p.inductionType,
      peakPowerHp: p.peakPowerHp,
      peakTorqueNm: p.peakTorqueNm,
      links: {
        config: `${base}/api/presets/${encodeURIComponent(p.id)}`,
        wavLoop: `${base}/api/render?preset=${encodeURIComponent(p.id)}&mode=single_loop&format=wav`,
        gameZipPack: `${base}/api/render?preset=${encodeURIComponent(p.id)}&mode=rpm_loop_pack&format=zip`,
        limiterWav: `${base}/api/render?preset=${encodeURIComponent(p.id)}&mode=limiter_clip&format=wav`,
        jsonBase64: `${base}/api/render?preset=${encodeURIComponent(p.id)}&mode=single_loop&format=json`,
      },
      };
    });

    res.json({
      ok: true,
      count: items.length,
      presets: items,
    });
  });

  router.get('/presets/:id', (req, res) => {
    const id = String(req.params.id || '').trim().toLowerCase();
    const found = ENGINE_PRESETS.find((p) => p.id.toLowerCase() === id);
    if (!found) {
      res.status(404).json({ ok: false, error: `Preset "${req.params.id}" not found.` });
      return;
    }
    const en = EN_PRESET_COPY[found.id];
    res.json({
      ok: true,
      preset: en
        ? { ...found, name: en.name, shortName: en.shortName, category: en.category, description: en.description }
        : found,
    });
  });

  const handleRender = (input: RenderApiInput, res: express.Response) => {
    try {
      const started = performance.now();
      const result = renderAudioApiRequest(input);
      const elapsedMs = Math.round(performance.now() - started);

      res.setHeader('X-Render-Time-Ms', String(elapsedMs));
      res.setHeader('X-Engine-Preset', result.meta.presetId);
      res.setHeader('X-Clip-Count', String(result.meta.clipCount));

      if (result.body instanceof Uint8Array) {
        res.setHeader('Content-Type', result.contentType);
        res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
        res.setHeader('Content-Length', String(result.body.byteLength));
        res.status(200).send(Buffer.from(result.body.buffer, result.body.byteOffset, result.body.byteLength));
      } else {
        res.status(200).json(result.body);
      }
    } catch (err) {
      if (err instanceof ApiValidationError) {
        res.status(err.status).json({ ok: false, error: err.message });
        return;
      }
      res.status(500).json({ ok: false, error: 'Server audio synthesis failed.' });
    }
  };

  router.get('/render', (req, res) => {
    const input = parseRenderQueryParams(req.query as Record<string, unknown>);
    handleRender(input, res);
  });

  router.post('/render', (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as RenderApiInput;
    handleRender(body, res);
  });

  router.post('/batch', (req, res) => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
        items?: BatchApiItem[];
        format?: 'zip' | 'json';
      };
      const format: 'zip' | 'json' = body.format === 'json' ? 'json' : 'zip';
      const result = renderBatchApiRequest(body.items ?? [], format);

      if (result.body instanceof Uint8Array) {
        res.setHeader('Content-Type', result.contentType);
        res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
        res.setHeader('Content-Length', String(result.body.byteLength));
        res.status(200).send(Buffer.from(result.body.buffer, result.body.byteOffset, result.body.byteLength));
      } else {
        res.status(200).json(result.body);
      }
    } catch (err) {
      if (err instanceof ApiValidationError) {
        res.status(err.status).json({ ok: false, error: err.message });
        return;
      }
      res.status(500).json({ ok: false, error: 'Batch render failed.' });
    }
  });

  router.post('/mcp', (req, res) => {
    const rpcResponse = handleMcpRpc(req.body, getBaseUrl(req));
    res.status(200).json(rpcResponse);
  });

  return router;
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.use('/api', createApiRouter());

  // Root-level llms.txt plain-text API reference
  app.get('/llms.txt', (req, res) => {
    res.type('text/plain; charset=utf-8').send(buildLlmsTxt(getBaseUrl(req)));
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Vite 8 injects /@vite/client and still attempts a WebSocket connection to port 24678
    // even when hmr/ws are false in middlewareMode. Keep all client exports intact (styles,
    // overlays, hot context) while skipping the unconditional WS connect.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const patched = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR WebSocket disabled */'
        );
        res.setHeader('Cache-Control', 'no-cache');
        res.type('application/javascript; charset=utf-8').send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/.*/, (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MotorSynth server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MotorSynth server:', err);
  process.exit(1);
});
