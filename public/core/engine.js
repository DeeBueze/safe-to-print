// All the arithmetic and every verdict. No AI in this file.
//
// A claim is a question plus an answer:
//   measure: 'use' (total water) | 'output' (total cloth) | 'rate' (water per metre)
//   place:   a place id, or 'all'
//   way:     'down' | 'up' | 'same' | null, with percent, amount (a difference in
//            units), before and after (the amount in each period) if stated
// Two claims with the same percentage can be different questions. Keeping the
// question attached to the number is what this project is about.
// Map.groupBy, for browsers and Node versions that lack it.
export const groupBy = (list, key) => list.reduce((m, x) => { const k = key(x); m.has(k) ? m.get(k).push(x) : m.set(k, [x]); return m; }, new Map());
export const fmt = n => (Math.round(n * 100) / 100).toLocaleString('en-GB');
const pctText = p => `${fmt(Math.round(Math.abs(p) * 10) / 10)}%`;
const CELLS = { use: ['use'], output: ['output'], rate: ['use', 'output'] };
const near = (a, b) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));

// The readings that count at this step. A corrected reading drops out because it
// was replaced, however many people still cite it.
export function readingsAt(c, step) {
  const here = c.readings.filter(r => r.at <= step), dead = new Set(here.map(r => r.replaces).filter(Boolean));
  return here.filter(r => !dead.has(r.id));
}

export function scope(c, place) { return place === 'all' ? c.places : c.places.filter(p => p.id === place); }
// "both mills" claims something about every place, so the list must be complete.
export const allName = c => c.places.length === 1 ? placeName(c, c.places[0].id) : c.places.length === 2 ? `both ${c.placesWord}` : `all ${c.places.length} ${c.placesWord}`;
export const placeName = (c, id) => id === 'all' ? allName(c) : `${c.id === 'own' ? '' : 'the '}${c.places.find(p => p.id === id).name}`;
export const rateName = c => `${c.use.noun} per ${c.output.per || c.output.one}`;
export const measureName = (c, m) => m === 'rate' ? rateName(c) : m === 'use' ? `total ${c.use.noun}` : `total ${c.output.noun}`;

// What the records say about one question. missing lists the empty cells.
export function measure(c, step, { measure: m, place }) {
  const live = readingsAt(c, step), used = [], missing = [], sum = { use: [0, 0], output: [0, 0] }, gap = { use: [0, 0], output: [0, 0] };
  for (const p of scope(c, place)) for (const what of CELLS[m]) for (const period of [0, 1]) {
    const r = live.find(x => x.place === p.id && x.what === what && x.period === period);
    if (r) { used.push(r.id); sum[what][period] += r.value; } else { missing.push({ place: p.id, what, period }); gap[what][period]++; }
  }
  if (c.open && place === 'all') missing.push({ place: null });
  const levels = m === 'rate' ? [0, 1].map(i => sum.use[i] / sum.output[i]) : sum[m];
  const ok = !missing.length && levels.every(Number.isFinite) && levels[0] !== 0;
  return { ok, used, missing, levels: ok ? levels : null, known: sum, gap, change: ok ? (levels[1] - levels[0]) / levels[0] * 100 : null, zero: !missing.length && !ok };
}
const wayOf = change => Math.abs(change) < 1e-9 ? 'same' : change < 0 ? 'down' : 'up';

// Does a stated number fit the real one, at the precision the writer chose?
function fits(stated, real, how) {
  const places = (String(stated).split('.')[1] || '').length, slack = 0.5 * 10 ** -places + 1e-9;
  if (how === 'about') return Math.abs(real - stated) <= Math.max(slack, stated * 0.1);
  if (how === 'min') return real >= stated - 1e-9;
  if (how === 'max') return real <= stated + 1e-9;
  if (how === 'over') return real > stated + 1e-9;
  if (how === 'under') return real < stated - 1e-9;
  return Math.abs(real - stated) <= slack;
}

// The lowest and highest change still possible, whatever the missing readings say,
// compared with the changes the claim would allow. Returns 'wrong' if they never
// meet, 'true' if every possible change fits, and null if it could go either way.
function settled({ known, gap, missing }, { measure: m, way, percent = null, amount = null, before = null, after = null, how }) {
  if (!way || amount !== null || before !== null || after !== null || missing.some(x => !x.place)) return null;
  const low = (w, t) => known[w][t], high = (w, t) => gap[w][t] ? Infinity : known[w][t];
  const range = t => m === 'rate' ? [low('use', t) / high('output', t), high('use', t) / low('output', t)] : [low(m, t), high(m, t)];
  const [a0, a1] = range(0), [b0, b1] = range(1), lo = a1 > 0 ? b0 / a1 * 100 - 100 : NaN, hi = a0 > 0 ? b1 / a0 * 100 - 100 : Infinity;
  if (Number.isNaN(lo) || Number.isNaN(hi)) return null;
  const e = 1e-9;
  if (way === 'same') return lo > e || hi < -e ? 'wrong' : null;
  const [near0, far] = way === 'up' ? [lo, hi] : [-hi, -lo]; // distances in the claimed direction
  if (far <= e) return 'wrong';
  if (percent === null) return near0 > e ? 'true' : null;
  const slack = 0.5 * 10 ** -(String(percent).split('.')[1] || '').length + e, wide = Math.max(slack, percent * 0.1);
  const [from, to] = how === 'min' || how === 'over' ? [percent - e, Infinity] : how === 'max' || how === 'under' ? [0, percent + e] : how === 'about' ? [percent - wide, percent + wide] : [percent - slack, percent + slack];
  if (far < from || near0 > to) return 'wrong';
  return near0 > e && near0 >= from && far <= to ? 'true' : null;
}

const moved = (c, place, m, r) => {
  const unit = m === 'rate' ? `${c.use.unit} per ${c.output.one}` : c[m].unit, w = wayOf(r.change);
  const name = `${measureName(c, m)[0].toUpperCase()}${measureName(c, m).slice(1)} at ${placeName(c, place)}`;
  return w === 'same' ? `${name} did not change: ${fmt(r.levels[0])} ${unit} in both periods.` : `${name} went ${w} ${pctText(r.change)}, from ${fmt(r.levels[0])} to ${fmt(r.levels[1])} ${unit}.`;
};
export const cellName = (c, x) => !x.place ? `a full list of ${c.company}'s ${c.placesWord}` : `${c.places.find(p => p.id === x.place).name} ${c[x.what].noun} (period ${x.period + 1})`;
// "West mill water, both periods" reads better than two lines.
export function gaps(c, missing) {
  const by = groupBy(missing, x => x.place ? `${x.place}|${x.what}` : '');
  return [...by].map(([k, list]) => !k ? cellName(c, list[0]) : list.length === 2 ? `${c[list[0].what].noun} figures for ${placeName(c, list[0].place)}` : cellName(c, list[0]));
}
const join = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`;

// One claim against the records: 'true', 'wrong' or 'unknown', with the reason.
export function judge(c, step, claim) {
  const r = measure(c, step, claim), { measure: m, place, way, percent = null, amount = null, before = null, after = null, how = 'exact' } = claim;
  const out = (verdict, why) => ({ claim, verdict, why, used: r.used, missing: r.missing, change: r.change });
  const flip = v => claim.not ? { true: 'wrong', wrong: 'true' }[v] || v : v;
  if (r.zero) return out('unknown', 'The first reading is zero, so there is no percentage to work out.');
  if (!r.ok) {
    const need = join(gaps(c, r.missing));
    // Missing readings cannot be less than zero. That alone can settle some claims.
    const sure = settled(r, claim);
    if (sure) return out(flip(sure), `Even without ${need}, the known readings already ${flip(sure) === 'true' ? 'prove this' : 'rule this out'}.`);
    const delta = r.known[m === 'rate' ? 'use' : m], d = delta[1] - delta[0];
    const places = new Set(r.missing.map(x => x.place)), whole = m !== 'rate' && !c.open && places.size === 1 && r.missing.length === 2 && r.used.length;
    const hint = whole && way === 'down' && d >= 0 ? ` The rest ${c.use.made && m === 'use' ? 'produced' : m === 'use' ? 'used' : 'made'} ${d ? `${fmt(d)} ${c[m].unit} more` : 'the same as before'}, so ${placeName(c, [...places][0])} would have to be down by more than ${fmt(d)} ${c[m].unit} for the total to fall.` : '';
    return out('unknown', `The records do not show this yet. You still need ${need}.${hint}`);
  }
  const real = moved(c, place, m, r), w = wayOf(r.change);
  if ([before, after].some((v, t) => v !== null && !near(r.levels[t], v) && !fits(v, r.levels[t], how === 'about' ? how : 'exact'))) return out(flip('wrong'), real);
  if (way && way !== w) return out(flip('wrong'), real);
  if (percent !== null && !fits(percent, Math.abs(r.change), how)) {
    const target = r.levels[0] * (1 + (way === 'up' ? 1 : -1) * percent / 100);
    const unit = m === 'rate' ? `${c.use.unit} per ${c.output.one}` : c[m].unit;
    return out(flip('wrong'), `${real}${target >= 0 ? ` For ${percent}%, period 2 would have to be ${fmt(target)} ${unit}.` : ''}`);
  }
  if (amount !== null && !fits(amount, Math.abs(r.levels[1] - r.levels[0]), how)) return out(flip('wrong'), real);
  return out(flip('true'), real);
}

// A true claim can still mislead. These are the facts a fair headline would add.
function leftOut(c, step, claims) {
  const notes = [], said = (m, place) => claims.some(x => x.measure === m && x.place === place);
  for (const { measure: m, place, way: said1, percent, how } of claims) {
    const r0 = measure(c, step, { measure: m, place }), way = said1 || (r0.ok ? wayOf(r0.change) : null);
    // "Up to 40%" is true of 5%, but nobody reads it that way.
    if (r0.ok && percent && ((['max', 'under'].includes(how) && Math.abs(r0.change) < percent / 2) || (['min', 'over'].includes(how) && Math.abs(r0.change) > percent * 2))) notes.push({ text: moved(c, place, m, r0) });
    const other = m === 'rate' ? 'use' : m === 'use' ? 'rate' : null;
    const check = (m2, p2) => {
      if (said(m2, p2)) return;
      const r = measure(c, step, { measure: m2, place: p2 }); if (!r.ok) return;
      const w = wayOf(r.change);
      if (way && way !== 'same' && w !== way) notes.push({ measure: m2, place: p2, text: moved(c, p2, m2, r) });
    };
    if (other) check(other, place);
    if (place !== 'all' && c.places.length > 1) check(m, 'all');
  }
  return notes.filter((n, i) => notes.findIndex(x => x.text === n.text) === i);
}

// A whole headline. It is only as good as its weakest claim.
export function check(c, step, { claims, other = [] }) {
  const parts = claims.map(x => judge(c, step, x)), has = v => parts.some(p => p.verdict === v);
  const notes = parts.length && !has('wrong') && !has('unknown') ? leftOut(c, step, claims.filter(x => !x.not)) : [];
  const verdict = !parts.length ? other.length ? 'extra' : 'unread' : has('wrong') ? 'wrong' : has('unknown') ? 'unknown' : notes.length ? 'partial' : other.length ? 'extra' : 'true';
  return { verdict, parts, notes, other, used: [...new Set(parts.flatMap(p => p.used))], missing: parts.flatMap(p => p.missing) };
}

// The same headline at every step, and what changed in between.
export function history(c, reading) {
  let last = null;
  return c.steps.map(s => {
    const r = check(c, s.at, reading), swapped = c.readings.filter(x => x.at === s.at && x.replaces && last?.used.includes(x.replaces));
    const out = { at: s.at, name: s.name, verdict: r.verdict, fix: last && last.verdict !== r.verdict && swapped.length ? swapped.map(x => { const old = c.readings.find(o => o.id === x.replaces); return `${c.places.find(p => p.id === x.place).name} corrected ${fmt(old.value)} to ${fmt(x.value)} ${c[x.what].unit}.`; }).join(' ') : '' };
    last = r; return out;
  });
}

// ---------- the strongest line that can be printed ----------
const change = (c, m, r) => {
  const w = wayOf(r.change), than = w === 'down' ? (m === 'output' && c.output.count ? 'fewer' : 'less') : 'more';
  return w === 'same' ? 'the same amount of' : `${pctText(r.change)} ${than}`;
};
const claimOf = (m, place, r) => ({ measure: m, place, way: wayOf(r.change), percent: wayOf(r.change) === 'same' ? null : Math.round(Math.abs(r.change) * 10) / 10, how: 'exact' });
const verb = c => c.use.made ? 'produced' : 'used';

export function strongest(c, step) {
  const at = (m, place) => measure(c, step, { measure: m, place });
  const say = (place, subject) => {
    const use = at('use', place), rate = at('rate', place), claims = [];
    if (use.ok && rate.ok && wayOf(use.change) !== wayOf(rate.change)) {
      claims.push(claimOf('rate', place, rate), claimOf('use', place, use));
      return { claims, used: rate.used, text: `${subject} ${verb(c)} ${change(c, 'rate', rate)} ${rateName(c)}, but ${wayOf(use.change) === 'same' ? `the same amount of ${c.use.noun}` : `${change(c, 'use', use)} ${c.use.noun}`} in total.` };
    }
    if (use.ok) { claims.push(claimOf('use', place, use)); return { claims, used: use.used, text: `${subject} ${verb(c)} ${change(c, 'use', use)} ${c.use.noun} in total${place === 'all' ? ` across ${allName(c)}` : ''}.` }; }
    if (rate.ok) { claims.push(claimOf('rate', place, rate)); return { claims, used: rate.used, text: `${subject} ${verb(c)} ${change(c, 'rate', rate)} ${rateName(c)}.` }; }
    return null;
  };
  const best = (c.open ? null : say('all', c.company)) || null;
  const each = c.places.map(p => say(p.id, `${c.company}'s ${p.name}`)).filter(Boolean), lines = best ? [best, ...(c.places.length > 1 ? each : [])] : each;
  const [top] = lines;
  if (!top) return { text: '', claims: [], used: [], rests: [], need: needs(c, step), also: [] };
  return { ...top, rests: top.claims.map(x => moved(c, x.place, x.measure, at(x.measure, x.place))), need: needs(c, step), also: lines.slice(1).map(l => l.text) };
}

// What is missing, and what each piece would let the paper say.
export function needs(c, step) {
  const out = [], use = measure(c, step, { measure: 'use', place: 'all' }), rate = measure(c, step, { measure: 'rate', place: 'all' });
  if (!use.ok && use.missing.length) out.push({ what: join(gaps(c, use.missing)), unlocks: `whether ${c.company}'s total ${c.use.noun} went up or down` });
  const extra = rate.missing.filter(x => x.place && x.what === 'output');
  if (extra.length) out.push({ what: join(gaps(c, extra)), unlocks: `${rateName(c)} for the whole company` });
  return out;
}

// ---------- where the stories got it ----------
// links: { storyId: originId, storyId or null }. Follows each story back to where
// its number began. A story that does not say is never counted as new evidence.
export function origins(c, links) {
  const stories = c.docs.filter(d => d.kind === 'story'), known = new Set([...stories.map(d => d.id), ...c.origins.map(o => o.id)]);
  const root = id => { const seen = new Set(); while (links[id] && known.has(links[id]) && !seen.has(id)) { seen.add(id); id = links[id]; } return seen.has(id) ? null : id; };
  const roots = Object.fromEntries(stories.map(d => [d.id, root(d.id)]));
  const traced = [...new Set(Object.values(roots).filter(r => c.origins.some(o => o.id === r)))];
  return { roots, traced, unclear: stories.filter(d => !traced.includes(roots[d.id])).map(d => d.id), total: stories.length };
}

// What an outside check covers, and how much of the headline that touches.
export function covers(c, doc, claims) {
  const { place, what } = doc.confirms, ids = readingsAt(c, doc.at).filter(r => r.place === place && r.what === what).map(r => r.id);
  const need = [...new Set(claims.flatMap(x => scope(c, x.place).flatMap(p => CELLS[x.measure].map(w => `${p.id}|${w}`))))];
  return { ids, touches: need.filter(k => k === `${place}|${what}`).length, of: need.length, useTouched: what === 'use' };
}
