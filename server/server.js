// A small web server with no outside packages. It serves the page and keeps the AI
// key to itself. All checking happens in public/core, which the page runs directly.
import { createServer } from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { isIP, isIPv6 } from 'node:net';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Budget } from './budget.js';
import { isPublic } from './read.js';
import { setKind } from '../public/core/real.js';

const root = fileURLToPath(new URL('..', import.meta.url)), pub = join(root, 'public');
if (existsSync(join(root, '.env'))) process.loadEnvFile(join(root, '.env'));
const { JOBS, service, label, live, problems, troubles } = await import('./ai.js');
const { searchState } = await import('./find.js');
const { check } = await import('./check.js'), { seal, unseal } = await import('./share.js');

const number = (name, usual) => Number(process.env[name]) > 0 ? Number(process.env[name]) : usual;
const budget = new Budget({ perVisitor: number('AI_CALLS_PER_VISITOR_HOUR', 120), perDay: number('AI_CALLS_PER_DAY', 3000) });
// Who is asking, for the limits. A visitor can write anything at the start of
// x-forwarded-for, so that part is never used. On Render every request comes through
// Cloudflare, which sets cf-connecting-ip itself and refuses requests that bring their
// own. Should it be missing, the last public address in x-forwarded-for is used, which
// was added on the way in. Anywhere else, the address of the connection counts.
// One home often holds a whole block of IPv6 addresses, so the block counts as one.
const block = ip => { if (!isIPv6(ip) || /^::ffff:/i.test(ip)) return ip; const [l, r] = ip.toLowerCase().split('::'), left = l ? l.split(':') : [], right = r ? r.split(':') : []; return (r === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right]).slice(0, 4).map(x => x.replace(/^0+(?=.)/, '')).join(':'); };
const whoIs = req => {
  if (process.env.RENDER) {
    const cf = req.headers['cf-connecting-ip'], last = String(req.headers['x-forwarded-for'] || '').split(',').map(x => x.trim()).reverse().find(x => isPublic(x));
    if (cf && isIP(cf)) return [cf, 'cloudflare']; if (last) return [last, 'proxy'];
  }
  return [String(req.socket.remoteAddress), 'connection'];
};
const addressOf = req => block(whoIs(req)[0]);
// A short code for the visitor, shown only to them, so the limits can be tested.
const salt = randomBytes(16), codeOf = req => createHash('sha256').update(salt).update(addressOf(req)).digest('hex').slice(0, 6);

// What each job accepts. Anything else in the request is ignored.
const str = (v, max) => { if (typeof v !== 'string' || !v.trim() || v.length > max) throw new Error('Something is missing or too long.'); return v.trim(); };
const list = (v, max, f) => { if (!Array.isArray(v) || v.length > max) throw new Error('Something is missing or too long.'); return v.map(f); };
const frameOf = f => ({ company: str(f?.company, 60), place_word: str(f.place_word, 30), places: list(f.places, 5, p => ({ id: str(p.id, 30), name: str(p.name, 60) })), use: { noun: str(f.use?.noun, 40), unit: str(f.use.unit, 30) }, output: { noun: str(f.output?.noun, 40), unit: str(f.output.unit, 30) } });
const INPUT = {
  headline: b => ({ frame: frameOf(b.frame), headline: str(b.headline, 240) }),
  stories: b => ({ frame: frameOf(b.frame), origins: list(b.origins, 6, o => ({ id: str(o.id, 30), name: str(o.name, 60) })), stories: list(b.stories, 8, s => ({ id: str(s.id, 30), name: str(s.name, 60), text: str(s.text, 3000) })) }),
  ask: b => ({ frame: frameOf(b.frame), docs: list(b.docs, 16, d => ({ id: str(d.id, 30), kind: str(d.kind, 20), name: str(d.name, 60), text: str(d.text, 3000) })), question: str(b.question, 240) }),
  write: b => ({ frame: frameOf(b.frame), facts: list(b.facts, 8, f => str(f, 300)), safest: str(b.safest, 300) }),
};

// The same question gets the same answer without a second call.
const kept = new Map();
async function run(job, b, who) {
  const input = INPUT[job](b), key = createHash('sha256').update(job + JSON.stringify(input)).digest('hex');
  if (kept.has(key)) return kept.get(key);
  if (!live()) throw Object.assign(new Error('Live AI is not available right now.'), { code: 503 });
  if (!budget.spend(who)) throw Object.assign(new Error('The AI limit for now has been reached.'), { code: 429 });
  const out = { out: await JOBS[job](input).catch(() => { throw Object.assign(new Error('The AI did not answer.'), { code: 503 }); }), by: label() };
  if (kept.size >= 400) kept.delete(kept.keys().next().value); kept.set(key, out);
  return out;
}

// ---------- real claims ----------
// Each check reads several pages and uses the AI once, so these have limits of
// their own. Progress is sent line by line while the work is done.
const checks = new Budget({ perVisitor: number('CHECKS_PER_VISITOR_HOUR', 15), perDay: number('CHECKS_PER_DAY', 150) }), searches = new Budget({ perVisitor: number('SEARCHES_PER_VISITOR_HOUR', 20), perDay: number('SEARCHES_PER_DAY', 100) });
const done = new Map(), BUSY = 4; let running = 0;
const claimOf = b => ({ claim: str(b.claim, 300).replace(/\s+/g, ' '), sources: list(b.sources ?? [], 6, s => s?.url ? { url: str(s.url, 1000) } : { name: typeof s?.name === 'string' ? s.name.trim().slice(0, 60) : '', text: str(s?.text, 6000) }) });
async function real(req, res) {
  const input = claimOf(await body(req, 60000)), who = addressOf(req), stop = (m, code) => { throw Object.assign(new Error(m), { code }); };
  const key = input.sources.some(s => s.text) ? null : createHash('sha256').update(JSON.stringify(input).toLowerCase()).digest('hex'), old = key && done.get(key);
  const open = () => res.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store', 'x-accel-buffering': 'no' }), tell = m => { if (!res.writableEnded && !res.destroyed) res.write(`${JSON.stringify(m)}\n`); };
  if (old && Date.now() - old.at < 6 * 3600e3) { open(); tell(old.out); return res.end(); }
  if (!live()) stop('Live AI is resting right now. Try again in a minute.', 503);
  if (running >= BUSY) stop('Several checks are running. Try again in a few seconds.', 429);
  if (!checks.spend(who)) stop('That is the limit of checks for now. Please come back later.', 429);
  running++; open();
  try {
    const { file, skipped } = await check(input, tell, { ask: (job, x) => JOBS[job](x).catch(() => stop('The AI did not answer. Please try again in a minute.', 503)), label: service, maySearch: () => searches.spend(who) }), out = { file, token: seal(file), skipped };
    if (key) { if (done.size >= 200) done.delete(done.keys().next().value); done.set(key, { at: Date.now(), out }); }
    tell(out);
  } catch (e) { if (!e.code) console.error('check failed:', e.message); tell({ error: e.code ? e.message : 'Something went wrong with that check. Please try again.' }); } finally { running--; res.end(); }
}
// Opening a shared result, or saying that a source is not what we thought.
const sealed = { open: b => { const file = unseal(str(b.token, 20000)); if (!file) throw new Error('That link is not one of ours.'); return { file }; }, amend: b => ({ token: seal(setKind(sealed.open(b).file, str(b.id, 10), str(b.kind, 20))) }) };

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const send = (res, code, data) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(data)); };
async function body(req, max = 30000) { let s = ''; for await (const c of req) { s += c; if (s.length > max) throw new Error('That is too long.'); } return JSON.parse(s || '{}'); }

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('referrer-policy', 'no-referrer');
    if (url.pathname === '/api/health') return send(res, 200, { live: live(), label: label(), search: searchState(), visitor: codeOf(req), toldBy: whoIs(req)[1], ...(troubles() ? { recent: troubles() } : live() ? {} : { reason: problems() }) });
    const job = url.pathname.match(/^\/api\/(\w+)$/)?.[1];
    if (job) {
      if (req.method === 'POST' && job === 'check') { try { return await real(req, res); } catch (e) { if (res.headersSent) return res.end(); return send(res, Number.isInteger(e.code) ? e.code : 400, { error: e instanceof TypeError || e instanceof SyntaxError ? 'That request was not valid.' : e.message }); } }
      if (req.method === 'POST' && Object.hasOwn(sealed, job)) { try { return send(res, 200, sealed[job](await body(req))); } catch { return send(res, 400, { error: 'That link is not one of ours.' }); } }
      if (req.method !== 'POST' || !Object.hasOwn(INPUT, job)) return send(res, 404, { error: 'Not found' });
      try { return send(res, 200, await run(job, await body(req), addressOf(req))); } catch (e) { return send(res, e.code || 400, { error: e instanceof TypeError || e instanceof SyntaxError ? 'That request was not valid.' : e.message }); }
    }
    const file = normalize(join(pub, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname)));
    if (!file.startsWith(pub + sep)) return send(res, 404, { error: 'Not found' });
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' }); res.end(data);
  } catch { if (!res.headersSent) send(res, 404, { error: 'Not found' }); }
}).listen(process.env.PORT || 3000, () => console.log(`\n  Safe to Print is running. Open http://localhost:${process.env.PORT || 3000}\n  ${live() ? label() : `Running WITHOUT live AI: ${problems()}`}\n`));
