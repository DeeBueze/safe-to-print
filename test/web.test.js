import test from 'node:test'; import assert from 'node:assert/strict'; import { createServer } from 'node:http'; import { gzipSync } from 'node:zlib'; import { spawn } from 'node:child_process';
import { judge } from '../public/core/real.js'; import { goodUrl, isPublic, pageText, passages, readPage } from '../server/read.js'; import { check } from '../server/check.js'; import { seal, unseal } from '../server/share.js'; import { find, pickLinks, searchWords } from '../server/find.js';

const any = () => true, para = 'Coffee drinkers slept twelve per cent less, the lab said on Monday in a long report. '.repeat(6);
test('private and odd addresses are refused', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '169.254.169.254', '172.20.0.1', '192.168.1.1', '100.64.1.1', '0.0.0.0', '::1', '::', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '64:ff9b::7f00:1', '2002:7f00:1::', 'x']) assert.equal(isPublic(ip), false, ip);
  for (const ip of ['8.8.8.8', '2606:4700::1111']) assert.equal(isPublic(ip), true, ip);
  for (const u of ['http://localhost/', 'http://127.1/', 'http://2130706433/', 'http://0x7f.1/', 'http://[::1]/', 'http://[::ffff:10.0.0.1]/', 'ftp://a.com/', 'file:///etc/passwd', 'http://u:p@a.com/', 'http://a.com:8080/', 'http://metadata.internal/', 'http://intranet/', 'javascript:alert(1)', 'nope']) assert.throws(() => goodUrl(u), undefined, u);
  assert.equal(goodUrl('https://www.bbc.co.uk/news#x').href, 'https://www.bbc.co.uk/news');
});
test('reading a page: redirects, limits and refusals', async t => {
  const s = createServer((q, r) => { const go = (c, h, b) => { r.writeHead(c, h); r.end(b); }, H = { 'content-type': 'text/html; charset=utf-8' };
    if (q.url === '/ok') return go(200, { ...H, 'content-encoding': 'gzip' }, gzipSync(`<title>T</title><article><p>${para}</p></article>`)); if (q.url === '/hop') return go(302, { location: '/ok' }); if (q.url === '/loop') return go(302, { location: '/loop' });
    if (q.url === '/inside') return go(302, { location: 'http://169.254.169.254/latest/' }); if (q.url === '/pdf') return go(200, { 'content-type': 'application/pdf' }, '%PDF'); if (q.url === '/no') return go(403, H, ''); if (q.url === '/bomb') return go(200, { ...H, 'content-encoding': 'gzip' }, gzipSync(`<p>${'a b '.repeat(5e6)}</p>`)); go(200, H, '<p>short</p>'); }).listen(3921); t.after(() => s.close());
  const u = 'http://localhost:3921', local = ip => ip === '127.0.0.1' || ip === '::1';
  assert.match((await readPage(`${u}/ok`, { allow: any })).text, /Coffee/); assert.match((await readPage(`${u}/hop`, { allow: any })).url, /ok$/); assert.ok((await readPage(`${u}/bomb`, { allow: any })).text.length <= 6e4);
  for (const [p, m] of [['loop', /redirecting/], ['pdf', /PDF/], ['no', /refused/], ['thin', /paste/]]) await assert.rejects(readPage(`${u}/${p}`, { allow: any }), m); await assert.rejects(readPage(`${u}/inside`, { allow: local }), /not a public page/);
  // A public-looking name that answers with a private address is caught when connecting.
  await assert.rejects(readPage(`${u}/ok`, { allow: () => false }), /not a public page/);
});
test('page text leaves out menus and scripts, and odd pages stay quick', () => {
  const p = pageText(`<html><head><meta property="og:title" content="Big &amp; new"><meta property="og:site_name" content="The Paper"></head><nav>Menu</nav><script>var x="<p>no</p>"</script><article><h1>Hi</h1><p>${para}</p><aside>Ad</aside><p>A &lt; B&rsquo;s &#8212; end</p></article><footer>Foot</footer>`);
  assert.equal(p.title, 'Big & new'); assert.equal(p.site, 'The Paper'); assert.ok(!/Menu|var x|Ad\b|Foot/.test(p.text)); assert.match(p.text, /A < B’s — end/);
  const t0 = Date.now(); for (const bad of ['<script'.repeat(2e5), '<'.repeat(1e6), '<!--'.repeat(3e5), '<p>'.repeat(4e5), '<a '.repeat(4e5), '"articleBody":"'.repeat(1e5)]) pageText(bad); assert.ok(Date.now() - t0 < 4000, `${Date.now() - t0}`);
});
test('the AI gets the parts of a long page that matter', () => { const long = `${'Filler about gardens and trains.\n'.repeat(900)}The goldfish figure of 8 seconds came from Statistic Brain.\n${'More filler.\n'.repeat(900)}`, p = passages(long, 'Attention span is 8 seconds, less than a goldfish'); assert.ok(p.length <= 7000); assert.match(p, /Statistic Brain/); assert.deepEqual(searchWords('The bacon raises your cancer risk by 18%'), ['bacon', 'raises', 'cancer', 'risk']); });
test('search moves on when one is out of credit, and ends at Wikipedia references', async t => {
  const real = globalThis.fetch, seen = []; t.after(() => { globalThis.fetch = real; delete process.env.FIRECRAWL_API_KEY; delete process.env.TAVILY_API_KEY; }); const json = (d, status = 200) => new Response(JSON.stringify(d), { status }); let tavily = true;
  globalThis.fetch = async u => { const s = String(u); seen.push(new URL(s).hostname); if (s.includes('firecrawl')) return json({}, 402); if (s.includes('tavily')) return tavily ? json({ results: [{ url: 'https://a.com/1' }] }) : json({}, 432); if (s.includes('list=search')) return json({ query: { search: [{ title: 'Sam Star' }] } }); if (s.includes('extlinks')) return json({ query: { pages: [{ extlinks: [{ url: 'https://news.com/sam-star-dead' }, { url: 'https://web.archive.org/sam-star' }, { url: 'https://shop.com/hats' }] }] } }); throw new Error('down'); };
  process.env.FIRECRAWL_API_KEY = process.env.TAVILY_API_KEY = 'k'; assert.deepEqual(await find('Sam Star is dead', 5), [{ url: 'https://a.com/1' }]); tavily = false; seen.length = 0;
  assert.deepEqual(await find('Sam Star is dead', 5), [{ url: 'https://en.wikipedia.org/wiki/Sam_Star' }, { url: 'https://news.com/sam-star-dead' }]); assert.ok(!seen.includes('api.firecrawl.dev')); assert.deepEqual(pickLinks(['junk', 'https://x.com/sam-star'], ['Sam', 'Star'], 3), []);
});
test('a shared link cannot be edited', () => { const f = { headline: 'x', parts: [] }, k = seal(f); assert.deepEqual(unseal(k), f); const [a, b] = k.split('.'); for (const bad of [`${a}A.${b}`, `${a}.${b.slice(1)}A`, a, '', '.', `${seal({ headline: 'y' }).split('.')[0]}.${b}`]) assert.equal(unseal(bad), null); });

const ask = async (job, x) => job !== 'trace' ? {} : ({ parts: [{ quote: x.headline }], sources: x.sources.map(s => ({ id: s.id, kind: 'story' })), evidence: [{ part: 0, source: x.sources[0].id, stance: 'supports', quote: x.sources[0].text.slice(0, 40) }] }), label = () => 'test AI';
test('one check from start to finish', async () => {
  const page = async u => { if (u.includes('dead')) throw Object.assign(new Error('the site refused to show it'), { plain: true }); return { url: u, title: 'Coffee costs you sleep | Daily Paper', site: '', text: para }; }, seen = [], tell = m => seen.push(m);
  const found = [{ url: 'https://www.one.com/a', text: para }, { url: 'https://two.com/b', text: para }, { url: 'http://127.0.0.1/x', text: para }];
  const r = await check({ claim: 'https://one.com/a', sources: [{ url: 'https://dead.com/' }, { name: 'Me', text: para }] }, tell, { ask, label, page, search: async () => found, hard: null });
  assert.equal(r.file.headline, 'Coffee costs you sleep'); assert.deepEqual(r.file.sources.map(s => [s.name, s.from]), [['one.com', 'link'], ['Me', 'paste'], ['two.com', 'search']]); assert.match(r.skipped[0], /dead\.com, because the site refused/); assert.ok(seen.some(m => m.failed)); assert.equal(r.file.by, 'test AI');
  await assert.rejects(check({ claim: 'x y z', sources: [] }, tell, { ask, label, page, search: async () => [], hard: null }), /found no pages/); await assert.rejects(check({ claim: 'https://dead.com/', sources: [] }, tell, { ask, label, page, search: async () => [], hard: null }), /Type the headline/);
});
test('it goes looking for the original that everyone credits', async () => {
  const lab = 'The Lab studied 900 people. Coffee drinkers slept twelve per cent less. '.repeat(5), asked = [];
  const think = async (job, x) => { if (job === 'origin') return { claim_type: 'measure', parts: [{ quote: x.headline }], sources: x.sources.map(s => s.text.startsWith('The Lab studied') ? { id: s.id, publisher: 'The Lab', kind: 'original' } : { id: s.id, kind: 'story', based_on: { id: x.sources.find(o => o.text.startsWith('The Lab studied'))?.id, name: 'The Lab', quote: 'the lab said on Monday' } }) };
    if (job === 'second') return { answers: x.pairs.map(p => ({ n: p.n, relation: 'same' })) }; const o = x.sources.find(s => s.text.startsWith('The Lab studied')); return { evidence: !o ? [] : [{ part: 0, source: o.id, stance: 'supports', quote: 'Coffee drinkers slept twelve per cent less' }] }; };
  const r = await check({ claim: 'Coffee costs you sleep', sources: [] }, () => {}, { ask: think, label, page: null, hard: null, search: async (q, n, exact) => { asked.push(q); return exact ? [{ url: 'https://lab.org/study', text: lab }] : [{ url: 'https://one.com/a', text: para }, { url: 'https://two.com/b', text: para }]; } });
  assert.equal(asked[1], 'The Lab Coffee costs you sleep'); assert.equal(judge(r.file).overall, 'backed'); assert.equal(judge(r.file).roots.length, 1); assert.equal(r.file.sources[2].name, 'The Lab');
});
test('the server: progress, sharing, limits and memory', async t => {
  const reply = { parts: [{ quote: 'Coffee costs you sleep' }], sources: [{ id: 's1', kind: 'original' }], evidence: [{ part: 0, source: 's1', stance: 'supports', quote: 'Coffee drinkers slept twelve per cent less' }] };
  const fake = createServer((q, s) => { s.setHeader('content-type', 'application/json'); s.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(reply) } }] })); }).listen(3923); t.after(() => fake.close());
  const swap = `data:text/javascript,const f=globalThis.fetch;globalThis.fetch=(u,o)=>String(u).includes('openai')?f('http://localhost:3923',o):Promise.reject(new Error('no web'))`;
  const p = spawn('node', ['--import', swap, 'server/server.js'], { env: { ...process.env, GEMINI_API_KEY: '', MISTRAL_API_KEY: '', FIRECRAWL_API_KEY: '', OPENAI_API_KEY: 'secret-key', PORT: 3922, CHECKS_PER_VISITOR_HOUR: 2 } }); t.after(() => p.kill()); const u = 'http://localhost:3922', post = (w, b) => fetch(`${u}/api/${w}`, { method: 'POST', body: JSON.stringify(b) });
  for (let i = 0; i < 50; i++) { try { await fetch(u); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
  const go = () => post('check', { claim: 'Coffee costs you sleep', sources: [{ name: 'The Lab', text: `We measured sleep. ${para}` }] }), lines = (await (await go()).text()).trim().split('\n').map(l => JSON.parse(l)), last = lines.at(-1);
  assert.ok(lines.length > 2); assert.equal(last.file.sources[0].kind, 'original'); assert.ok(!JSON.stringify(last).includes('secret-key')); assert.ok(!JSON.stringify(last.file).includes('long report. Coffee')); // the whole text is not kept
  const back = await (await post('open', { token: last.token })).json(); assert.deepEqual(back.file, last.file); assert.equal((await post('open', { token: `x${last.token}` })).status, 400);
  const changed = await (await post('amend', { token: last.token, id: 's1', kind: 'story' })).json(); assert.equal((await (await post('open', changed)).json()).file.sources[0].byReader, true);
  await (await go()).text(); assert.equal((await go()).status, 429); assert.equal((await post('check', { claim: '', sources: [] })).status, 400); assert.equal((await post('check', { claim: 'x', sources: Array(9).fill({ url: 'a' }) })).status, 400); assert.equal((await post('check', { claim: 'x', sources: [null] })).status, 400);
});
