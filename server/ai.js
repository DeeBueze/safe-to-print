import { PROMPTS } from '../public/core/prompts.js';

// The live AI: one function that asks, and one fixed prompt per job.
// Keys come from the environment and never leave the server.
//
// Any of three services will do. They are tried in this order, skipping any
// without a key. If one fails (no credit, too busy, down), the next takes over.
// Free Gemini models are sometimes overloaded for a few seconds, and each has its
// own allowance, so three of them are listed.
const env = name => (process.env[name] || '').trim().replace(/^(["'])(.*)\1$/, '$2').trim();

// extras: settings that save time and money. They are dropped if a model
// turns out not to accept them.
const GEMINI = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'];
const SERVICES = [
  { name: 'OpenAI', key: 'OPENAI_API_KEY', model: () => env('OPENAI_MODEL') || 'gpt-5.4-mini', url: 'https://api.openai.com/v1/chat/completions', extras: { max_completion_tokens: 6000, reasoning_effort: 'none' } },
  ...GEMINI.map((id, i) => ({ name: 'Gemini', key: 'GEMINI_API_KEY', model: () => (!i && env('GEMINI_MODEL')) || id, url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', extras: { reasoning_effort: 'low' }, strong: id === 'gemini-3.8-flash' ? 1 : 0 })),
  { name: 'Mistral', key: 'MISTRAL_API_KEY', model: () => env('MISTRAL_MODEL') || 'mistral-medium-latest', url: 'https://api.mistral.ai/v1/chat/completions', extras: { max_tokens: 6000 } },
]  .map(s => ({ strong: s.name === 'OpenAI' ? 2 : 0, ...s, downUntil: 0, busyUntil: 0, plain: false, problem: '' }));

const withKey = () => SERVICES.filter(s => env(s.key));
// Down: do not use. Busy: use only after the others.
const ready = () => { const now = Date.now(); return withKey().filter(s => now >= s.downUntil).sort((a, b) => (now < a.busyUntil) - (now < b.busyUntil)); };
export const troubles = () => withKey().filter(s => s.problem).map(s => `${s.name}: ${s.problem} (${s.model()})`).join('; ');
export const problems = () => withKey().map(s => `${s.name}: ${s.problem || 'not tried yet'} (${s.model()})`).join('; ') || 'no AI key is set';

async function ask(s, messages, { json, temperature, left = 12000, longest = 15000 }) {
  const body = { model: s.model(), messages };
  if (!s.plain) Object.assign(body, s.extras, json && { response_format: { type: 'json_object' } }, s.name !== 'OpenAI' && { temperature });
  const res = await fetch(s.url, {
    method: 'POST', signal: AbortSignal.timeout(Math.max(500, Math.min(longest, left))),
    headers: { 'content-type': 'application/json', authorization: `Bearer ${env(s.key)}` }, body: JSON.stringify(body),
  });
  if (res.status === 400 && !s.plain) { s.plain = true; return ask(s, messages, { json, temperature, left, longest }); }
  if (!res.ok) throw Object.assign(new Error(`answered ${res.status}`), { status: res.status });
  const c = (await res.json()).choices[0].message.content;
  const text = typeof c === 'string' ? c : c.filter(x => x.type === 'text').map(x => x.text).join('');
  if (!json) return text;
  return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
}

// Wait this long before each round of tries, and start nothing after GIVE_UP.
const ROUNDS = [0, 1200, 3000], GIVE_UP = 20000;
const KEY_TROUBLE = [401, 402, 403], MODEL_TROUBLE = [400, 404];

export async function chat(system, user, { json = true, temperature = 0.2, patience = GIVE_UP, longest, best = false } = {}) {
  const messages = [{ role: 'system', content: system }, { role: 'user', content: user }], began = Date.now();
  const left = () => patience - (Date.now() - began);
  for (const wait of ROUNDS) {
    // Real claims are harder to read, so the strongest free model goes first there.
    const round = ready(); if (best) { const now = Date.now(), s = x => now < x.busyUntil ? -1 : x.strong; round.sort((a, b) => s(b) - s(a)); }
    if (!round.length || left() <= wait) break;
    if (wait) await new Promise(r => setTimeout(r, wait));
    for (const s of round) for (let go = 1; go <= 2; go++) {
      if (left() <= 0 || Date.now() < s.downUntil) break;
      try { const out = await ask(s, messages, { json, temperature, left: left(), longest }); s.problem = ''; s.busyUntil = 0; return out; } catch (e) {
        const garbled = e instanceof SyntaxError;
        if (garbled && go === 1) continue;
        s.problem = e.status ? e.message : garbled ? 'sent a garbled reply' : 'did not respond';
        // A bad key or an empty account affects every model on that key. A busy
        // model goes to the back of the queue and gets another chance.
        if (KEY_TROUBLE.includes(e.status)) for (const x of SERVICES) { if (x.key === s.key) Object.assign(x, { problem: s.problem, downUntil: Date.now() + 600e3 }); }
        else if (MODEL_TROUBLE.includes(e.status)) s.downUntil = Date.now() + 600e3;
        else s.busyUntil = Date.now() + (e.status === 429 ? 60e3 : 10e3);
        break;
      }
    }
  }
  // Nothing answered. Say so on screen for a few seconds, then try again.
  if (patience >= GIVE_UP) for (const s of withKey()) s.downUntil = Math.max(s.downUntil, Date.now() + 8000);
  throw new Error(`The AI did not answer (${problems()})`);
}

export const live = () => ready().length > 0;
export const service = () => { const [s] = ready(); return s ? `Live AI, ${s.name}` : 'Live AI'; };
export const label = () => { const [s] = ready(); return s ? `Live AI, ${s.model()}` : 'Stand-in, no live AI'; };

export const JOBS = Object.fromEntries(Object.entries(PROMPTS).map(([job, build]) => [job, input => { const { system, user, ...how } = build(input); return chat(system, user, how); }]));
