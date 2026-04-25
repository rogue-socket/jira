const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3002;
const HOST = '127.0.0.1';
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const APP_VERSION = JSON.parse(fs.readFileSync(path.join(__dirname, 'version.json'), 'utf8')).version;
const DATA_FILE = path.join(ROOT, 'data.json');
const ALLOWED_ORIGIN = process.env.CORS_ORIGIN || '*';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg'
};

function buildCorsHeaders() {
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
    'Access-Control-Allow-Methods': 'GET,PUT,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  };
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    ...buildCorsHeaders(),
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function readData() {
  if (!fs.existsSync(DATA_FILE)) {
    return { projects: [], tasks: [] };
  }
  const raw = fs.readFileSync(DATA_FILE, 'utf-8');
  return JSON.parse(raw);
}

function writeData(data) {
  const tempFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tempFile, DATA_FILE);
}

function collectBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 5 * 1024 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

function serveStatic(req, res) {
  const parsedPath = new URL(req.url, `http://${req.headers.host}`).pathname;
  const safePath = path.normalize(parsedPath).replace(/^\.+/, '');
  let filePath = path.join(PUBLIC_DIR, safePath === '/' ? 'index.html' : safePath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(PUBLIC_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(500);
      res.end('Internal server error');
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/api/health') {
    return sendJson(res, 200, { service: 'jira', status: 'ok', version: APP_VERSION, port: PORT });
  }

  if (req.method === 'GET' && req.url === '/api/data') {
    try {
      const data = readData();
      return sendJson(res, 200, data);
    } catch (error) {
      return sendJson(res, 500, { error: 'Failed to read data.json', details: error.message });
    }
  }

  if (req.method === 'PUT' && req.url === '/api/data') {
    try {
      const body = await collectBody(req);
      const parsed = JSON.parse(body || '{}');

      if (!parsed || !Array.isArray(parsed.projects) || !Array.isArray(parsed.tasks)) {
        return sendJson(res, 400, { error: 'Invalid payload. Expected { projects: [], tasks: [] }' });
      }

      writeData(parsed);
      return sendJson(res, 200, { ok: true, updatedAt: new Date().toISOString() });
    } catch (error) {
      return sendJson(res, 400, { error: 'Failed to write data.json', details: error.message });
    }
  }

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      ...buildCorsHeaders()
    });
    return res.end();
  }

  return serveStatic(req, res);
});

server.listen(PORT, HOST, () => {
  console.log(`Jira local app running at http://${HOST}:${PORT}`);
});
