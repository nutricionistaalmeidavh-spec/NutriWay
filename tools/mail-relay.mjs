// Self-hosted optional relay: Node 24 + configured sendmail-compatible MTA (e.g. Postfix).
// Listen only on loopback; terminate TLS and restrict access at your reverse proxy.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { timingSafeEqual } from 'node:crypto';
const token = process.env.NW_RELAY_TOKEN,
  from = process.env.NW_RELAY_FROM;
const isEmail = (e) =>
  typeof e === 'string' &&
  e.length <= 254 &&
  /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(e);
if (!token || token.length < 32 || !isEmail(from)) throw Error('Configure NW_RELAY_TOKEN e NW_RELAY_FROM');
const same = (a, b) => {
  const x = Buffer.from(a ?? ''),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
createServer(async (req, res) => {
  const reply = (status) => {
    res.writeHead(status, { 'Cache-Control': 'no-store' });
    res.end();
  };
  if (req.method !== 'POST' || req.url !== '/reset') return reply(404);
  if (!same(req.headers.authorization, 'Bearer ' + token)) return reply(401);
  let size = 0,
    body = '';
  try {
    for await (const c of req) {
      size += c.length;
      if (size > 2048) return reply(413);
      body += c.toString('utf8');
    }
    const { recipient, code } = JSON.parse(body);
    if (!isEmail(recipient) || typeof code !== 'string' || !/^([a-f0-9]{64})$/.test(code)) return reply(400);
    const message = [
      'From: ' + from,
      'To: ' + recipient,
      'Subject: NutriWay - codigo de recuperacao',
      'Content-Type: text/plain; charset=UTF-8',
      '',
      'Codigo: ' + code,
      'Valido por 15 minutos. Se nao solicitou, ignore.',
      '',
    ].join('\r\n');
    const child = spawn(
      process.env.NW_SENDMAIL || '/usr/sbin/sendmail',
      ['-i', '-f', from, '--', recipient],
      { stdio: ['pipe', 'ignore', 'ignore'] },
    );
    let answered = false;
    const finish = (status) => {
      if (!answered) {
        answered = true;
        clearTimeout(timer);
        reply(status);
      }
    };
    const timer = setTimeout(() => {
      child.kill();
      finish(502);
    }, 6000);
    child.once('error', () => finish(502));
    child.once('close', (code) => finish(code === 0 ? 204 : 502));
    child.stdin.on('error', () => finish(502));
    child.stdin.end(message);
  } catch {
    return reply(400);
  }
}).listen(Number(process.env.NW_RELAY_PORT || 8788), '127.0.0.1');
