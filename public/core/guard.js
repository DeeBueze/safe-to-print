// Everything the AI returns passes through here before it is used.
import { check } from './engine.js';
import { loose, readHeadline } from './reader.js';

const text = (v, n = 200) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const n = v => v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
const plain = s => String(s).replaceAll(',', '').toLowerCase();
const WORDS = { 5: /\btwentieth|\bfive\b/, 10: /\btenth\b|\bten\b/, 20: /\bfifth\b|\btwenty\b/, 40: /\btwo[- ]fifths\b|\bforty\b/, 67: /\btwo[- ]thirds\b/, 50: /\bhal(f|v)/, 100: /\bdoubl/, 25: /\bquarter\b/, 33: /\bthird\b/, 75: /\bthree[- ]quarters\b/, 200: /\btripl/ };
export const hasNumber = (t, v) => new RegExp(`(^|[^\\d.])${String(v).replace('.', '\\.')}(?![\\d]|\\.\\d)`).test(plain(t)) || !!WORDS[Math.round(v)]?.test(plain(t));

// A headline the AI turned into claims. A number that is not in the headline, or a
// place that does not exist, means the AI misread it, and the word rules take over.
export function cleanReading(c, headline, out) {
  if (!Array.isArray(out?.claims)) return null;
  const claims = [];
  for (const x of out.claims.slice(0, 6)) {
    if (!x) return null;
    const places = x.place === 'each' ? c.places.map(p => p.id) : x.place === 'all' || c.places.some(p => p.id === x.place) ? [x.place] : [];
    if (!places.length || !['use', 'output', 'rate'].includes(x.measure)) return null;
    const percent = n(x.percent), amount = n(x.amount), before = n(x.before), after = n(x.after), way = ['down', 'up', 'same'].includes(x.way) ? x.way : null;
    if ([percent, amount, before, after].some(v => v !== null && (v < 0 || !hasNumber(headline, v)))) return null;
    if (percent !== null && !way) return null;
    if (!way && amount === null && before === null && after === null) continue;
    for (const place of places) claims.push({ quote: text(x.quote) || headline, measure: x.measure, place, way, percent, amount, before, after, how: ['about', 'min', 'max', 'over', 'under'].includes(x.how) ? x.how : 'exact', ...(x.negated === true && { not: true }), ...(x.place_assumed === true && place === 'all' && { assumed: true }) });
  }
  const other = (Array.isArray(out.other) ? out.other : []).map(o => ({ quote: text(o?.quote), why: text(o?.why) || 'The records do not cover this.' })).filter(o => o.quote && headline.toLowerCase().includes(o.quote.toLowerCase())).slice(0, 4);
  // Nor may it drop a percentage without saying why.
  for (const m of headline.matchAll(/(\d+(?:\.\d+)?)\s*(%|per ?cent)/gi)) if (!claims.some(x => x.percent === Number(m[1])) && !other.some(o => o.quote.includes(m[1]))) return null;
  // Phrases the word rules know the records cannot show are always flagged.
  for (const o of [...readHeadline(c, headline).other.filter(o => !o.soft && !/^[\d,.]+$/.test(o.quote)), ...loose(headline, claims)]) if (!other.some(x => o.quote.toLowerCase().includes(x.quote.toLowerCase()) || x.quote.toLowerCase().includes(o.quote.toLowerCase()))) other.push(o);
  return { claims, other };
}

// Where each story got its number. Links to unknown places are dropped.
export function cleanStories(c, out) {
  const stories = c.docs.filter(d => d.kind === 'story'), ids = new Set([...stories.map(d => d.id), ...c.origins.map(o => o.id)]), links = {}, small = {};
  for (const d of stories) {
    const s = (Array.isArray(out?.stories) ? out.stories : []).find(x => x.id === d.id), from = s?.based_on;
    // The words it points to must really be in the story.
    const shown = text(s?.quote, 300) && d.text.toLowerCase().includes(text(s.quote, 300).toLowerCase());
    links[d.id] = from !== d.id && ids.has(from) && shown ? from : null;
    const f = s?.fine_print;
    if (f && ['use', 'rate', 'output'].includes(f.measure) && (f.place === 'all' || c.places.some(p => p.id === f.place)) && c.origins.some(o => o.id === links[d.id])) small[d.id] = { measure: f.measure, place: f.place };
  }
  return Object.values(links).some(Boolean) ? { links, small } : null;
}

// Headlines the AI wrote. Each is read again by the word rules, not by the AI that
// wrote it, and is shown only if the records back every part of it.
export function keepSafe(c, step, lines) {
  const seen = new Set();
  return (Array.isArray(lines) ? lines : []).map(l => text(l, 160)).filter(l => {
    if (!l || seen.has(l.toLowerCase())) return false; seen.add(l.toLowerCase());
    const r = readHeadline(c, l);
    return r.claims.length && check(c, step, r).verdict === 'true';
  });
}

// The small description of a case that the AI is given.
export const frame = c => ({ company: c.company, place_word: c.placeWord, places: c.places.map(p => ({ id: p.id, name: p.name })), use: { noun: c.use.noun, unit: c.use.unit }, output: { noun: c.output.noun, unit: c.output.unit } });
