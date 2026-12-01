// A stand-in for Resend's "send an email" (POST /emails), for local tests only: it checks the key, keeps every
// email it gets, and shows them at GET /sent. Nothing here ever sends a real email.
// Run: node tools/mock_resend.mjs <port> <key>       (vercel dev then needs FUNKLAB_RESEND_API=http://127.0.0.1:<port>)
import { createServer } from 'node:http';

const [PORT = '5198', KEY = 'mock-resend-key-0123456789'] = process.argv.slice(2);
const sent = [];
createServer((req, res) => {
  let raw = '';
  req.on('data', (d) => { raw += d; });
  req.on('end', () => {
    const send = (status, data) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };
    if (req.method === 'GET' && req.url === '/sent') return send(200, sent);
    if (req.method === 'DELETE' && req.url === '/sent') { sent.length = 0; return send(200, { ok: true }); }
    if (req.method !== 'POST' || req.url !== '/emails') return send(404, { message: 'Not found' });
    if (req.headers.authorization !== `Bearer ${KEY}`) return send(401, { message: 'API key is invalid' });
    let mail;
    try { mail = JSON.parse(raw); } catch { return send(422, { message: 'Invalid JSON' }); }
    if (!mail.from || !Array.isArray(mail.to) || !mail.to.length || !mail.subject || !mail.text) return send(422, { message: 'Missing fields' });
    sent.push(mail);
    console.log(new Date().toISOString().slice(11, 19), `email to ${mail.to.join(',')}: ${mail.subject}`);
    send(200, { id: `mock-${sent.length}` });
  });
}).listen(Number(PORT), '127.0.0.1', () => console.log(`mock Resend on :${PORT}`));
