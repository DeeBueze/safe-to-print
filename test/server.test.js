import test from 'node:test'; import assert from 'node:assert/strict';
import { spawn } from 'node:child_process'; import { createServer } from 'node:http';
const wait = async u => { for (let i = 0; i < 50; i++) { try { return await fetch(u); } catch { await new Promise(r => setTimeout(r, 100)); } } };
const post = (u, b) => fetch(u, { method: 'POST', body: typeof b === 'string' ? b : JSON.stringify(b) });
const frame = { company: 'R', place_word: 'mill', places: [{ id: 'east', name: 'East' }], use: { noun: 'water', unit: 'litres' }, output: { noun: 'cloth', unit: 'metres' } };
const env = { ...process.env, OPENAI_API_KEY: '', GEMINI_API_KEY: '', MISTRAL_API_KEY: '' };

test('without a key the page works and says there is no AI', async t => {
  const p = spawn('node', ['server/server.js'], { env: { ...env, PORT: 3911 } }); t.after(() => p.kill()); const u = 'http://localhost:3911';
  assert.equal((await (await wait(`${u}/api/health`)).json()).live, false);
  assert.match(await (await fetch(u)).text(), /Safe to Print/); assert.equal((await fetch(`${u}/core/engine.js`)).status, 200);
  for (const path of ['/..%2fpackage.json', '/%2e%2e/server/ai.js', '/nope']) assert.equal((await fetch(u + path)).status, 404);
  assert.equal((await post(`${u}/api/headline`, { frame, headline: 'x' })).status, 503); assert.equal((await post(`${u}/api/headline`, '{')).status, 400); assert.equal((await post(`${u}/api/headline`, { frame, headline: 'x'.repeat(999) })).status, 400);
  assert.equal((await post(`${u}/api/constructor`, {})).status, 404); assert.equal((await fetch(`${u}/api/headline`)).status, 404);
});
test('limits, memory and the key', async t => {
  // A pretend OpenAI, loaded before the server, counts calls and checks the key.
  let calls = 0; const fake = createServer((q, s) => { calls++; s.setHeader('content-type', 'application/json'); s.end(JSON.stringify({ choices: [{ message: { content: '{"claims":[]}' } }] })); }).listen(3913); t.after(() => fake.close());
  const swap = `data:text/javascript,const f=globalThis.fetch;globalThis.fetch=(u,o)=>f(String(u).includes('openai')?'http://localhost:3913':u,o)`;
  const p = spawn('node', ['--import', swap, 'server/server.js'], { env: { ...env, PORT: 3912, OPENAI_API_KEY: 'secret-key', AI_CALLS_PER_VISITOR_HOUR: 2 } }); t.after(() => p.kill()); const u = 'http://localhost:3912'; await wait(u);
  const ask = headline => post(`${u}/api/headline`, { frame, headline });
  assert.equal((await ask('a')).status, 200); assert.equal((await ask('a')).status, 200); assert.equal(calls, 1); // the second came from memory
  assert.equal((await ask('b')).status, 200); assert.equal((await ask('c')).status, 429); assert.equal(calls, 2);
  const h = await (await fetch(`${u}/api/health`)).text(); assert.ok(!h.includes('secret-key')); assert.match(h, /"live":true/);
});
test('a visitor cannot dodge the limits by claiming another address', async t => {
  const code = async (port, headers) => (await (await fetch(`http://localhost:${port}/api/health`, { headers })).json()).visitor;
  const run = (port, more) => { const p = spawn('node', ['server/server.js'], { env: { ...env, RENDER: '', ...more, PORT: port } }); t.after(() => p.kill()); return wait(`http://localhost:${port}`); };
  await run(3914); await run(3915, { RENDER: 'true' });
  const me = await code(3914); for (const h of [{ 'x-forwarded-for': '1.2.3.4' }, { 'cf-connecting-ip': '1.2.3.4' }]) assert.equal(await code(3914, h), me);
  const cf = (ip, more) => code(3915, { 'cf-connecting-ip': ip, ...more }), a = await cf('8.8.8.8'); assert.equal(await cf('8.8.8.8', { 'x-forwarded-for': '9.9.9.9' }), a); assert.notEqual(await cf('8.8.4.4'), a);
  assert.equal(await cf('2a00:1:2:3::5'), await cf('2a00:1:2:3:9:9:9:9')); assert.notEqual(await cf('2a00:1:2:4::5'), await cf('2a00:1:2:3::5')); assert.equal(await cf('2a00::1'), await cf('2a00:0:0:0:1::'));
  const xff = v => code(3915, { 'x-forwarded-for': v }); assert.equal(await xff('1.1.1.1, 8.8.8.8, 10.0.0.1'), a); assert.equal(await xff('5.5.5.5, 8.8.8.8, 10.0.0.1'), a);
});
