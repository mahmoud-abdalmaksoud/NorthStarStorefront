import { AngularNodeAppEngine, createNodeRequestHandler, isMainModule, writeResponseToNodeResponse } from '@angular/ssr/node';
import express from 'express';
import { randomBytes } from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import { resolve } from 'node:path';

const browserDist = resolve(import.meta.dirname, '../browser');
const app = express();
const angular = new AngularNodeAppEngine();

app.disable('x-powered-by');
app.use((_req, res, next) => {
  const nonce = randomBytes(16).toString('base64');
  res.locals['cspNonce'] = nonce;
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader(
    'Content-Security-Policy-Report-Only',
    [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      `script-src 'self' 'nonce-${nonce}'`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https://raw.githubusercontent.com https://cdn.dummyjson.com",
      "font-src 'self'",
      "connect-src 'self'",
      "form-action 'self'",
    ].join('; '),
  );
  next();
});
const apiOrigin = process.env['NORTHSTAR_API_ORIGIN']?.trim();
app.use('/api', (req, res) => {
  if (!apiOrigin) {
    res.sendStatus(404);
    return;
  }
  const target = new URL(req.originalUrl, apiOrigin);
  const client = target.protocol === 'https:' ? https : http;
  const upstream = client.request(
    target,
    {
      method: req.method,
      headers: { ...req.headers, host: target.host },
    },
    upstreamRes => {
      res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.headers);
      upstreamRes.pipe(res);
    },
  );
  upstream.on('error', () => {
    if (!res.headersSent) {
      res.status(502).type('application/problem+json').json({ title: 'API unavailable', status: 502 });
    }
  });
  req.pipe(upstream);
});
app.use(express.static(browserDist, {
  index: false,
  redirect: false,
  maxAge: '1h',
  setHeaders: (res, filePath) => {
    if (/-[A-Za-z0-9_-]{8}\.(?:js|css|woff2?)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    }
  },
}));
app.use((req, res, next) => {
  const nonce = res.locals['cspNonce'] as string;
  angular.handle(req, { nonce })
    .then(async response => {
      if (!response) return next();
      const contentType = response.headers.get('content-type') ?? '';
      if (!contentType.includes('text/html')) {
        return writeResponseToNodeResponse(response, res);
      }
      response.headers.forEach((value, key) => {
        if (key.toLowerCase() !== 'content-length') res.setHeader(key, value);
      });
      const rawHtml = await response.text();
      const html = rawHtml.replace(
        /<script(?![^>]*\bnonce=)(?![^>]*\btype=["']application\/(?:json|ld\+json)["'])([^>]*)>/gi,
        `<script nonce="${nonce}"$1>`,
      );
      res.status(response.status).send(html);
    })
    .catch(next);
});

if (isMainModule(import.meta.url)) {
  const port = Number(process.env['PORT'] || 4000);
  const host = process.env['HOST'] || '0.0.0.0';
  app.listen(port, host, () => console.info(`NorthStar SSR listening on http://${host}:${port}`));
}

export const reqHandler = createNodeRequestHandler(app);
