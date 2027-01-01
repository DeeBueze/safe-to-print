// The stand-in reader: word rules that turn a headline into claims. Used when no
// live AI answers, and always used as a second opinion on headlines the AI writes.
//
// It works from a list of words it knows. A word that is not on the list is reported,
// and a headline with a reported word is never called safe. That way an odd phrase
// costs a false alarm, not a false pass.
const NUMBER = String.raw`(\d+(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)`;
const num = s => Number(String(s).replaceAll(',', ''));
const DOWN = /\b(cut|cuts|cutting|less|fewer|fell|falls?|falling|fallen|drop(s|ped)?|reduc(e|es|ed|ing|tion)|lower(ed|s)?|down|decreas\w*|sav(e|es|ed|ing)|slash\w*|shr[aiu]nk|shrinks|halv(e|ed|es)|trim(s|med)?|tumbl\w*|plung\w*|plummet\w*|sinks?|sank|dip(s|ped)?|slid\w*|smaller|eliminat\w*)\b/i;
const UP = /\b(more|rose|rises?|rising|risen|up|increas\w*|grew|grows?|grown|higher|climb\w*|jump\w*|rais(e|es|ed)|doubl(e|ed|es|ing)|twice|tripl\w*|soar\w*|surg\w*|extra|bigger)\b/i;
const SAME = /\b(the same|unchanged|flat|no change|did not change|didn't change|steady)\b/i;
const NOT = /\b(not|never|neither|didn't|hasn't|failed to|false|untrue|no (drop|fall|cut|rise|increase|reduction|saving))\b/i;
const CAUSE = /,?\s*\b(thanks to|because of|because|due to|driven by|as a result of)\b.*/i;
const TWO = 'The records only compare each place with itself, across two periods.';
// Phrases that claim something the records do not hold.
const BEYOND = [
  [CAUSE, 'The records show amounts, not causes.'],
  [/\b((this|last|a|per|every|each) (day|year|month|week|quarter)|daily|annual(ly)?|yearly|since (19|20)\d\d)\b/i, 'The records cover two periods only.'],
  [/\b(in|for|over|across) (both|all|each|every) periods?\b/i, 'A change is between the two periods, not in both.'],
  [/\b(will|plans? to|aims? to|set to|by 20\d\d)\b.*/i, 'The records cannot show the future.'],
  [/\b(sav(es?|ed|ing) (the )?(rivers?|planet|climate|world))\b/i, 'The records do not measure this.'],
  [/\b(\w+ )?(confirm\w*|verif\w*|prove[sdn]?|proof|stud(y|ies)|audit\w*|experts?|scientists?|university|independent\w*)\b/i, 'The records do not show that anyone outside confirmed this figure.'],
  [/\b(world'?s? (first|best|greenest)|greenest|greener|record[- ]breaking|best ever|eco[- ]friendly|sustainab\w*|impressive|massive|huge|dramatic(ally)?|sharply|far|much|slightly|barely)\b(?! as)/i, 'This is a judgement. Give the figure instead.'],
];
const PARTS = [[/\b(halv|by half|half (the|as|of)|one half)/i, 50], [/\btwo[- ]thirds\b/i, 67], [/\b(a|one)[- ]third\b/i, 33], [/\bthree[- ]quarters\b/i, 75], [/\b(a|one)[- ]quarter\b/i, 25], [/\b(a|one)[- ]fifth\b/i, 20], [/\btwo[- ]fifths\b/i, 40], [/\b(a|one)[- ]tenth\b/i, 10], [/\b(doubl|twice)/i, 100], [/\btripl/i, 200]];
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
// "forty-five per cent" becomes "45 per cent".
const digits = s => s.replace(new RegExp(`\\b(?:(${TENS.join('|')})(?:[- ](${ONES.slice(1, 10).join('|')}))?|(${ONES.join('|')}))(?=\\s*(%|per ?cent))`, 'gi'), (_, t, o, n) => n ? ONES.indexOf(n.toLowerCase()) : (TENS.indexOf(t.toLowerCase()) + 2) * 10 + (o ? ONES.indexOf(o.toLowerCase()) : 0));
const KNOWN = new Set(`a an the of to in on at and or but yet while although though whereas with by for from as per its it it's their they has have had is are was were be been being do does did that this these than now both all across each every whole company combined together overall total totals in's just only about around nearly almost roughly some approximately more less over under least most up use uses used using usage consumption consume consumes consumed needs needed need takes took take get gets got through went goes go making make makes made produces produced produce producing production output amount level levels figure period periods before after previously earlier later first second in's how much still actually efficient percent per-cent cent said says say claims claimed reports reported period's half third quarter fifth fifths tenth thirds quarters two same change changed changes unit units kg litre litres liter liters factory factories site sites firm firm's mill's`.split(/\s+/));

// A number that no claim accounts for must never slip through as checked.
export function loose(text, claims) {
  const used = new Set(claims.flatMap(x => [x.percent, x.amount, x.before, x.after]));
  return [...text.matchAll(/\d+(?:,\d{3})*(?:\.\d+)?/g)].filter(m => !used.has(num(m[0])) && !/\bperiods?\s*$/i.test(text.slice(0, m.index)) && !/^[-\s]days?\b/i.test(text.slice(m.index + m[0].length)) && !/[a-z]$/i.test(text.slice(0, m.index)))
    .map(m => ({ quote: m[0], why: 'I could not tie this number to a question the records answer.' }));
}

export function readHeadline(c, original) {
  const text = digits(original.replace(/[’‘]/g, "'")), other = [], flag = (quote, why, soft) => { if (quote && !other.some(o => o.quote.toLowerCase().includes(quote.toLowerCase()))) other.push({ quote: quote.trim().replace(/^,\s*/, ''), why, ...(soft && { soft }) }); };
  for (const [r, why] of BEYOND) flag(text.match(r)?.[0], why);
  const many = c.places.length, count = text.match(new RegExp(`\\b(one|two|three|four|five|six|\\d+) (?:\\w+ )?(${c.placesWord}|${c.placeWord})\\b`, 'i')), said = count && (ONES.indexOf(count[1].toLowerCase()) + 1 ? ONES.indexOf(count[1].toLowerCase()) : Number(count[1]));
  if (said > 1 && said !== many) flag(count[0], `The records list ${many}.`);
  const rate = new RegExp(`\\b(per|(for|on|in) (each|every))\\s+(${c.output.words}|${c.output.one}|unit)\\b|\\b(each|every)\\s+([\\w']+\\s+)?(${c.output.one})\\b|\\befficien|\\bintensity|\\b(less|more) (${c.use.words}) for (more|less) (${c.output.words})`, 'i');
  const use = new RegExp(`\\b(${c.use.words})\\b`, 'i'), made = new RegExp(`\\b(${c.output.words}|production|output|produced|made)\\b`, 'i');
  const unit = `(?:${[c.use.unit, c.output.unit, 'kg', 'litres?', 'liters?'].join('|')})`, claims = [];
  // Costs, waste water or "water quality" are not amounts of water.
  flag(text.match(new RegExp(`\\b(waste|rain|drinking|grey|sea|ground)[- ]?(${c.use.words})\\b|\\b(${c.use.words}) (costs?|bills?|prices?|quality|waste|pollution|leaks?|tax)\\b`, 'i'))?.[0], `The records measure ${c.use.noun} only, in ${c.use.unit}.`);
  let prev = null;
  const body = text.replace(CAUSE, '').replace(/\b(St|Dr|Mr|Ms)\./g, '$1');
  for (const part of body.split(/[;!?]|\.(?!\d)|(?<=\d.*):(?=.*\d)|,?\s+\b(?:but|while|although|though|yet|even as|whereas)\b\s+|,?\s+\band\b\s+(?=.*\d)|\s[–—]\s|,\s+(?=not\b.*\d)|(?<=\d.*|\bflat\b.*|unchanged.*),\s+(?!(?:down |up )?from\b)(?=.*\d)/i)) {
    const p = part.trim(); if (!p) continue;
    // "Less than West" or "than rivals" compares two different things.
    const versus = p.match(/\bthan\s+(?!\d|half\b|(it |they )?(did |used )?(before|previously|earlier)|in (period|the (first|earlier))|the (first|earlier))[\w' ]+/i);
    if (versus) { flag(versus[0], TWO); continue; }
    const lone = many > 1 && p.match(new RegExp(`\\b(a|one|another|some) (?:\\w+ )?(${c.placeWord}|${c.placesWord})\\b`, 'i')), named = c.places.filter(x => new RegExp(`\\b(${x.words})\\b`, 'i').test(p));
    if (lone && !named.length) { flag(lone[0], `Say which ${c.placeWord}.`); continue; }
    let percent = null, how = 'exact', amount = null, before = null, after = null;
    const pc = p.match(new RegExp(`${NUMBER}\\s*(%|per ?cent\\b)`, 'i'));
    percent = pc ? num(pc[1]) : PARTS.find(([r]) => r.test(p))?.[1] ?? null;
    how = (/\b(about|around|nearly|almost|roughly|some|approximately)\s+\d/i.test(p) && 'about') || (/\b(more than|over)\s+\d/i.test(p) && 'over') || (/\bat least\s+\d/i.test(p) && 'min') || (/\b(less than|under|below)\s+\d/i.test(p) && 'under') || (/\b(up to|at most)\s+\d/i.test(p) && 'max') || 'exact';
    const rest = p.replace(/\b(more|less) than\s+(?=\d)|\bup to\s+(?=\d)/gi, '').replace(rate, ' '), first = /\bperiod (1|one)\b|\bfirst period\b/i.test(p);
    for (const m of rest.matchAll(new RegExp(`${NUMBER}\\s*${unit}?(\\s+(?:fewer|less|more))?`, 'gi'))) {
      const lead = rest.slice(0, m.index), tail = rest.slice(m.index + m[0].length);
      if (/^\s*(%|per ?cent|[- ]days?\b|periods?|percentage)/i.test(tail) || /\bperiod\s*$/i.test(lead) || (pc && pc[1] === m[1]) || /^(19|20)\d\d$/.test(m[1])) continue;
      const v = num(m[1]), units = new RegExp(unit, 'i').test(m[0]), from = /\bfrom\s*$/i.test(lead);
      if (m[2] || /\bby\s*$/i.test(lead) || /^\s*(fewer|less|more)\b/i.test(tail)) amount = v;
      else if (units || from || /\bto\s*$/i.test(lead)) { if (from || (first && !/\bto\s*$/i.test(lead))) before = v; else after = v; }
    }
    const numbers = percent !== null || amount !== null || before !== null || after !== null, no = NOT.test(p);
    // "40% more efficient" means less is used for each one made.
    let way = /\bmore ([\w-]+[- ])?efficient/i.test(p) ? 'down' : /\bless ([\w-]+[- ])?efficient/i.test(p) ? 'up' : SAME.test(rest) ? 'same' : DOWN.test(rest) ? 'down' : UP.test(rest) ? 'up' : null;
    if (!way && percent !== null && prev) way = prev.way; // "40% at East and 13% at West"
    if (!way && percent !== null) { flag(pc?.[0] || p, 'I could not tell if this means up or down.', true); continue; }
    if (!way && !numbers) continue;
    if ((DOWN.test(rest) && UP.test(rest)) || (use.test(rest) && new RegExp(`\\b(${c.output.words})\\b`, 'i').test(rest.replace(/^\s*of \w+|\s{2,}of \w+/, '')))) flag(p, 'This says two things at once, and the word rules can only check one. Split it with a comma and “but”.', true);
    const wide = new RegExp(`\\b(both|all|across|company|whole|combined|${c.placesWord}|factories|sites)\\b`, 'i').test(p) || p.toLowerCase().includes(c.company.toLowerCase());
    const measure = rate.test(p) ? 'rate' : use.test(p) ? 'use' : made.test(p) ? 'output' : prev?.measure && !/\b(total|overall)\b/i.test(p) ? prev.measure : 'use';
    // "Each mill", "neither mill" and "both mills used less" claim it of every one.
    // "Across both mills" and "in total" are about the sum.
    const sum = /\b(total|combined|together|overall|altogether|across)\b/i.test(p) && !/\b(each|every|neither)\b/i.test(p.replace(rate, ' ')), group = new RegExp(`\\b(each|every|neither|both|all)\\b[\\w' ]{0,24}\\b(${c.placeWord}|${c.placesWord}|factories|factory|sites?)\\b|\\b(${c.placesWord}|factories) (each|both|all)\\b`, 'i').test(p);
    const places = named.length && (named.length < many || !sum) ? named.map(x => x.id) : group && !sum && many > 1 ? c.places.map(x => x.id) : named.length || wide || !prev ? ['all'] : [prev.place];
    for (const place of places) {
      const claim = { quote: p, measure, place, way, percent, amount, before, after, how, ...(no && way !== 'same' ? { not: true } : {}) };
      // No place is named, so a reader will take it to mean the whole company.
      if (!named.length && place === 'all') claim.assumed = true;
      claims.push(claim); prev = claim;
    }
  }
  for (const l of loose(text, claims)) flag(l.quote, l.why);
  const fine = new RegExp(`^(${[c.use.words, c.output.words, ...`${c.use.words}|${c.output.words}|${c.output.one}`.split(/[|\s]+/).filter(Boolean), c.use.unit, c.output.unit, c.output.one, c.placeWord, c.placesWord, ...c.places.flatMap(p => [p.words, ...p.name.split(' ')]), ...c.company.split(' ')].join('|')})('s|')?$`, 'i');
  const odd = (text.match(/[\p{L}][\p{L}\d'-]*/gu) || []).filter(w => !KNOWN.has(w.toLowerCase().replace(/'s$/, '')) && !KNOWN.has(w.toLowerCase()) && !fine.test(w) && ![DOWN, UP, SAME, NOT].some(r => r.test(w)) && !other.some(o => o.quote.toLowerCase().includes(w.toLowerCase())));
  if (odd.length && claims.length) flag(odd.slice(0, 5).join(', '), 'The word rules do not know these words, so they cannot vouch for this part.', true);
  return { claims, other };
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
