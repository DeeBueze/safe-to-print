// Real claims. The AI reads the sources and points at exact words in them. This
// file decides what those words add up to. It never asks the AI for a verdict,
// and it never says a claim is true: only what the evidence given supports.

const str = (v, n = 300) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '';
const num = v => v === null || v === undefined || v === '' || typeof v === 'boolean' || !Number.isFinite(Number(v)) ? null : Number(v);
const list = (v, n) => (Array.isArray(v) ? v : []).filter(x => x && typeof x === 'object').slice(0, n);
export const norm = s => String(s ?? '').toLowerCase().replace(/[‘’‛′`]/g, "'").replace(/[“”„″]/g, '"').replace(/[‐-―−]/g, '-').replace(/…/g, '...').replace(/\s+/g, ' ').trim();
const holds = (text, quote) => norm(quote).length > 0 && norm(text).includes(norm(quote));

// ---------- numbers ----------
const UNITS = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const PART = { half: 50, halved: 50, halves: 50, third: 33, quarter: 25, fifth: 20, tenth: 10, doubled: 100, doubles: 100, double: 100, tripled: 200, triples: 200 };
const BIG = { thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12, k: 1e3, m: 1e6, bn: 1e9 };
// Every number a piece of text states, in digits or in words.
export function numbersIn(text) {
  const out = [], words = norm(text).replace(/(\d),(?=\d{3}\b)/g, '$1').match(/\d+(?:\.\d+)?|[a-z]+/g) || [];
  words.forEach((w, i) => {
    let v = /^\d/.test(w) ? Number(w) : UNITS.includes(w) ? UNITS.indexOf(w) : TENS[w] ?? null;
    if (TENS[w] && UNITS.indexOf(words[i + 1]) > 0 && UNITS.indexOf(words[i + 1]) < 10) out.push(v + UNITS.indexOf(words[i + 1]));
    if (v !== null) { out.push(v); if (BIG[words[i + 1]]) out.push(v * BIG[words[i + 1]]); }
    if (PART[w]) out.push(PART[w]);
  });
  return out;
}
const same = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
const states = (text, v) => numbersIn(text).some(x => same(x, Math.abs(v)));
export function matches(claimed, how, found) {
  const places = (String(claimed).split('.')[1] || '').length;
  if (how === 'about') return Math.abs(found - claimed) <= Math.abs(claimed) * 0.1;
  if (how === 'min') return found >= claimed; if (how === 'over') return found > claimed;
  if (how === 'max') return found <= claimed; if (how === 'under') return found < claimed;
  return same(Number(found.toFixed(places)), claimed);
}

// ---------- checking the AI's work ----------
// A page gets its publisher's name if the page or its address shows that name.
function called(s, name) {
  const flat = norm(name).replace(/[^a-z0-9]/g, ''); if (!s.url || flat.length < 2) return str(s.name, 70);
  let host = ''; try { host = new URL(s.url).hostname.replace(/[^a-z0-9]/g, ''); } catch { /* no address */ }
  return host.includes(flat) || holds(s.text, name) ? name : str(s.name, 70);
}
// The quotes worth a second look: those that are really in their source.
export const toRead = (sources, out) => list(out?.evidence, 60).map((e, n) => ({ e, n })).filter(({ e }) => holds(sources.find(s => s.id === e.source)?.text, str(e.quote, 400)) && out.parts?.[e.part]?.quote).map(({ e, n }) => ({ n, part: str(out.parts[e.part].quote, 240), quote: str(e.quote, 400), around: around(sources.find(s => s.id === e.source).text, str(e.quote, 400)) }));
function around(text, quote) { const t = norm(text), q = norm(quote), i = t.indexOf(q); return `${t.slice(Math.max(0, i - 220), i)} [QUOTE] ${t.slice(i + q.length, i + q.length + 220)}`.trim(); }
// The second reader did not see the first one's answer. Where they differ, the more
// careful answer wins, and a contradiction needs both of them.
const SECOND = { same: 'supports', narrower: 'narrower', opposite: 'contradicts' };
function settle(first, relation) {
  if (relation === undefined) return first; const b = SECOND[relation];
  if (!b) return null; return first === b ? first : first === 'contradicts' || b === 'contradicts' ? null : 'narrower';
}
// The AI sometimes calls a news page the original because its headline matches the
// claim. To count, a page must speak as the one who did it: in its own voice (not
// inside a quotation), under its own name, as an official site, or as the body that
// another page credits.
const DID = 'found|find|measured|surveyed|studied|stud(?:y|ies)|research(?:ed)?|analy[sz]ed|analysis|asked|tested|interviewed|collected|recorded|examined|reviewed|survey|data|results|findings|report|trial|decided|announced?|announces|classified|classifies|published|publishes|released?|releases|conclude[ds]?|estimated?|estimates';
const OFFICE = /(^|\.)(gov|int|mil)$|\.(gov|gob|gouv|go)\.[a-z]{2}$|(^|\.)(nhs\.uk|europa\.eu|un\.org)$/;
function speaksForItself(s, name, credited) {
  let host = ''; try { host = new URL(s.url).hostname; } catch { /* pasted text */ }
  if (OFFICE.test(host) || credited.some(c => norm(c).length > 2 && (norm(c) === norm(name) || host.replace(/^www\./, '').split('.')[0] === norm(c).replace(/[^a-z0-9]/g, '')))) return true;
  const own = norm(s.text).replace(/"[^"]{0,600}"/g, ' '), me = norm(name).replace(/[^a-z0-9 ]/g, '');
  return new RegExp(`\\b(we|our)\\s+(?:\\w+\\s+){0,3}(${DID})\\b`).test(own) || (me.length > 2 && new RegExp(`\\b${me}\\s+(?:(?:has|have|today|also|scientists|researchers)\\s+){0,2}(${DID})\\b`).test(own));
}
// sources: [{ id, name, url, from, text }]. Anything the AI says that is not in the
// text is thrown out here and counted.
export function cleanTrace(headline, sources, out) {
  const ids = new Map(sources.map(s => [s.id, s])), said = new Map(list(out?.sources, 12).map(s => [s.id, s]));
  let dropped = 0;
  const parts = [], index = new Map();
  list(out?.parts, 5).forEach((p, i) => {
    const quote = str(p.quote, 240); if (!holds(headline, quote)) { dropped++; return; }
    let number = num(p.number); if (number !== null && !states(quote, number)) number = null;
    index.set(i, parts.length); parts.push({ quote, number, type: ['event', 'fact'].includes(p.type) && !/%|per ?cent/i.test(quote) ? p.type : 'measure', how: ['about', 'min', 'max', 'over', 'under'].includes(p.how) ? p.how : 'exact' });
  });
  if (!parts.length) parts.push({ quote: headline, number: null, how: 'exact' });
  // A figure in the headline that the AI passed over is shown as unchecked.
  for (const m of headline.matchAll(/[£$€₦]?\d[\d,.]*\d?\s*(?:%|per ?cent|million|billion|thousand)?/gi)) { const q = m[0].trim().replace(/[.,]$/, ''); if (!parts.some(p => holds(p.quote, q))) parts.push({ quote: q, number: null, how: 'exact', skipped: true }); }

  const credited = [...said.values()].filter(a => a.based_on && holds(ids.get(a.id)?.text, str(a.based_on.quote)) && str(a.based_on.quote)).map(a => ({ by: a.id, name: ids.get(a.based_on.id) ? str(said.get(a.based_on.id)?.publisher, 70) || ids.get(a.based_on.id).name : str(a.based_on.name, 70) }));
  const cleaned = sources.map(x => {
    const a = said.get(x.id) || {}, s = { ...x, name: called(x, str(a.publisher, 50)) }, b = a.based_on && typeof a.based_on === 'object' ? a.based_on : null, r = a.replaced_by && typeof a.replaced_by === 'object' ? a.replaced_by : null;
    let kind = ['original', 'check'].includes(a.kind) ? a.kind : 'story', link = null, old = null;
    if (b) {
      const to = ids.has(b.id) && b.id !== s.id ? b.id : str(b.name, 70), quote = str(b.quote);
      if (to && quote && holds(s.text, quote)) link = { to, quote, ...(b.knows === true && !ids.has(to) && { knows: true }) }; else if (to) dropped++;
    }
    // Something that got its number from elsewhere is not the original, whatever the AI calls it.
    if (kind === 'original' && link && (ids.has(link.to) || !norm(s.name).includes(norm(link.to)))) kind = 'story';
    if (kind === 'original' && !speaksForItself(s, s.name, credited.filter(c => c.by !== s.id).map(c => c.name))) kind = 'story';
    // Nor can the very article whose headline is being checked vouch for itself.
    if (kind === 'original' && s.asked) kind = 'story';
    if (r && ids.has(r.id) && r.id !== s.id && holds(ids.get(r.id).text, str(r.quote))) old = { by: r.id, quote: str(r.quote) };
    return { id: s.id, name: s.name, url: s.url || null, from: s.from || (s.url ? 'link' : 'paste'), kind, link, old };
  });

  const evidence = [], seen = new Map(list(out?.answers, 60).map(a => [num(a.n), str(a.relation, 20)])); let unsure = 0;
  for (const e of list(out?.evidence, 60)) {
    const p = index.get(num(e.part)), s = ids.get(e.source), quote = str(e.quote, 400);
    if (p === undefined || !s || !['supports', 'contradicts', 'narrower'].includes(e.stance) || norm(quote).length < 8 || !holds(s.text, quote)) { dropped++; continue; }
    const part = parts[p], before = num(e.before), after = num(e.after); const again = seen.get(list(out.evidence, 60).indexOf(e));
    // Rounding is not a missing limit, and code can see that for itself.
    const rounded = e.stance === 'narrower' && /round|decimal|exact(ly)? |rather than|instead of/i.test(str(e.missing)) && numbersIn(str(e.missing)).every(x => same(x, num(e.number)) || same(x, part.number)) && part.number !== null && num(e.number) !== null && matches(part.number, part.how, num(e.number)) && !['other', 'opposite'].includes(again);
    let number = num(e.number), stance = rounded ? 'supports' : settle(e.stance, again), note = '', sum = null;
    if (!stance) { unsure++; continue; }
    // "It does not say that" is no limit on the claim. The page is about something else.
    if (stance === 'narrower' && /\b(it|this|that|page|quote|article|source|report) (does not|doesn't|did not|only) (actually )?(say|state|mention|claim|confirm|discuss|talk|cover|describe)/i.test(str(e.missing))) { unsure++; continue; }
    // A percentage is worked out only for a claim about one. "Down from 12 to 8 seconds" says 8.
    if (before > 0 && after !== null && part.number !== null && !/%|per ?cent|half|halv|third|quarter|fifth|tenth|doubl|tripl/i.test(part.quote) && states(quote, after)) number = after;
    else if (before > 0 && after !== null && states(quote, before) && states(quote, after)) { number = Math.abs((after - before) / before * 100); sum = [before, after]; }
    else if (number !== null && !states(quote, number)) number = null;
    if (number === null && part.number !== null && states(quote, part.number)) number = part.number;
    if (part.number !== null && stance !== 'contradicts') {
      // It backs a figure only if it gives one, and only if the sum agrees.
      if (number === null) { if (stance === 'supports') continue; }
      else if (!matches(part.number, part.how, number)) { stance = 'contradicts'; note = `The headline says ${part.number}. This says ${Math.round(number * 10) / 10}.`; }
    }
    if (stance === 'narrower') note = str(e.missing, 140);
    evidence.push({ p, s: s.id, stance, quote, ...(number !== null && { number }), ...(note && { note }), ...(sum && { sum }) });
  }
  const trail = list(out?.trail, 6).map(t => ({ from: str(t.from, 70), to: str(t.to, 70), s: t.source, quote: str(t.quote) })).filter(t => t.from && t.to && norm(t.from) !== norm(t.to) && ids.has(t.s) && holds(ids.get(t.s).text, t.quote));
  const file = { v: 1, headline, parts, sources: cleaned, evidence, trail, dropped, ...(unsure && { unsure }) };
  return { ...file, lines: cleanLines(file, sources, Array.isArray(out?.lines) ? out.lines : []) };
}

// ---------- who got it from whom ----------
const key = s => norm(s).replace(/^the /, '').replace(/[^a-z0-9 ]/g, '').trim();
export function origins(file) {
  const by = new Map(file.sources.map(s => [s.id, s])), roots = new Map(), route = {};
  for (const s of file.sources) {
    const path = [s.id]; let at = s, end = null;
    while (at.link && by.has(at.link.to) && !path.includes(at.link.to)) { at = by.get(at.link.to); path.push(at.id); }
    if (at.link && !by.has(at.link.to)) {
      let name = at.link.to; const seen = new Set([key(name)]);
      for (let t; (t = file.trail.find(x => key(x.from) === key(name) && !seen.has(key(x.to))));) { name = t.to; seen.add(key(name)); }
      end = { id: `x:${key(name)}`, name, given: false, via: key(name) === key(at.link.to) ? null : at.link.to };
    } else end = { id: at.id, name: at.name, given: at.kind === 'original', silent: at.kind !== 'original' };
    const r = roots.get(end.id) || roots.set(end.id, { ...end, from: [] }).get(end.id);
    r.via ||= end.via; if (s.link?.knows) r.knows = true; r.from.push(s.id); route[s.id] = end.id;
  }
  return { roots: [...roots.values()], route };
}

// ---------- facts that many people could know ----------
// A figure needs the original behind it. A death, a result or a capital city does
// not: it is settled by people in a position to know, and by reference works.
const REFERENCE = /(^|\.)(gov|int|mil)$|\.(gov|gob|gouv|go)\.[a-z]{2}$|(^|\.)(wikipedia\.org|britannica\.com|nhs\.uk|europa\.eu|un\.org)$/;
const site = s => { try { return new URL(s.url).hostname.replace(/^(www|m|amp|en)\./, ''); } catch { return ''; } };
export const isReference = s => REFERENCE.test(site(s));
// Sites count once each, and pasted text never counts here. A strong one quotes
// someone who would know, is a reference work, or looked into the claim.
function crowd(list, by) {
  const ok = list.map(e => by.get(e.s)).filter(s => s.from !== 'paste' && site(s)), sites = l => new Set(l.map(site)).size;
  return { any: list.length, sites: sites(ok), books: ok.some(isReference), strong: sites(ok.filter(s => s.link?.knows || s.kind !== 'story' || isReference(s))) };
}
// One report whose figure is a hair off, while three or more quote the same office
// correctly, is a slip and not a dispute. The reader still sees its line.
function slip(e, part, proof, by, route) {
  if (e.stance !== 'contradicts' || !part.number || !(Math.abs(e.number - part.number) <= part.number * 0.05) || by.get(e.s).kind !== 'story' || !by.get(e.s).link?.knows) return false;
  return new Set(proof.filter(x => x.stance === 'supports' && route[x.s] === route[e.s]).map(x => site(by.get(x.s)))).size >= 3;
}
function unseen(part, all, by, route) {
  const proof = all.filter(e => !slip(e, part, all, by, route));
  const yes = crowd(proof.filter(e => e.stance === 'supports'), by), no = crowd(proof.filter(e => e.stance === 'contradicts'), by);
  if (no.any && ((!yes.any && (no.strong || no.sites > 1)) || (no.strong > 1 && !yes.strong))) return 'denied';
  const settled = ['event', 'fact'].includes(part.type) && ((yes.sites >= 3 && yes.strong) || (yes.sites >= 2 && (yes.strong > 1 || yes.books)));
  if (settled && !no.strong && no.any <= 1) return 'confirmed';
  // One line from one ordinary page is too little to call an event disputed.
  if (no.any === 1 && !yes.any && ['event', 'fact'].includes(part.type)) return 'none';
  if (no.any) return 'doubt';
  if (proof.some(e => e.stance === 'narrower')) return 'narrow';
  if (!yes.any) return 'none';
  // A body that took the claim from somebody else is not where it started.
  return !['event', 'fact'].includes(part.type) && yes.sites > 1 && proof.some(e => { const l = by.get(e.s).link; return e.stance === 'supports' && l?.knows && route[e.s] === `x:${key(l.to)}`; }) ? 'credited' : 'repeated';
}

// ---------- the verdict ----------
// From worst to best. The whole claim gets the worst verdict of its parts.
export const ORDER = ['against', 'denied', 'split', 'narrow', 'doubt', 'none', 'repeated', 'credited', 'confirmed', 'backed'];
export function judge(file) {
  const by = new Map(file.sources.map(s => [s.id, s])), o = origins(file);
  const parts = file.parts.map((part, i) => {
    const proof = file.evidence.filter(e => e.p === i && !by.get(e.s).old), first = part.type === 'fact' ? [] : proof.filter(e => by.get(e.s).kind === 'original'), has = (l, k) => l.some(e => e.stance === k);
    const verdict = has(first, 'contradicts') ? (has(first, 'supports') ? 'split' : 'against') : has(first, 'narrower') ? 'narrow' : has(first, 'supports') ? 'backed'
      : unseen(part, proof, by, o.route);
    const want = { against: 'contradicts', narrow: 'narrower', backed: 'supports', doubt: 'contradicts', denied: 'contradicts', repeated: 'supports', credited: 'supports', confirmed: 'supports' }[verdict], rank = e => (by.get(e.s).kind === 'original' ? 0 : 4) + (e.stance === want ? 0 : 2) + (by.get(e.s).link?.knows ? 0 : isReference(by.get(e.s)) ? 0.5 : 1);
    const sorted = [...proof].sort((a, b) => rank(a) - rank(b)), rests = (first.length ? first : proof).filter(e => !want || e.stance === want);
    return { ...part, verdict, proof: sorted, firstHand: first.length > 0, pasted: rests.length > 0 && rests.every(e => by.get(e.s).from === 'paste') };
  });
  const overall = ORDER.find(v => parts.some(p => p.verdict === v));
  // Who confirmed a settled event is shown, but nobody needs to go and find them.
  const missing = (['confirmed', 'backed', 'denied'].includes(overall) ? [] : o.roots.filter(r => !r.given && !r.silent)).map(r => ({ name: r.name, via: r.via, knows: !!r.knows, stories: r.from.filter(id => by.get(id).kind === 'story').length || r.from.length }));
  return { overall, parts, ...o, missing, stories: file.sources.filter(s => s.kind !== 'original').length };
}

// ---------- what you can say instead ----------
const COMMON = new Set('about above after again against agency all along also among and another are around because been before being below between both but can could does doing down during each either evidence every everyone fact find finding findings for found from group had has have headline her here him his how however into its itself just less like linked many may might more most much near nearly not now number of off official once one only original other others our out over own part people per percent cent portion raise raised raises rise risk said same say says scientists shows since some somewhat source sources still study such suggests than that the their them then there these they this those though through under until up use used using was were what when where whether which while who whose will with within without would year years your increase increases decrease lower higher according report reports reported experts'.split(' '));
const words = s => norm(s).match(/[a-z]{4,}/g) || [], stem = w => w.replace(/(ing|ed|en|es|s|er|ly|al)$/, '').slice(0, 5);
function cleanLines(file, sources, lines) {
  const by = new Map(file.sources.map(s => [s.id, s])), v = judge(file);
  const good = v.parts.filter(p => p.firstHand && ['backed', 'narrow', 'against'].includes(p.verdict)).flatMap(p => p.proof.filter(e => by.get(e.s).kind === 'original'));
  if (!good.length) return [];
  const support = good.map(e => e.quote).join(' '), allowed = numbersIn(support), known = new Set(words(`${support} ${good.map(e => by.get(e.s).name).join(' ')} ${v.parts.filter(p => ['backed', 'narrow'].includes(p.verdict)).map(p => p.quote).join(' ')}`).map(stem));
  return lines.map(l => str(l, 220)).filter(l => l.length > 15 && numbersIn(l).every(x => allowed.some(y => same(x, y))) && words(l).every(w => COMMON.has(w) || known.has(stem(w)))).slice(0, 2);
}
const many = (n, one) => `${n} ${n === 1 ? one : one === 'story' ? 'stories' : `${one}s`}`;
export function sayInstead(file) {
  const v = judge(file), by = new Map(file.sources.map(s => [s.id, s]));
  if (file.lines?.length && v.parts.some(p => p.firstHand && ['backed', 'narrow', 'against'].includes(p.verdict))) return { text: file.lines[0], ai: true };
  for (const p of v.parts) { const e = p.proof[0]; if (e && p.firstHand) return { text: `${by.get(e.s).name}: “${e.quote}”`, ai: false }; }
  const of = k => v.parts.find(p => p.verdict === k), said = (p, credit = true) => { const e = p.proof[0], s = by.get(e.s); return `${s.name}${credit && s.link?.knows ? `, crediting ${s.link.to}` : ''}: “${e.quote}”`; };
  if (of('denied')) return { text: `This looks false. ${said(of('denied'), false)}`, ai: false };
  const good = of('confirmed') || of('credited'); if (good && ['confirmed', 'credited', 'backed'].includes(v.overall)) return { text: said(good), ai: false };
  if (v.overall === 'narrow') return { text: said(of('narrow')), ai: false };
  const loose = v.parts.find(p => p.verdict === 'repeated' && ['event', 'fact'].includes(p.type)); if (loose && v.overall === 'repeated') return { text: said(loose), ai: false };
  if (v.overall === 'none' && !file.evidence.length) return { text: 'I could not find anything that settles this.', ai: false };
  const top = [...v.missing].sort((a, b) => b.stories - a.stories)[0], against = v.parts.some(p => p.verdict === 'doubt');
  if (top) return { text: `${many(top.stories, 'story')} ${top.stories === 1 ? 'takes' : 'take'} this from ${top.via ? `${top.via}, which took it from ${top.name}` : top.name}${against ? ', and another report disputes it' : ''}. I have not seen the original.`, ai: false };
  return { text: v.stories ? 'I have seen this reported, but I could not find who first confirmed it.' : 'I cannot find where this came from, so I am not passing it on.', ai: false };
}

// The reader knows better? They can say which source is the original. The result
// records that a person made the change.
export function setKind(file, id, kind) {
  if (!['original', 'story', 'check'].includes(kind) || !file.sources.some(s => s.id === id)) return file;
  return { ...file, sources: file.sources.map(s => s.id === id ? { ...s, kind, byReader: true } : s) };
}
