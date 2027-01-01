// How often does each way of working give the right verdict?
//
// The right answer comes from a separate judge below that shares no code with the
// engine. Where readings are missing it tries many values for them: if the claim
// holds for some and fails for others, the honest verdict is "not proven".
// The cases are random, so the percentages say how the methods differ on cases like
// these, not how often real newspapers are wrong. AI reading is not part of this.
import { writeFileSync } from 'node:fs';
import { check } from '../public/core/engine.js';

let seed = 2027; const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), pick = a => a[int(0, a.length - 1)];

export function makeCase() {
  const places = Array.from({ length: int(1, 3) }, (_, i) => ({ id: `p${i}`, name: `Site ${i}`, words: `p${i}` })), readings = [], docs = [];
  for (const p of places) for (const what of ['use', 'output']) for (const period of [0, 1]) {
    if (rnd() < 0.12) continue;
    const id = `${p.id}${what}${period}`, doc = `d${id}`; readings.push({ id, place: p.id, what, period, value: int(2, 40), doc, at: 0 }); docs.push({ id: doc, kind: 'record', cited: int(0, 9) });
    if (rnd() < 0.15) { readings.push({ id: `${id}b`, place: p.id, what, period, value: int(2, 40), doc: `${doc}b`, at: 0, replaces: id }); docs.push({ id: `${doc}b`, kind: 'record', cited: int(0, 4) }); }
  }
  return { company: 'X', placeWord: 'site', placesWord: 'sites', places, use: { noun: 'water', unit: 'litres' }, output: { noun: 'cloth', unit: 'metres', one: 'metre' }, readings, docs, origins: [], steps: [] };
}
const sumUp = (cells, get, m, t) => { let u = 0, o = 0; for (const p of cells) { u += m === 'output' ? get(p, 'output', t) : get(p, 'use', t); if (m === 'rate') o += get(p, 'output', t); } return m === 'rate' ? u / o : u; };
function holds(claim, before, after) {
  const pct = (after / before - 1) * 100, size = Math.abs(pct);
  if (claim.way === 'down' ? pct >= -1e-9 : claim.way === 'up' ? pct <= 1e-9 : size > 1e-9) return false;
  return claim.percent === null || (claim.how === 'min' ? size >= claim.percent - 1e-9 : Math.abs(size - claim.percent) <= 0.5 + 1e-9);
}
const GRID = [0, ...Array.from({ length: 120 }, (_, i) => 0.01 * 1.2 ** i)];
// The value of the last missing reading that would make the claim exactly right, by halving.
function solve(f, target) { let a = 0, b = 1e9; if (f(a) === f(b)) return []; const up = f(b) > f(a) || Number.isNaN(f(a)); for (let i = 0; i < 200; i++) { const m = (a + b) / 2; if (f(m) > target === up) b = m; else a = m; } return [a, b]; }
// Returns null when more than two readings are missing: too many to try.
export function judgeApart(c, claim) {
  const sites = (claim.place === 'all' ? c.places : c.places.filter(p => p.id === claim.place)).map(p => p.id), dead = new Set(c.readings.map(r => r.replaces)), now = new Map(c.readings.filter(r => !dead.has(r.id)).map(r => [r.place + r.what + r.period, r.value]));
  const need = sites.flatMap(p => (claim.measure === 'rate' ? ['use', 'output'] : [claim.measure]).flatMap(w => [0, 1].map(t => p + w + t))), gone = need.filter(k => !now.has(k));
  const g = (p, w, t) => now.get(p + w + t), pct = () => (sumUp(sites, g, claim.measure, 1) / sumUp(sites, g, claim.measure, 0) - 1) * 100;
  const at = () => { const a = sumUp(sites, g, claim.measure, 0), b = sumUp(sites, g, claim.measure, 1); return a > 0 && Number.isFinite(a) && Number.isFinite(b) ? holds(claim, a, b) : null; };
  if (gone.length > 2) return null;
  const last = gone.at(-1), aim = claim.way === 'same' ? 0 : claim.percent === null ? null : claim.way === 'up' ? claim.percent : -claim.percent;
  let yes = false, no = false;
  for (const x of gone.length > 1 ? GRID : [0]) {
    if (gone.length > 1) now.set(gone[0], x);
    for (const y of !last ? [0] : [...(aim === null ? [] : solve(v => { now.set(last, v); return pct(); }, aim)), ...GRID]) {
      if (last) now.set(last, y);
      const h = at(); if (h === true) yes = true; if (h === false) no = true;
      if (yes && no) return 'unknown';
    }
  }
  return yes ? 'true' : no ? 'wrong' : null;
}
export function makeClaim(c) {
  const measure = pick(['use', 'use', 'rate', 'output']), place = rnd() < 0.5 ? 'all' : pick(c.places).id;
  // Half the headlines borrow a real figure, sometimes for the wrong question.
  const src = { measure: pick([measure, 'rate', 'use']), place: rnd() < 0.5 ? place : pick(c.places).id }, g = (p, w, t) => c.readings.find(r => r.place === p && r.what === w && r.period === t)?.value, cells = (src.place === 'all' ? c.places : c.places.filter(p => p.id === src.place)).map(p => p.id);
  const a = sumUp(cells, g, src.measure, 0), b = sumUp(cells, g, src.measure, 1), pct = Number.isFinite(b / a) ? (b / a - 1) * 100 : int(-60, 60);
  return { measure, place, way: Math.round(pct) < 0 ? 'down' : Math.round(pct) > 0 ? 'up' : 'same', percent: Math.round(pct) === 0 || rnd() < 0.2 ? null : Math.round(Math.abs(pct)), how: rnd() < 0.1 ? 'min' : 'exact' };
}
export const plain = v => v === 'partial' || v === 'extra' ? 'true' : v;

export function run(cases) {
  const score = { ours: [0, 0], cited: [0, 0], count: [0, 0] }, differ = []; let n = 0;
  while (n < cases) {
    const c = makeCase(), claim = makeClaim(c), right = judgeApart(c, claim); if (!right) continue; n++;
    // Stories: most repeat the headline because most copied one another.
    const stories = int(3, 6), agree = Array.from({ length: stories }, () => rnd() < 0.8).filter(Boolean).length;
    const cite = id => c.docs.find(d => d.id === c.readings.find(r => r.id === id).doc).cited;
    const said = {
      ours: plain(check(c, 0, { claims: [claim] }).verdict),
      cited: plain(check({ ...c, readings: c.readings.filter(r => !r.replaces || cite(r.id) >= cite(r.replaces)) }, 0, { claims: [claim] }).verdict),
      count: agree * 2 > stories ? 'true' : 'wrong' };
    for (const k in score) { score[k][0] += said[k] === right; score[k][1] += said[k] === 'true' && right !== 'true'; }
    if (said.ours !== right) differ.push({ right, said: said.ours, claim, readings: c.readings.map(r => [r.id, r.value, r.replaces]) });
  }
  const pc = x => Math.round(x / n * 1000) / 10;
  return { cases: n, ours: pc(score.ours[0]), cited: pc(score.cited[0]), count: pc(score.count[0]), badPrints: { ours: pc(score.ours[1]), cited: pc(score.cited[1]), count: pc(score.count[1]) }, differ };
}
if (process.argv[1]?.endsWith('compare.js')) { const { differ, ...r } = run(20000); console.log(r, differ.length, differ.slice(0, 3).map(d => JSON.stringify(d)).join('\n')); writeFileSync(new URL('../public/results.json', import.meta.url), JSON.stringify(r)); }
