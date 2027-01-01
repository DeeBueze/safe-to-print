// The question bar. The AI works out what a question is asking and nothing else:
// which amount, which place, which period, or which lines. Code then finds the
// answer, so the same question is answered afresh whenever a record arrives.
// A plan has one of these kinds:
//   figures  amounts or changes, worked out here from the records
//   sources  who copied whom
//   safest   what can be printed now
//   missing  what is still needed
//   words    something a report says in words. The AI may phrase it, but only with
//            exact lines to back it up
//   none     the reports do not say
import { check, fmt, gaps, measure, measureName, needs, placeName, rateName, readingsAt, strongest } from './engine.js';
import { hasNumber } from './guard.js';
import { readHeadline } from './reader.js';

const text = (v, n = 300) => typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, n) : '';
const cap = s => s[0].toUpperCase() + s.slice(1);
const join = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`;
const num = v => v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
export const onDesk = (c, step) => c.docs.filter(d => d.at <= step);
const claimOf = x => ({ measure: x.measure, place: x.place, way: x.way, percent: x.percent, amount: null, before: null, after: null, how: x.how || 'exact' });

// What the AI returned, made safe. Anything invented is dropped, and null means
// nothing usable is left, so the word rules take over.
export function cleanAsk(c, step, question, out) {
  const kind = out?.kind;
  if (kind === 'figures') {
    const items = [];
    for (const x of (Array.isArray(out.figures) ? out.figures : []).slice(0, 6)) {
      const places = x?.place === 'each' ? c.places.map(p => p.id) : x?.place === 'all' || c.places.some(p => p.id === x?.place) ? [x.place] : [];
      if (!places.length || !['use', 'output', 'rate'].includes(x.measure)) return null;
      const percent = num(x.percent), says = num(x.says), want = x.want === 'amount' ? 'amount' : 'change';
      // A number that is not in the question was made up.
      if ([percent, says].some(v => v !== null && (v < 0 || !hasNumber(question, v)))) return null;
      const way = want === 'change' && ['down', 'up', 'same'].includes(x.way) ? x.way : null;
      for (const place of places) items.push({ measure: x.measure, place, want, period: [1, 2].includes(num(x.period)) ? num(x.period) - 1 : null, way, percent: way ? percent : null, says: want === 'amount' ? says : null });
    }
    // "How much did it fall?" wants an amount, not a yes.
    if (/^\W*(how|what|which|why|who)\b/i.test(question)) for (const x of items) x.way = x.percent = x.says = null;
    const unique = items.filter((x, i) => items.findIndex(y => JSON.stringify(y) === JSON.stringify(x)) === i).slice(0, 6);
    return unique.length ? { kind, items: unique, rank: ['highest', 'lowest'].includes(out.rank) ? out.rank : null } : null;
  }
  if (kind === 'sources') return { kind, story: c.docs.some(d => d.kind === 'story' && d.id === out.story) ? out.story : null };
  if (kind === 'words') {
    const quotes = (Array.isArray(out.quotes) ? out.quotes : []).map(q => { const d = onDesk(c, step).find(x => x.id === q?.doc), quote = text(q?.quote), i = d && quote.length > 5 ? d.text.toLowerCase().indexOf(quote.toLowerCase()) : -1; return i < 0 ? null : { doc: d.id, quote: d.text.slice(i, i + quote.length) }; }).filter(Boolean).slice(0, 4);
    if (!quotes.length) return { kind: 'none' };
    // Every number in the AI's sentence has to be in the lines it points at.
    const said = text(out.answer, 260), shown = quotes.map(q => q.quote).join(' ');
    const fine = said && [...said.replace(/(\d),(?=\d{3})/g, '$1').matchAll(/(?<!period )\d+(?:\.\d+)?/gi)].every(m => hasNumber(shown, Number(m[0])));
    return { kind, answer: fine ? said : '', quotes, step };
  }
  return ['safest', 'missing', 'none'].includes(kind) ? { kind, step } : null;
}

// Without live AI, a few word rules cover the plainest questions.
export function ruleAsk(c, question) {
  const q = ` ${question.toLowerCase().replace(/[’‘]/g, "'")} `, has = r => r.test(q), story = c.docs.find(d => d.kind === 'story' && new RegExp(`\\b(${d.words})\\b`, 'i').test(q));
  if (has(/\b(missing|still need|do we need|else do we|not know yet)\b/)) return { kind: 'missing' };
  if (has(/\b(what|which|anything).*\b(print|publish|safe)\b/)) return { kind: 'safest' };
  if (has(/\b(who|where|which (story|paper|report))\b.*\b(start\w*|begin|began|come|came|copied|copy|first|from|source|origin\w*)\b/) || has(/\b(how many|one|same) sources?\b/)) return { kind: 'sources', story: story && has(/\b(where|get|got|copy|copied)\b/) ? story.id : null };
  const stated = q.match(/(\d+(?:\.\d+)?) ?(%|per ?cent)/);
  if (stated && has(/\b(true|right|correct|real|accurate|wrong|false|fair)\b/) && readHeadline(c, question).claims.length === 0) { const h = readHeadline(c, c.headline).claims.filter(x => x.percent === Number(stated[1])); if (h.length) return { kind: 'figures', items: h.map(x => ({ ...claimOf(x), want: 'change', period: null, says: null })), rank: null }; }
  const named = c.places.filter(p => new RegExp(`\\b(${p.words})\\b`, 'i').test(q)).map(p => p.id), rate = has(new RegExp(`\\bper (${c.output.words}|${c.output.one})\\b|\\befficien`));
  const m = rate ? 'rate' : has(new RegExp(`\\b(${c.use.words})\\b`)) ? 'use' : has(new RegExp(`\\b(${c.output.words})\\b`)) ? 'output' : null, period = has(/\b(first period|period (1|one)|at first)\b/) ? 0 : has(/\b(second period|last period|period (2|two)|now)\b/) ? 1 : null;
  const item = (place, want, more) => ({ measure: m, place, want, period, way: null, percent: null, says: null, ...more });
  if (m && has(new RegExp(`\\b(which|what|who)\\b.*\\b(${c.placeWord}|${c.placesWord}|used|made|one)\\b.*\\b(more|most|less|least|highest|lowest|fewer)\\b`))) return { kind: 'figures', items: c.places.map(p => item(p.id, 'amount')), rank: has(/\b(less|least|lowest|fewer)\b/) ? 'lowest' : 'highest' };
  const claims = readHeadline(c, question).claims.filter(x => x.way && x.amount === null && x.before === null && x.after === null);
  if (claims.length && has(/^\s*(did|has|have|is|was|does|do|were|are)\b/)) return { kind: 'figures', items: claims.map(x => ({ ...claimOf(x), want: 'change', period: null, says: null })), rank: null };
  if (m && has(/\b(how much|how many|what|compare)\b/)) return { kind: 'figures', items: (named.length ? named : ['all']).map(p => item(p, period === null && has(/\b(change\w*|less|more|fell|rose|drop\w*|cut|sav\w*|by how)\b/) ? 'change' : 'amount')), rank: null };
  return null;
}

// ---------- working out the answer ----------
const unitOf = (c, m) => m === 'rate' ? `${c.use.unit} per ${c.output.one}` : c[m].unit;
function level(c, step, { measure: m, place, period }) {
  const live = readingsAt(c, step), spans = period === null ? [0, 1] : [period], parts = { use: [], output: [] }, used = [], missing = [];
  for (const what of m === 'rate' ? ['use', 'output'] : [m]) for (const p of c.places.filter(p => place === 'all' || p.id === place)) for (const t of spans) {
    const r = live.find(x => x.place === p.id && x.what === what && x.period === t);
    if (r) { used.push(r.id); parts[what].push(r.value); } else missing.push({ place: p.id, what, period: t });
  }
  const sum = a => a.reduce((x, y) => x + y, 0), list = (a, unit) => a.length > 1 ? `${a.map(fmt).join(' + ')} = ${fmt(sum(a))} ${unit}` : `${fmt(a[0])} ${unit}`, ok = !missing.length && (m !== 'rate' || sum(parts.output) > 0);
  if (!ok) return { ok, used, missing };
  const value = m === 'rate' ? sum(parts.use) / sum(parts.output) : sum(parts[m]);
  return { ok, used, missing, value, sum: m === 'rate' ? `${list(parts.use, c.use.unit)}, shared over ${list(parts.output, c.output.unit)}, is ${fmt(value)} ${unitOf(c, m)}.` : parts[m].length > 1 ? `${list(parts[m], c[m].unit)}.` : '' };
}
const when = t => t === null ? 'over the two periods' : `in period ${t + 1}`;
const did = (c, m) => m === 'output' ? c.output.count ? 'delivered' : 'made' : c.use.made ? 'produced' : 'used';
const amountLine = (c, x, v) => `${cap(placeName(c, x.place))} ${did(c, x.measure)} ${fmt(v)} ${x.measure === 'output' ? c.output.count ? c.output.unit : `${c.output.unit} of ${c.output.noun}` : `${c.use.unit} of ${c.use.noun}${x.measure === 'rate' ? ` per ${c.output.per || c.output.one}` : ''}`} ${when(x.period)}.`;
const notYet = (c, x, missing) => `The records do not show ${x.measure === 'rate' ? rateName(c) : measureName(c, x.measure)} for ${placeName(c, x.place)}${x.want === 'amount' && x.period !== null ? ` ${when(x.period)}` : ''} yet. You still need ${join(gaps(c, missing))}.`;

// The sentence inside a report that holds a number, so it can be marked.
const shown = v => v.toLocaleString('en-GB');
function linesFor(c, step, ids) {
  const docs = new Map();
  for (const r of c.readings.filter(x => ids.includes(x.id))) docs.set(r.doc, [...(docs.get(r.doc) || []), shown(r.value)]);
  return [...docs].map(([id, marks]) => { const d = c.docs.find(x => x.id === id), fix = c.readings.find(r => r.doc === id && ids.includes(r.id) && r.replaces), stale = c.readings.some(r => r.at <= step && r.replaces && c.readings.find(o => o.id === r.replaces).doc === id);
    return { doc: id, name: d.name, text: d.text, marks, note: fix ? 'This correction replaces the older figure.' : stale ? 'Part of this file has been replaced, so only the marked figure is used.' : '' }; });
}

function figures(c, step, { items, rank }) {
  const text = [], sums = [], ids = [], got = []; let lead = '', gap = false;
  for (const x of items) {
    if (x.want === 'amount') {
      const r = level(c, step, x); ids.push(...r.used);
      if (!r.ok) { gap = true; text.push(notYet(c, x, r.missing)); continue; }
      got.push({ x, v: r.value });
      if (x.says !== null && items.length === 1) lead = Math.abs(x.says - r.value) < 0.5 * 10 ** -(String(x.says).split('.')[1] || '').length + 1e-9 ? 'Yes.' : 'No.';
      text.push(amountLine(c, x, r.value)); if (r.sum) sums.push(r.sum);
    } else {
      const claim = claimOf(x), r = check(c, step, { claims: [claim] }), m = measure(c, step, x), part = r.parts[0]; ids.push(...m.used);
      if (!m.ok) gap = true; else got.push({ x, v: m.change });
      // A plain yes can still mislead, so the other half is said as well.
      if (x.way && items.length === 1) lead = { true: 'Yes.', partial: 'Yes, but that is only part of it.', wrong: 'No.' }[r.verdict] || 'Not known yet.';
      text.push(m.ok || r.verdict !== 'unknown' ? part.why : x.way ? part.why : notYet(c, x, m.missing));
      if (items.length === 1) text.push(...r.notes.map(n => n.text));
      if (m.ok && x.measure !== 'rate' && x.place === 'all' && c.places.length > 1) for (const t of [0, 1]) sums.push(`Period ${t + 1}: ${level(c, step, { ...x, period: t }).sum}`);
      if (m.ok && x.measure === 'rate') for (const t of [0, 1]) sums.push(`Period ${t + 1}: ${level(c, step, { ...x, period: t }).sum}`);
    }
  }
  if (rank && got.length > 1 && got.every(g => g.x.measure === got[0].x.measure && g.x.want === got[0].x.want)) {
    const by = [...got].sort((a, b) => rank === 'highest' ? b.v - a.v : a.v - b.v), [a, b] = by, change = a.x.want === 'change';
    lead = gap ? 'Not every figure is in yet.' : Math.abs(a.v - b.v) < 1e-9 ? 'They are the same.' : `${cap(placeName(c, a.x.place))}${change ? '.' : `, by ${fmt(Math.abs(a.v - b.v))} ${unitOf(c, a.x.measure)}.`}`;
  }
  if (!lead && gap && !got.length) lead = 'Not known yet.';
  return { lead, text: [...new Set(text)], sums: [...new Set(sums)], lines: linesFor(c, step, ids) };
}

function sources(c, step, { story }, links) {
  const name = id => c.docs.find(d => d.id === id)?.name || c.origins.find(o => o.id === id)?.name, the = id => `“${name(id)}”`;
  const stories = onDesk(c, step).filter(d => d.kind === 'story'), chain = id => { const path = [id]; while (links[path.at(-1)] && !path.includes(links[path.at(-1)])) path.push(links[path.at(-1)]); return path; };
  const words = id => { const d = c.docs.find(x => x.id === id), from = [...c.docs, ...c.origins].find(x => x.id === links[id]), line = from?.words && d.text.split(/(?<=[.!?])\s+/).find(s => new RegExp(`\\b(${from.words})\\b`, 'i').test(s)); return { doc: id, name: d.name, text: d.text, marks: line ? [line] : [], note: links[id] ? '' : 'It does not say where it got the number.' }; };
  if (story) { const path = chain(story); return { lead: path.length > 1 ? `From ${the(path[1])}.` : 'It does not say.', text: path.length > 2 ? [`Followed back step by step: ${path.map(name).join(', then ')}.`] : [], sums: [], lines: path.filter(id => stories.some(d => d.id === id)).map(words) }; }
  const ends = [...new Set(stories.map(d => chain(d.id).at(-1)))], root = ends.length === 1 ? ends[0] : null, first = stories.filter(d => links[d.id] === root);
  return { lead: root ? `It all starts at one place: ${name(root)}.` : `There are ${ends.length} starting points: ${join(ends.map(name))}.`, text: [root && first.length ? `${join(first.map(d => the(d.id)))} took the number from there. The other ${stories.length - first.length} copied it, directly or through each other.` : '', 'Copies are not extra proof.'].filter(Boolean), sums: [], lines: stories.map(d => words(d.id)) };
}

// stale is true when the clock has moved and only the AI could answer again.
export function answer(c, step, plan, links) {
  if (!plan) return { lead: 'I could not work out that question.', text: [`Try asking about ${c.use.noun}, ${c.output.noun}, where the number came from, or what you can print.`], sums: [], lines: [], by: 'rules' };
  if (plan.kind === 'figures') return { ...figures(c, step, plan), by: 'code' };
  if (plan.kind === 'sources') return { ...sources(c, step, plan, links), by: 'code' };
  if (plan.kind === 'safest') { const b = strongest(c, step); return b.text ? { lead: b.text, text: b.rests, sums: [], lines: linesFor(c, step, b.used), by: 'code' } : { lead: 'Nothing yet.', text: ['The records do not support any headline yet.'], sums: [], lines: [], by: 'code' }; }
  if (plan.kind === 'missing') { const n = needs(c, step); return { lead: n.length ? '' : 'Nothing.', text: n.length ? n.map(x => `You still need ${x.what}. That would show ${x.unlocks}.`) : ['You have every record for both periods.'], sums: [], lines: [], by: 'code' }; }
  const stale = plan.step !== undefined && plan.step !== step;
  if (plan.kind === 'none') return { lead: 'The reports on this desk do not say.', text: [`They are about ${c.use.noun}, ${c.output.noun} and where each story got its number.`], sums: [], lines: [], by: 'ai', stale };
  // The AI's sentence may repeat a claim the records do not support. Say so beside it.
  const r = plan.answer ? check(c, step, readHeadline(c, plan.answer)) : null, off = r?.parts.filter(p => p.verdict !== 'true') || [];
  return { lead: plan.answer || 'These lines are the closest I found.', text: off.map(p => `What the records show: ${p.why}`).slice(0, 2), sums: [], lines: plan.quotes.map(q => { const d = c.docs.find(x => x.id === q.doc); return { doc: d.id, name: d.name, text: d.text, marks: [q.quote], note: d.kind === 'story' ? 'This is a news story, not an original record.' : '' }; }).filter((l, i, a) => { const k = a.findIndex(x => x.doc === l.doc); if (k < i) a[k].marks.push(...l.marks); return k === i; }), by: 'ai', stale };
}
