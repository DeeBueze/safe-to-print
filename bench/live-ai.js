// How well is a headline turned into a question? Compares live AI, after the code
// checks, with the simple word rules on the same hand-labelled headlines.
import { existsSync, writeFileSync } from 'node:fs';
import { CASES } from '../public/core/cases.js';
import { cleanReading, frame } from '../public/core/guard.js';
import { readHeadline } from '../public/core/reader.js';
import { AWKWARD, LETTER } from './awkward.js';
import { check } from '../public/core/engine.js';
import { FRESH, SET, same } from './headlines.js';
if (existsSync('.env')) process.loadEnvFile('.env');
const { JOBS, label, live } = await import('../server/ai.js');
const score = {}, missed = { rules: [], ai: [] };
for (const [set, list] of [['first', SET], ['fresh', FRESH]]) {
  const t = score[set] = { total: list.length, rules: 0, ai: live() ? 0 : null };
  for (const [k, text, ...want] of list) {
    const c = k === 'r' ? CASES.riverloom : CASES.swiftlane, a = same(readHeadline(c, text).claims, want);
    if (a) t.rules++; else missed.rules.push(text);
    if (t.ai === null) continue;
    // What the page would use: the AI's reading if it passes the checks, else the rules.
    const out = cleanReading(c, text, await JOBS.headline({ frame: frame(c), headline: text }).catch(() => null)), b = out ? same(out.claims, want) : a;
    if (b) t.ai++; else missed.ai.push(text);
    await new Promise(r => setTimeout(r, 4500));
  }
}
// Trick headlines: a few at a time, because free AI keys have a daily limit.
if (live()) {
  const t = score.trick = { total: 0, ai: 0 };
  for (const [text, ok] of AWKWARD.filter((_, i) => i % 5 === 0)) {
    const c = CASES.riverloom, out = cleanReading(c, text, await JOBS.headline({ frame: frame(c), headline: text }).catch(() => null)) || readHeadline(c, text), got = LETTER[check(c, 2, out).verdict];
    t.total++; if (ok.includes(got)) t.ai++; else missed.ai.push(`${text} (${got})`);
    await new Promise(r => setTimeout(r, 4500));
  }
}
console.log(live() ? label() : 'Live AI: not run, no key.', score, missed);
writeFileSync(new URL('./reading-results.json', import.meta.url), JSON.stringify({ model: live() ? label() : null, score, missed }, null, 1));
