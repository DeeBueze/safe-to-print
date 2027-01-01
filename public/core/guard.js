// Everything the AI returns passes through here before it is used.
import { check, groupBy } from './engine.js';
import { loose, readHeadline } from './reader.js';

const text = (v, n = 200) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const n = v => v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
const plain = s => String(s).replaceAll(',', '').toLowerCase();
const WORDS = { 5: /\btwentieth|\bfive\b/, 10: /\btenth\b|\bten\b/, 20: /\bfifth\b|\btwenty\b/, 40: /\btwo[- ]fifths\b|\bforty\b/, 67: /\btwo[- ]thirds\b/, 50: /\bhal(f|v)/, 100: /\bdoubl/, 25: /\bquarter\b/, 33: /\bthird\b/, 75: /\bthree[- ]quarters\b/, 200: /\btripl/ };
const hasNumber = (t, v) => new RegExp(`(^|[^\\d.])${String(v).replace('.', '\\.')}(?![\\d]|\\.\\d)`).test(plain(t)) || !!WORDS[Math.round(v)]?.test(plain(t));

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

// ---------- a case built from pasted text ----------
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const slug = (s, i) => `${s.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 12) || 'p'}${i}`;
// sources: [{ name, text, kind }]. The person says which are original records. Only
// those can supply readings, and every reading must be quoted from its source.
export function buildCase(headline, sources, out) {
  const fail = m => { throw new Error(m); };
  const places = (Array.isArray(out?.places) ? out.places : []).map(p => text(p, 40)).filter(Boolean).slice(0, 5).map((name, i) => ({ id: slug(name, i), name, words: esc(name) }));
  if (!places.length) fail('I could not find which places the records describe.');
  const words = (list, noun) => [...new Set([noun, ...(Array.isArray(list) ? list : [])].map(w => text(w, 30)).filter(Boolean))].map(esc).join('|');
  const use = { noun: text(out.use?.noun, 30) || 'the amount', unit: text(out.use?.unit, 20) || 'units' }; use.words = words(out.use?.synonyms, use.noun); use.made = out.use?.is_produced === true;
  const output = { noun: text(out.output?.noun, 30) || 'output', unit: text(out.output?.unit, 20) || 'units', one: text(out.output?.one, 20) || 'unit' }; output.words = words(out.output?.synonyms, output.noun);
  const docs = sources.map((s, i) => ({ id: `s${i + 1}`, name: s.name, words: esc(s.name), text: s.text, kind: s.kind === 'record' ? 'record' : 'story', at: 0 }));
  const readings = [], dropped = [], clashes = [];
  (Array.isArray(out.readings) ? out.readings : []).slice(0, 60).forEach((r, i) => {
    const doc = docs.find(d => d.id === r.source), place = places.find(p => p.name.toLowerCase() === text(r.place, 40).toLowerCase()), value = n(r.value), quote = text(r.quote, 300);
    const good = doc?.kind === 'record' && place && ['use', 'output'].includes(r.what) && [1, 2].includes(Number(r.period)) && value !== null && value >= 0 && quote && doc.text.includes(quote) && hasNumber(quote, value);
    if (good) readings.push({ id: `r${i}`, place: place.id, what: r.what, period: r.period - 1, value, doc: doc.id, at: 0, fix: r.is_correction === true });
    else if (doc?.kind === 'record') dropped.push(`${value ?? '?'} (${doc.name})`);
  });
  // Two records for one box: a stated correction wins. Otherwise neither is used.
  const keep = [];
  for (const [, g] of groupBy(readings, r => `${r.place}|${r.what}|${r.period}`)) {
    const values = new Set(g.map(r => r.value)), fixes = g.filter(r => r.fix);
    if (values.size === 1) keep.push(g[0]);
    else if (new Set(fixes.map(r => r.value)).size === 1) { const old = g.filter(r => !r.fix); keep.push(old[0], { ...fixes[0], replaces: old[0].id }); }
    else clashes.push(`${places.find(p => p.id === g[0].place).name}, ${g[0].what === 'use' ? use.noun : output.noun}, period ${g[0].period + 1}: ${[...values].join(' or ')}`);
  }
  if (!keep.length) fail('I found no figures in the original records. Mark at least one source as an original record and include its numbers for two periods.');
  const origins = (Array.isArray(out.origins) ? out.origins : []).map((o, i) => ({ id: `o${i + 1}`, name: text(o, 60) })).filter(o => o.name).slice(0, 6).map(o => ({ ...o, words: esc(o.name) }));
  const c = { id: 'own', company: text(out.company, 40) || 'The company', placeWord: text(out.place_word, 20) || 'site', placesWord: text(out.places_word, 20) || 'sites', length: 'the two periods in your records', open: out.places_complete !== true, places, use, output, headline,
    steps: [{ at: 0, name: 'Now', title: 'Your story', news: 'Checked against the records you pasted.' }], readings: keep, docs, origins, tries: [headline], warnings: [
      ...clashes.map(x => `Two records disagree, so neither is used. ${x}.`), ...docs.filter(d => d.kind === 'record' && /\d/.test(d.text) && !readings.some(r => r.doc === d.id)).map(d => `I did not use any figure from “${d.name}”. Check whether it matters.`), ...(dropped.length ? [`Left out because I could not match them to a place, a period and a quote: ${dropped.slice(0, 5).join(', ')}.`] : [])] };
  const back = new Map([...docs.map(d => [d.id, d.id]), ...origins.map(o => [o.name.toLowerCase(), o.id])]);
  c.trace = cleanStories(c, { stories: (Array.isArray(out.stories) ? out.stories : []).map(s => ({ ...s, based_on: back.get(String(s.based_on).toLowerCase()) })) }) || { links: {}, small: {} };
  return c;
}
// The small description of a case that the AI is given.
export const frame = c => ({ company: c.company, place_word: c.placeWord, places: c.places.map(p => ({ id: p.id, name: p.name })), use: { noun: c.use.noun, unit: c.use.unit }, output: { noun: c.output.noun, unit: c.output.unit } });
