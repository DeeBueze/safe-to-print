// The stand-in reader: word rules that turn a headline into claims. Used when no
// live AI answers, and always used as a second opinion on headlines the AI writes.
const NUMBER = String.raw`(\d+(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)`;
const num = s => Number(String(s).replaceAll(',', ''));
const DOWN = /\b(cut|cuts|cutting|less|fewer|fell|falls?|falling|drop(s|ped)?|reduc(e|es|ed|ing|tion)|lower(ed|s)?|down|decreas\w*|sav(e|es|ed|ing)|slash\w*|shr[aiu]nk|halv(e|ed|es)|trim(s|med)?|tumbl\w*|plung\w*|sink\w*|sank|dip(s|ped)?|slid\w*|shrinks|smaller|eas(es|ed))\b/i;
const UP = /\b(more|rose|rises?|rising|up|increas\w*|grew|grows?|higher|climb\w*|jump\w*|rais(e|es|ed)|doubl(e|ed|es)|soar\w*|surg\w*|twice|tripl\w*|swell\w*|extra|bigger)\b/i;
const SAME = /\b(the same|unchanged|flat|no change|did not change|didn't change|steady)\b/i;
const NOT = /\b(not|never|no (drop|fall|cut|rise|increase|reduction|saving)|hardly|didn't|did not|hasn't|has not|no longer|failed to)\b/i;
// Words that claim something the records do not hold.
const BEYOND = [
  [/\b(thanks to|because of|because|due to|driven by|as a result of)\b.*/i, 'The records show amounts, not causes.'],
  [/\b((this|last|a|per|every|each) (year|month|week|quarter)|annual(ly)?|yearly|since (19|20)\d\d)\b/i, 'The records cover two periods only.'],
  [/\b(will|plans? to|aims? to|set to|by 20\d\d)\b.*/i, 'The records cannot show the future.'],
  [/\b(sav(es?|ed|ing) (the )?(rivers?|planet|climate|world))\b/i, 'The records do not measure this.'],
  [/\b(world'?s? (first|best|greenest)|greenest|record[- ]breaking|best ever|more than any|greener|eco[- ]friendly|sustainab\w*|impressive|massive|dramatic(ally)?)\b/i, 'The records do not compare this with anything else.'],
];

const PARTS = [[/\b(halv|by half|half (the|as|of)|one half)/i, 50], [/\b(two[- ]thirds)\b/i, 67], [/\b(a|one)[- ]third\b/i, 33], [/\bthree[- ]quarters\b/i, 75], [/\b(a|one)[- ]quarter\b/i, 25], [/\b(a|one)[- ]fifth\b/i, 20], [/\btwo[- ]fifths\b/i, 40], [/\b(a|one)[- ]tenth\b/i, 10], [/\b(doubl|twice)/i, 100], [/\btripl/i, 200]];

// A number that no claim accounts for must never slip through as checked.
export function loose(text, claims) {
  const used = new Set(claims.flatMap(x => [x.percent, x.amount, ...x.levels]));
  return [...text.matchAll(/\d+(?:,\d{3})*(?:\.\d+)?/g)].filter(m => !used.has(num(m[0])) && !/\bperiods?\s*$/i.test(text.slice(0, m.index)) && !/^[-\s]days?\b/i.test(text.slice(m.index + m[0].length)) && !/[a-z]$/i.test(text.slice(0, m.index)))
    .map(m => ({ quote: m[0], why: 'I could not tie this number to a question the records answer.' }));
}

export function readHeadline(c, text) {
  const other = BEYOND.map(([r, why]) => ({ quote: text.match(r)?.[0], why })).filter(o => o.quote);
  const rate = new RegExp(`\\b(per|(for|on|in) (each|every))\\s+(${c.output.words}|${c.output.one}|unit)\\b|\\b(each|every)\\s+([\\w']+\\s+)?(${c.output.one})\\b|\\befficien|\\bintensity|\\b(less|more) (${c.use.words}) for (more|less) (${c.output.words})`, 'i');
  const use = new RegExp(`\\b(${c.use.words})\\b`, 'i'), made = new RegExp(`\\b(${c.output.words}|production|output|produced|made)\\b`, 'i');
  const unit = `(?:${[c.use.unit, c.output.unit, 'kg', 'litres?', 'liters?'].join('|')})`, claims = [];
  let prev = null;
  for (const part of text.replace(/\b(St|Dr|Mr|Ms)\./g, '$1').split(/[;!?]|\.(?!\d)|,?\s+\b(?:but|while|although|though|yet|even as|whereas)\b\s+|,?\s+\band\b\s+(?=.*\d)|\s[–—]\s|(?<=%.*|\bflat\b.*|unchanged.*),\s+(?=.*\d)/i)) {
    const p = part.trim(); if (!p) continue;
    let percent = null, how = 'exact', amount = null, levels = [];
    const pc = p.match(new RegExp(`${NUMBER}\\s*(%|per ?cent\\b)`, 'i'));
    if (pc) percent = num(pc[1]);
    else percent = PARTS.find(([r]) => r.test(p))?.[1] ?? null;
    if (/\b(about|around|nearly|almost|roughly|some|approximately)\s+\d/i.test(p)) how = 'about';
    else if (/\b(more than|over|at least)\s+\d/i.test(p)) how = 'min'; else if (/\b(up to|less than|under|at most)\s+\d/i.test(p)) how = 'max';
    const rest = p.replace(/\b(more|less) than\s+(?=\d)/gi, '').replace(rate, ' ');
    for (const m of rest.matchAll(new RegExp(`${NUMBER}\\s*${unit}?(\\s+(?:fewer|less|more))?`, 'gi'))) {
      if (/^\s*(%|per ?cent|-day|day|periods?)/i.test(rest.slice(m.index + m[0].length)) || /\bperiod\s*$/i.test(rest.slice(0, m.index))) continue;
      const v = num(m[1]); if (/^(19|20)\d\d$/.test(m[1])) continue;
      if (m[2] || /\bby\s*$/i.test(rest.slice(0, m.index))) amount = v; else if (new RegExp(unit, 'i').test(m[0]) || /\b(from|to)\s*$/i.test(rest.slice(0, m.index))) levels.push(v);
    }
    // "40% more efficient" means less is used for each one made.
    const way = /\bmore ([\w-]+[- ])?efficient/i.test(p) ? 'down' : /\bless ([\w-]+[- ])?efficient/i.test(p) ? 'up' : SAME.test(rest) ? 'same' : DOWN.test(rest) ? 'down' : UP.test(rest) ? 'up' : null;
    if (!way && percent === null && amount === null && !levels.length) continue;
    const named = c.places.filter(x => new RegExp(`\\b(${x.words})\\b`, 'i').test(p));
    const wide = new RegExp(`\\b(both|all|across|company|whole|combined|${c.placesWord}|factories|sites)\\b`, 'i').test(p) || p.toLowerCase().includes(c.company.toLowerCase());
    const measure = rate.test(p) ? 'rate' : use.test(p) ? 'use' : made.test(p) ? 'output' : prev?.measure && !/\b(total|overall)\b/i.test(p) ? prev.measure : 'use';
    // "40% less water per metre, but 20% more in total": the place carries over.
    const placeList = named.length && !(named.length === c.places.length) ? named.map(x => x.id) : named.length || wide || !prev ? ['all'] : [prev.place];
    for (const place of placeList) {
      const claim = { quote: p, measure, place, way, percent, amount, levels, how, ...(NOT.test(p) && way !== 'same' ? { not: true } : {}) };
      // No place is named, so a reader will take it to mean the whole company.
      if (!named.length && place === 'all') claim.assumed = true;
      claims.push(claim); prev = claim;
    }
  }
  return { claims, other: [...other, ...loose(text, claims).filter(l => !other.some(o => o.quote.includes(l.quote)))] };
}

// Where a story says its number came from, and any small print about the question.
export function readStories(c) {
  const links = {}, small = {};
  for (const d of c.docs.filter(x => x.kind === 'story')) {
    const has = w => w && new RegExp(`\\b(${w})\\b`, 'i').test(d.text);
    links[d.id] = c.origins.find(o => has(o.words))?.id || c.docs.find(o => o !== d && o.kind === 'story' && has(o.words))?.id || null;
    if (c.origins.some(o => has(o.words))) {
      const place = c.places.find(p => has(p.words))?.id || 'all', rate = new RegExp(`\\bper (${c.output.words}|${c.output.one})\\b`, 'i').test(d.text);
      small[d.id] = { measure: rate ? 'rate' : 'use', place };
    }
  }
  return { links, small };
}
