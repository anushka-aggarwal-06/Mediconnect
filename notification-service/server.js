// NOTIFICATION MICROSERVICE (separate process, Node core only). The main API sends it "deliver this email/SMS" jobs over HTTP
// (through the gateway). It keeps an outbox in memory, exposes /outbox for the demo, and registers itself with the gateway.
const http = require('http');
const crypto = require('crypto');

const PORT = Number(process.env.PORT || 6001);
const GATEWAY_URL = process.env.GATEWAY_URL || '';
const SELF_URL = process.env.SELF_URL || `http://localhost:${PORT}`;
const outbox = [];

const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };

const server = http.createServer((req, res) => {
  if (req.url === '/health') return send(res, 200, { success: true, service: 'notification', queued: outbox.length });
  if (req.url === '/outbox' && req.method === 'GET') return send(res, 200, { success: true, outbox: outbox.slice(-50).reverse() });
  if (req.url === '/notify' && req.method === 'POST') {
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > 20000) return req.destroy(); chunks.push(c); return undefined; });
    req.on('end', () => {
      try {
        const { channel, to, subject = '', body } = JSON.parse(Buffer.concat(chunks).toString());
        if (!['email', 'sms'].includes(channel) || !to || !body) return send(res, 400, { success: false, message: 'channel (email|sms), to and body are required' });
        const job = { id: crypto.randomUUID(), channel, to, subject, body, at: new Date().toISOString(), status: 'delivered (simulated)' };
        outbox.push(job); if (outbox.length > 500) outbox.shift();
        console.log(JSON.stringify({ service: 'notification', event: 'delivered', id: job.id, channel, to }));
        return send(res, 202, { success: true, id: job.id });
      } catch { return send(res, 400, { success: false, message: 'Invalid JSON' }); }
    });
    return undefined;
  }
  return send(res, 404, { success: false });
});

// SERVICE DISCOVERY: tell the gateway where we live, then repeat as a heartbeat
function heartbeat() {
  if (!GATEWAY_URL) return;
  const body = JSON.stringify({ name: 'notification', url: SELF_URL });
  const u = new URL(GATEWAY_URL);
  const r = http.request({ hostname: u.hostname, port: u.port, path: '/_registry/register', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } }, (x) => x.resume());
  r.on('error', () => {}); r.end(body);
}
if (require.main === module) {
  server.listen(PORT, () => { console.log(JSON.stringify({ service: 'notification', msg: 'listening', port: PORT })); heartbeat(); setInterval(heartbeat, 10000).unref(); });
}
module.exports = server;
