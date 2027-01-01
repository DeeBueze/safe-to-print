// A small web server with no outside packages. It serves the page and keeps the AI
// key to itself. All checking happens in public/core, which the page runs directly.
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Budget } from './budget.js';

const root = fileURLToPath(new URL('..', import.meta.url)), pub = join(root, 'public');
if (existsSync(join(root, '.env'))) process.loadEnvFile(join(root, '.env'));
const { JOBS, label, live, problems, troubles } = await import('./ai.js');

const number = (name, usual) => Number(process.env[name]) > 0 ? Number(process.env[name]) : usual;
const budget = new Budget({ perVisitor: number('AI_CALLS_PER_VISITOR_HOUR', 120), perDay: number('AI_CALLS_PER_DAY', 3000) });
// Behind a host's proxy the visitor's address is in this header. It can be faked,
// which is why the daily limit for everyone exists as well.
const addressOf = req => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0].trim().slice(0, 64);

// What each job accepts. Anything else in the request is ignored.
const str = (v, max) => { if (typeof v !== 'string' || !v.trim() || v.length > max) throw new Error('Something is missing or too long.'); return v.trim(); };
const list = (v, max, f) => { if (!Array.isArray(v) || v.length > max) throw new Error('Something is missing or too long.'); return v.map(f); };
const frameOf = f => ({ company: str(f?.company, 60), place_word: str(f.place_word, 30), places: list(f.places, 5, p => ({ id: str(p.id, 30), name: str(p.name, 60) })), use: { noun: str(f.use?.noun, 40), unit: str(f.use.unit, 30) }, output: { noun: str(f.output?.noun, 40), unit: str(f.output.unit, 30) } });
const INPUT = {
  headline: b => ({ frame: frameOf(b.frame), headline: str(b.headline, 240) }),
  stories: b => ({ frame: frameOf(b.frame), origins: list(b.origins, 6, o => ({ id: str(o.id, 30), name: str(o.name, 60) })), stories: list(b.stories, 8, s => ({ id: str(s.id, 30), name: str(s.name, 60), text: str(s.text, 3000) })) }),
  write: b => ({ frame: frameOf(b.frame), facts: list(b.facts, 8, f => str(f, 300)), safest: str(b.safest, 300) }),
  own: b => ({ headline: str(b.headline, 240), sources: list(b.sources, 8, (s, i) => ({ id: `s${i + 1}`, name: str(s.name, 60), kind: s.kind === 'record' ? 'record' : 'story', text: str(s.text, 3000) })) }),
};

// The same question gets the same answer without a second call. Pasted documents
// are never kept.
const kept = new Map();
async function run(job, b, who) {
  const input = INPUT[job](b), key = b.own || job === 'own' ? null : createHash('sha256').update(job + JSON.stringify(input)).digest('hex');
  if (key && kept.has(key)) return kept.get(key);
  if (!live()) throw Object.assign(new Error('Live AI is not available right now.'), { code: 503 });
  if (!budget.spend(who)) throw Object.assign(new Error('The AI limit for now has been reached.'), { code: 429 });
  const out = { out: await JOBS[job](input).catch(() => { throw Object.assign(new Error('The AI did not answer.'), { code: 503 }); }), by: label() };
  if (key) { if (kept.size >= 400) kept.delete(kept.keys().next().value); kept.set(key, out); }
  return out;
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const send = (res, code, data) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(data)); };
async function body(req) { let s = ''; for await (const c of req) { s += c; if (s.length > 30000) throw new Error('That is too long.'); } return JSON.parse(s || '{}'); }

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    res.setHeader('x-content-type-options', 'nosniff');
    if (url.pathname === '/api/health') return send(res, 200, { live: live(), label: label(), ...(troubles() ? { recent: troubles() } : live() ? {} : { reason: problems() }) });
    const job = url.pathname.match(/^\/api\/(\w+)$/)?.[1];
    if (job) {
      if (req.method !== 'POST' || !Object.hasOwn(INPUT, job)) return send(res, 404, { error: 'Not found' });
      try { return send(res, 200, await run(job, await body(req), addressOf(req))); } catch (e) { return send(res, e.code || 400, { error: e instanceof TypeError || e instanceof SyntaxError ? 'That request was not valid.' : e.message }); }
    }
    const file = normalize(join(pub, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname)));
    if (!file.startsWith(pub + sep)) return send(res, 404, { error: 'Not found' });
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' }); res.end(data);
  } catch { if (!res.headersSent) send(res, 404, { error: 'Not found' }); }
}).listen(process.env.PORT || 3000, () => console.log(`\n  Safe to Print is running. Open http://localhost:${process.env.PORT || 3000}\n  ${live() ? label() : `Running WITHOUT live AI: ${problems()}`}\n`));
