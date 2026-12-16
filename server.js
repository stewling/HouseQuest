'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { handleApi } = require('./src/routes');
const { buildSecurityHeaders } = require('./src/auth');
const { db, DB_PATH, listHouseholds, runWithHousehold } = require('./src/db');
const { checkDueSoonAlerts } = require('./src/webhooks');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

function serveStatic(req, res, pathname) {
  const secHeaders = buildSecurityHeaders(req);
  if (pathname.includes('\0')) {
    res.writeHead(400, secHeaders);
    return res.end('Bad Request');
  }
  let relPath = pathname === '/' ? '/index.html' : pathname;
  relPath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.resolve(PUBLIC_DIR, `.${relPath.startsWith('/') ? '' : '/'}${relPath}`);

  if (fullPath !== PUBLIC_DIR && !fullPath.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403, secHeaders);
    return res.end('Forbidden');
  }

  fs.readFile(fullPath, (err, content) => {
    if (err) {
      // SPA fallback to index.html
      if (err.code === 'ENOENT' && !pathname.startsWith('/api/')) {
        fs.readFile(path.join(PUBLIC_DIR, 'index.html'), (err2, html) => {
          if (err2) {
            res.writeHead(500, secHeaders);
            return res.end('index.html missing');
          }
          res.writeHead(200, { ...secHeaders, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
          res.end(html);
        });
        return;
      }
      res.writeHead(404, secHeaders);
      return res.end('Not found');
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      ...secHeaders,
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300',
    });
    res.end(content);
  });
}

const server = http.createServer((req, res) => {
  let urlObj;
  try {
    urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  } catch {
    res.writeHead(400, buildSecurityHeaders(req));
    return res.end('Bad Request');
  }

  if (urlObj.pathname.startsWith('/api/')) {
    return handleApi(req, res, urlObj);
  }
  return serveStatic(req, res, urlObj.pathname);
});

function getLanAddresses() {
  const nets = os.networkInterfaces();
  const addrs = [];
  for (const list of Object.values(nets)) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) addrs.push(net.address);
    }
  }
  return addrs;
}

server.listen(PORT, HOST, () => {
  console.log(`\n⚡ HouseQuest is running!`);
  console.log(`   Local:    http://localhost:${PORT}`);
  for (const ip of getLanAddresses()) {
    console.log(`   Network:  http://${ip}:${PORT}`);
  }
  console.log(`   Database: ${DB_PATH}\n`);

  // Background checker for Due Soon chore & quest webhook alerts across ALL households (every 10 minutes)
  const runDueCheck = async () => {
    for (const h of listHouseholds()) {
      try {
        await runWithHousehold(h.slug, () => checkDueSoonAlerts(db));
      } catch {}
    }
  };
  setTimeout(runDueCheck, 60 * 1000).unref();
  setInterval(runDueCheck, 10 * 60 * 1000).unref();
});

process.on('SIGINT', () => {
  server.close(() => process.exit(0));
});
process.on('SIGTERM', () => {
  server.close(() => process.exit(0));
});
