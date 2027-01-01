// A small test of the whole checker on real claims, with live search and live AI.
// The claims and the accepted answers were written down before the first run, and none
// of them was used to build the checker. Run: node bench/real-claims.js [address]
import { writeFileSync } from 'node:fs';
import { judge } from '../public/core/real.js';

const YES = ['confirmed', 'backed', 'credited'], NO = ['denied', 'against'], OPEN = ['none', 'doubt', 'repeated'];
const CLAIMS = [
  ['Queen Elizabeth II is dead', YES], ['Nigeria gained independence from Britain in 1960', YES], ['Canberra is the capital of Australia', YES], ['Argentina won the 2022 World Cup', YES], ["Nigeria's population is more than 200 million", YES],
  ['Paul McCartney died in 1966', NO], ['The Great Wall of China is visible from the Moon', NO], ['Humans only use 10% of their brains', NO], ['Vaccines cause autism', NO], ['Nigeria won the 2022 World Cup', NO],
  ['There is life on other planets', OPEN], ['A cure for cancer will be found by 2030', OPEN],
];
const site = process.argv[2] || 'https://safe-to-print.onrender.com', rows = [];
for (const [claim, want] of CLAIMS) {
  const t = Date.now(), r = await fetch(`${site}/api/check`, { method: 'POST', body: JSON.stringify({ claim, sources: [] }) }).then(r => r.text()).catch(e => JSON.stringify({ error: e.message }));
  const last = JSON.parse(r.trim().split('\n').at(-1)), got = last.file ? judge(last.file).overall : null;
  // Cautious: it had an answer to find, and said it was unsure. Wrong: it pointed the other way.
  const mark = !got ? 'no result' : want.includes(got) ? 'right' : want !== OPEN && (OPEN.includes(got) || got === 'split' || got === 'narrow') ? 'cautious' : 'wrong';
  rows.push({ claim, expected: want === YES ? 'true' : want === NO ? 'false' : 'open', got, mark, seconds: Math.round((Date.now() - t) / 1000), ...(last.error && { error: last.error }), proof: last.file ? judge(last.file).parts.flatMap(p => p.proof).slice(0, 4).map(e => `${e.stance}: ${last.file.sources.find(s => s.id === e.s).name}: ${e.quote.slice(0, 160)}`) : [] });
  console.log(mark.padEnd(10), String(got).padEnd(10), claim, last.error || '');
}
const count = m => rows.filter(r => r.mark === m).length;
console.log(`right ${count('right')}, cautious ${count('cautious')}, wrong ${count('wrong')}, no result ${count('no result')} of ${rows.length}`);
writeFileSync(new URL('real-claims.json', import.meta.url), JSON.stringify({ date: new Date().toISOString().slice(0, 10), rows }, null, 1));
