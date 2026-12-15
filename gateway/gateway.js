// API GATEWAY built ONLY with Node core modules (http, net, crypto) - no framework.
//   * single public entry point: browsers talk to the gateway, never to individual services
//   * SERVICE DISCOVERY: services register themselves (POST /_registry/register) and send heartbeats; the gateway also
//     health-checks them and removes dead instances. A static list in SERVICES seeds the registry at start-up.
//   * LOAD BALANCING: round-robin over healthy instances of a service
//   * proxies HTTP (request/response STREAMS are piped) and WebSocket upgrades (Socket.io signalling)
//   * adds x-request-id, x-forwarded-for, simple per-IP rate limiting
const http = require('http');
const net = require('net');
const crypto = require('crypto');

const PORT = Number(process.env.PORT || 8080);
const RATE_MAX = Number(process.env.GATEWAY_RATE_MAX || 600);          // requests per minute per IP
const TTL_MS = Number(process.env.REGISTRY_TTL_MS || 30000);           // instance expires without heartbeat
const ROUTES = [                                                       // longest prefix wins
  { prefix: '/api/', service: 'api' }, { prefix: '/socket.io/', service: 'api' }, { prefix: '/uploads/', service: 'api' },
  { prefix: '/notify', service: 'notification' },
];
const HEALTH_PATH = { api: '/api/health', notification: '/health' };

// ---- registry: name -> [{ url, lastSeen, healthy }] ----
const registry = new Map();
const rr = new Map();
function register(name, url) {
  const list = registry.get(name) || [];
  const found = list.find((i) => i.url === url);
  if (found) { found.lastSeen = Date.now(); found.healthy = true; } else list.push({ url, lastSeen: Date.now(), healthy: true });
  registry.set(name, list);
}
(process.env.SERVICES || 'api=http://localhost:5001').split(',').filter(Boolean).forEach((p) => { const [n, u] = p.split('='); register(n.trim(), u.trim()); });

function pick(name) {
  const live = (registry.get(name) || []).filter((i) => i.healthy && Date.now() - i.lastSeen < TTL_MS * 4);
  if (!live.length) return null;
  const n = (rr.get(name) || 0) % live.length; rr.set(name, n + 1);
  return live[n];
}

// ---- active health checks ----
setInterval(() => {
  for (const [name, list] of registry) {
    for (const inst of list) {
      const req = http.get(inst.url + (HEALTH_PATH[name] || '/health'), { timeout: 2500 }, (res) => { inst.healthy = res.statusCode < 500; inst.lastSeen = inst.healthy ? Date.now() : inst.lastSeen; res.resume(); });
      req.on('error', () => { inst.healthy = false; }); req.on('timeout', () => req.destroy());
    }
    registry.set(name, list.filter((i) => Date.now() - i.lastSeen < TTL_MS * 6)); // drop long-dead instances
  }
}, 10000).unref();

// ---- rate limit ----
const hits = new Map();
setInterval(() => hits.clear(), 60000).unref();
const limited = (ip) => { const n = (hits.get(ip) || 0) + 1; hits.set(ip, n); return n > RATE_MAX; };

const route = (url) => ROUTES.filter((r) => url.startsWith(r.prefix)).sort((a, b) => b.prefix.length - a.prefix.length)[0];
const log = (o) => console.log(JSON.stringify({ time: new Date().toISOString(), service: 'gateway', ...o }));

const server = http.createServer((req, res) => {
  const id = req.headers['x-request-id'] || crypto.randomUUID();
  const ip = req.socket.remoteAddress;
  const started = Date.now();

  // gateway's own endpoints
  if (req.url === '/_gateway/health') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{"success":true}'); }
  if (req.url === '/_gateway/status') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ services: Object.fromEntries([...registry].map(([n, l]) => [n, l.map((i) => ({ url: i.url, healthy: i.healthy, lastSeenMsAgo: Date.now() - i.lastSeen }))])) }, null, 2));
  }
  if (req.method === 'POST' && req.url === '/_registry/register') {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 2000) req.destroy(); });
    req.on('end', () => {
      try { const { name, url } = JSON.parse(body); if (!/^[a-z-]+$/.test(name) || !/^https?:\/\//.test(url)) throw new Error('bad'); register(name, url); res.writeHead(204); res.end(); }
      catch { res.writeHead(400); res.end(); }
    });
    return undefined;
  }

  if (limited(ip)) { res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': '60' }); return res.end('{"success":false,"message":"Too many requests"}'); }
  const r = route(req.url);
  const target = r && pick(r.service);
  if (!r) { res.writeHead(404, { 'Content-Type': 'application/json' }); return res.end('{"success":false,"message":"No route"}'); }
  if (!target) { res.writeHead(503, { 'Content-Type': 'application/json' }); return res.end(`{"success":false,"message":"Service ${r.service} is unavailable"}`); }

  const u = new URL(target.url);
  const upstream = http.request({ hostname: u.hostname, port: u.port, path: req.url, method: req.method, headers: { ...req.headers, host: u.host, 'x-request-id': id, 'x-forwarded-for': ip } }, (up) => {
    res.writeHead(up.statusCode, { ...up.headers, 'x-request-id': id, 'x-served-by': r.service });
    up.pipe(res);                                                     // STREAM the response back
    log({ id, method: req.method, url: req.url, status: up.statusCode, ms: Date.now() - started, upstream: target.url });
  });
  upstream.on('error', (e) => { target.healthy = false; log({ id, error: e.message, upstream: target.url }); if (!res.headersSent) { res.writeHead(502, { 'Content-Type': 'application/json' }); res.end('{"success":false,"message":"Bad gateway"}'); } });
  req.pipe(upstream);                                                 // STREAM the request body to the service
});

// WebSocket (Socket.io) upgrade: open a TCP connection to the service and pipe both directions
server.on('upgrade', (req, socket, head) => {
  const r = route(req.url); const target = r && pick(r.service);
  if (!target) return socket.destroy();
  const u = new URL(target.url);
  const up = net.connect(Number(u.port), u.hostname, () => {
    up.write(`${req.method} ${req.url} HTTP/1.1\r\n${Object.entries({ ...req.headers, host: u.host }).map(([k, v]) => `${k}: ${v}`).join('\r\n')}\r\n\r\n`);
    if (head?.length) up.write(head);
    socket.pipe(up).pipe(socket);
  });
  up.on('error', () => socket.destroy()); socket.on('error', () => up.destroy());
  return undefined;
});

if (require.main === module) server.listen(PORT, () => log({ msg: 'gateway listening', port: PORT, services: [...registry.keys()] }));
module.exports = { server, register, pick, route };
