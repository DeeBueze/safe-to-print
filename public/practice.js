import { CASES } from './core/cases.js';
import * as E from './core/engine.js';
import { readHeadline, readStories } from './core/reader.js';
import { answer, cleanAsk, onDesk, ruleAsk } from './core/desk.js';
import { PROMPTS } from './core/prompts.js';
import { cleanReading, cleanStories, frame, keepSafe } from './core/guard.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, x => `&#${x.charCodeAt(0)};`);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, wait = ms => new Promise(r => setTimeout(r, calm ? 0 : ms));
const KEY = ['ka', 'kb', 'kc', 'kd', 'ke'];
const VERDICT = { true: ['Safe to print', 'm5 13 4 4L19 7'], partial: ['True, but misleading', 'M12 5v9m0 5v.1'], extra: ['Goes beyond the records', 'M12 5v9m0 5v.1'], unknown: ['Not proven yet', 'M8 9a4 4 0 1 1 5 4q-1 .5-1 2m0 4v.1'], wrong: ['Do not print: wrong', 'm6 6 12 12M18 6 6 18'], unread: ['Nothing here to check', 'M6 12h12'] };
const SHORT = { true: 'Safe', partial: 'Misleading', extra: 'Goes too far', unknown: 'Not proven', wrong: 'Wrong', unread: 'No claim' };
const stamp = (v, text = VERDICT[v][0]) => `<div class="stamp v-${v}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${VERDICT[v][1]}"/></svg>${esc(text)}</div>`;

let c = CASES.riverloom, step = 0, headline = c.headline, reading = readHeadline(c, headline), by = '', second = '', turn = 0, trace = null, playing = 0;

// ---------- asking the AI ----------
// On our own site the server asks. In a Claude preview page there is no server, so
// the page asks Claude, but only after the person presses a button. With neither,
// the word rules do the job and the label at the top says so.
let pending = false, server = null, claude = null, used = false;
async function ai(job, data, { pressed = false } = {}) {
  if (claude && !server?.live) {
    if (!pressed && !used) return { error: 'Live AI starts when you press a button.' };
    try { const { system, user } = PROMPTS[job](data), out = await claude.json(`${system}\n\n${user}`); used = true; return { out, by: 'Live AI, Claude' }; } catch (e) { return { error: e?.code === 'rate_limited' ? 'The AI is busy. Try again in a minute.' : 'The AI did not answer.' }; }
  }
  if (server && !server.live) await health();
  if (!server?.live) return { error: 'Live AI is not available right now.' };
  try {
    const r = await fetch(`api/${job}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }), out = await r.json();
    return r.ok ? out : { error: out.error };
  } catch { return { error: 'The server did not answer.' }; }
}
async function health() {
  server = await fetch('api/health').then(r => r.ok ? r.json() : null).catch(() => null);
  const live = server?.live || claude; $('mode').textContent = server?.live ? server.label : claude ? 'Live AI, Claude' : 'Stand-in, no live AI'; $('mode').className = live ? 'live' : '';
}
async function wake() {
  await health();
  if (!server && window.claude?.use) window.claude.use('sample').then(s => { claude = s; health(); }).catch(() => {});
}

// Grow the box to fit the headline.
function fitBox() { const b = $('headline'); b.style.height = 'auto'; b.style.height = `${b.scrollHeight + 2}px`; }
$('headline').oninput = fitBox;
async function read(text, { quick = false, pressed = true } = {}) {
  text = text.trim(); if (!text) return;
  const mine = ++turn; headline = text; $('headline').value = text; fitBox(); second = '';
  const rules = readHeadline(c, text); reading = rules; by = '';
  // While the AI reads, show that, not a verdict that may change a second later.
  pending = !quick && !!(server?.live || (claude && (pressed || used))); draw();
  if (quick) { $('check').disabled = false; $('check').textContent = 'Check it'; return; }
  $('check').disabled = true; $('check').textContent = 'Reading…';
  const r = await ai('headline', { frame: frame(c), headline: text }, { pressed });
  if (mine !== turn) return;
  pending = false; $('check').disabled = false; $('check').textContent = 'Check it';
  const good = r.out && cleanReading(c, text, r.out);
  if (good) {
    reading = good; by = r.by;
    const a = E.check(c, step, good).verdict, b = E.check(c, step, { ...rules, other: rules.other.filter(o => !o.soft) }).verdict;
    if (rules.claims.length && a !== b) second = `A second reader, using simple word rules, would say “${SHORT[b]}”. Check that the line below is what the headline means.`;
  }
  draw(); health();
}

// ---------- drawing ----------
function draw() {
  const now = E.check(c, step, reading);
  drawSteps(); drawVerdict(now); drawBest(); drawCharts(); drawTable(now); drawRecords(now); drawShortcuts(now); drawAnswer();
}

function drawSteps() {
  if ($('steps').dataset.case !== c.id + c.headline) { $('steps').dataset.case = c.id + c.headline; $('steps').innerHTML = c.steps.map((s, i) => `<li><button type="button" data-i="${i}"><b>${esc(s.name)}</b><small>${esc(s.title)}</small></button></li>`).join(''); }
  [...$('steps').querySelectorAll('button')].forEach((b, i) => { b.toggleAttribute('aria-current', i === step); b.classList.toggle('done', i <= step); });
  $('news').textContent = c.steps[step].news;
}

const PICK = () => ({ measure: [['use', E.measureName(c, 'use')], ['rate', E.rateName(c)], ['output', E.measureName(c, 'output')]], place: [['all', `the whole company`], ...c.places.map(p => [p.id, E.placeName(c, p.id)])], way: [['down', 'went down'], ['up', 'went up'], ['same', 'did not change'], ['', 'changed']] });
const select = (i, k, list, v) => `<select data-i="${i}" data-k="${k}" aria-label="${k}">${list.map(([a, b]) => `<option value="${esc(a)}"${a === (v ?? '') ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select>`;

function drawVerdict(now) {
  if (pending) { $('verdict').dataset.was = ''; $('verdict').innerHTML = '<p class="waiting">Reading the headline…</p>'; $('reading').innerHTML = $('life').innerHTML = ''; return; }
  const box = $('verdict'), html = `${stamp(now.verdict)}${now.verdict === 'unread' ? '<p>I found no amount or direction in this line. Try “used 5% less water”.</p>' : ''}${now.parts.map(p => `<p>${esc(p.why)}</p>`).join('')}
    ${now.notes.map(n => `<p class="note"><b>A fair headline would add:</b> ${esc(n.text)}</p>`).join('')}${now.other.map(o => `<p class="note"><b>“${esc(o.quote)}”</b> ${esc(o.why)}</p>`).join('')}${(c.warnings || []).map(w => `<p class="note">${esc(w)}</p>`).join('')}`;
  if (box.dataset.was !== html) { box.dataset.was = html; box.innerHTML = html; }
  const pick = PICK();
  $('reading').innerHTML = reading.claims.length ? `<p class="small">How ${by ? 'the AI' : 'I'} read it. Change anything that is not what the headline means.</p>${reading.claims.map((x, i) => `<div class="read">${select(i, 'measure', pick.measure, x.measure)} at ${select(i, 'place', pick.place, x.place)} ${x.not ? '<b>not</b>' : ''} ${select(i, 'way', pick.way, x.way)}${x.percent !== null && x.way !== 'same' ? ` by <input type="number" min="0" step="any" data-i="${i}" data-k="percent" aria-label="percent" value="${x.percent}">%` : ''}</div>${x.assumed && c.places.length > 1 ? `<p class="small">No ${esc(c.placeWord)} is named, so readers will take it to mean the whole company.</p>` : ''}`).join('')}${second ? `<p class="small">${esc(second)}</p>` : ''}` : '';
  const life = E.history(c, reading), fix = life.find(x => x.fix);
  $('life').innerHTML = c.steps.length > 1 && reading.claims.length ? `<p class="small">This same headline at each moment:</p><ol>${life.map(x => `<li class="v-${x.verdict}"><b>${esc(x.name)}</b>${SHORT[x.verdict]}</li>`).join('')}</ol>${fix ? `<p class="small">It changed at ${esc(fix.name)} because the ${esc(fix.fix)}</p>` : ''}` : '';
}

// The strongest line rewrites itself: words that stay slide across, old ones
// drop out and new ones rise in.
function morph(el, text) {
  if (el.dataset.text === text) return; el.dataset.text = text;
  const old = new Map(), count = {}, tag = w => `${w}#${count[w] = (count[w] || 0) + 1}`, frameBox = el.getBoundingClientRect();
  for (const s of el.querySelectorAll('span:not(.gone)')) old.set(s.dataset.w, { s, r: s.getBoundingClientRect() });
  const words = text.split(' ').map(w => { const s = document.createElement('span'); s.dataset.w = tag(w); s.textContent = w; if (/\d/.test(w)) s.className = 'hot'; return s; });
  el.replaceChildren(...words.flatMap(s => [s, ' ']));
  if (calm || !old.size) return;
  words.forEach((s, i) => {
    const r = s.getBoundingClientRect(), o = old.get(s.dataset.w); old.delete(s.dataset.w);
    s.animate(o ? [{ transform: `translate(${o.r.left - r.left}px,${o.r.top - r.top}px)` }, { transform: 'none' }] : [{ transform: 'translateY(.7em)', opacity: 0, filter: 'blur(6px)' }, { transform: 'none', opacity: 1, filter: 'none' }], { duration: 700, delay: o ? 100 : 250 + i * 35, easing: 'cubic-bezier(.3,1,.3,1)', fill: 'backwards' });
  });
  for (const { s, r } of old.values()) { s.classList.add('gone'); s.setAttribute('aria-hidden', 'true'); s.style.cssText = `left:${r.left - frameBox.left}px;top:${r.top - frameBox.top}px`; el.append(s); s.animate([{ opacity: 1 }, { transform: 'translateY(-.7em)', opacity: 0, filter: 'blur(6px)' }], { duration: 350, fill: 'forwards' }).onfinish = () => s.remove(); }
}
// The front page at the top tells the whole point in a few seconds.
async function frontPage() {
  const go = frontPage.go = (frontPage.go || 0) + 1, last = c.steps.at(-1).at, line = $('front-line'), n = c.docs.filter(d => d.kind === 'story').length, best = E.strongest(c, last).text;
  const show = (text, note, v) => { morph(line, text); $('front-note').textContent = note; $('front-stamp').innerHTML = v ? stamp(v) : ''; }, mine = () => go === frontPage.go;
  show(c.headline, n ? `${n} ${n === 1 ? 'story says' : 'stories say'} so` : 'First draft'); await wait(2200); if (!mine()) return;
  show(c.headline, 'Checked against the records', E.check(c, last, readHeadline(c, c.headline)).verdict); await wait(2600); if (!mine() || !best) return;
  show(best, 'Final outcome, all records in', 'true');
}
function drawBest() {
  const b = E.strongest(c, step);
  morph($('best'), b.text || 'The records do not support any headline yet.');
  $('rests').innerHTML = b.rests.length ? `<h3 class="quiet">What it rests on</h3><ul>${[...b.rests, ...(b.claims[0]?.place === 'all' ? b.also.slice(0, 1).map(x => `Also true: ${x}`) : [])].map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
  $('need').innerHTML = b.need.length ? `<h3 class="quiet">To say something stronger, you need</h3><ul>${b.need.map(x => `<li><b>${esc(x.what[0].toUpperCase() + x.what.slice(1))}.</b> That would show ${esc(x.unlocks)}.</li>`).join('')}</ul>` : '<p class="small">You have every record for both periods.</p><br>';
  $('use-best').disabled = $('write').disabled = !b.text;
  if ($('written').dataset.at !== c.id + step) { $('written').innerHTML = ''; $('written').dataset.at = c.id + step; }
}

const short = n => n >= 10000 ? `${E.fmt(Math.round(n / 100) / 10)}K` : E.fmt(n);
function count(el, to) {
  const from = Number(el.dataset.n ?? 0), sign = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${E.fmt(Math.round(Math.abs(v) * 10) / 10)}%`; el.dataset.n = to;
  if (calm || from === to) { el.textContent = sign(to); return; }
  const t0 = performance.now(), run = ++el.run || (el.run = 1);
  (function tick(t) { const k = Math.min(1, Math.max(0, (t - t0) / 1000)), e = 1 - (1 - k) ** 3; if (el.run !== run) return; el.textContent = sign(k < 1 ? Math.round(from + (to - from) * e) : to); if (k < 1) requestAnimationFrame(tick); })(t0);
}
const H = 200;
function drawCharts() {
  const one = c.places.find(p => E.measure(c, step, { measure: 'rate', place: p.id }).ok) || c.places[0];
  const many = c.places.length > 1, verb = c.use.made ? 'made' : 'used';
  const list = [
    { m: 'rate', place: one.id, who: 'Ask about efficiency', q: `${E.rateName(c)}, ${one.name}`, unit: `${c.use.unit} per ${c.output.one}` },
    { m: 'use', place: one.id, who: 'Ask about the real amount', q: `Total ${c.use.noun} ${verb}, ${one.name}`, unit: c.use.unit },
    ...(many ? [{ m: 'use', place: 'all', who: 'Ask about the whole company', q: `Total ${c.use.noun} ${verb}, ${E.allName(c)}`, unit: c.use.unit }] : []),
  ];
  const box = $('charts');
  if (box.dataset.case !== c.id + c.headline + one.id) { box.dataset.case = c.id + c.headline + one.id; box.innerHTML = list.map(x => `<div class="card chart"><p class="who">${esc(x.who)}</p><h3>${esc(x.q[0].toUpperCase() + x.q.slice(1))}</h3><p class="big"><span></span> <small></small></p><div class="plot"><svg></svg>${[0, 1].map(() => `<div class="col"></div>`).join('')}</div><div class="axis"><span>Period 1</span><span>Period 2</span></div>${x.place === 'all' ? `<div class="legend">${c.places.map((p, i) => `<span class="${KEY[i]}"><i></i>${esc(p.name)}</span>`).join('')}</div>` : ''}</div>`).join(''); void box.offsetHeight; }
  $('charts-title').textContent = many ? 'Same records, three questions' : 'Same records, two questions';
  const rate = E.measure(c, step, { measure: 'rate', place: one.id }), use = E.measure(c, step, { measure: 'use', place: one.id });
  $('charts-sub').textContent = rate.ok && use.ok && rate.change < 0 && use.change >= 0 ? `At ${E.placeName(c, one.id)}, ${E.rateName(c)} went down, but the total ${use.change > 0 ? 'went up' : 'did not fall'}. Both are true.` : 'One percentage can be right for one question and wrong for another.';
  const live = E.readingsAt(c, step);
  list.forEach((x, n) => {
    const card = box.children[n], r = E.measure(c, step, { measure: x.m, place: x.place }), big = card.querySelector('.big span'), cols = [...card.querySelectorAll('.col')], parts = x.place === 'all' ? c.places : [one];
    const val = (p, t) => x.m === 'rate' ? (r.ok ? r.levels[t] : null) : live.find(a => a.place === p.id && a.what === 'use' && a.period === t)?.value ?? null;
    // Leave room for what is still to come, so bars do not jump when it arrives.
    const all = x.place === 'all' ? [0, 1].map(t => c.places.reduce((s, p) => s + Math.max(0, ...c.readings.filter(a => a.place === p.id && a.what === 'use' && a.period === t).map(a => a.value)), 0)) : [val(one, 0) || 0, val(one, 1) || 0];
    const max = Math.max(...all, 1e-9);
    cols.forEach((col, t) => {
      if (col.children.length !== parts.length + 1) col.innerHTML = parts.map(() => '<div class="seg"></div>').join('') + '<span class="cap"></span>', void col.offsetHeight;
      let sum = 0, h = 0, gap = false;
      parts.forEach((p, i) => { const v = val(p, t), seg = col.children[i], tall = v === null ? 46 : v / max * H; gap ||= v === null; seg.className = `seg ${KEY[c.places.indexOf(p)]}${v === null ? ' ghost' : ''}${i === parts.length - 1 ? ' top' : ''}`; seg.style.height = `${tall}px`; sum += v || 0; h += tall + (i ? 2 : 0); seg.dataset.tip = v === null ? `${p.name}: no record yet` : `${p.name}, period ${t + 1}: ${E.fmt(v)} ${x.unit}`; });
      const cap = col.lastElementChild; cap.textContent = gap ? sum ? `${short(sum)} + ?` : '?' : E.fmt(sum); cap.style.bottom = `${h + 6}px`; col.dataset.h = h;
    });
    const unit = card.querySelector('.big small');
    if (r.ok) { count(big, Math.round(r.change * 10) / 10); unit.textContent = x.unit; } else { big.run = (big.run || 0) + 1; big.textContent = '?'; delete big.dataset.n; unit.textContent = 'not known yet'; }
    // A curve from the first bar to the second shows which way it went.
    const key = JSON.stringify([c.id, r.levels, box.clientWidth]), svg = card.querySelector('svg');
    if (svg.dataset.key !== key) { svg.dataset.key = key; svg.innerHTML = '';
      if (r.ok) { const w = svg.clientWidth, base = svg.clientHeight, [x1, x2] = cols.map(k => k.offsetLeft + 22), [y1, y2] = cols.map(k => base - Number(k.dataset.h)), sx = x1 + 30, ex = x2 - 32, up = Math.min(y1, y2) , cy = r.change < 0 ? y1 - 4 : y2 - 4;
        svg.innerHTML = `<path pathLength="1" d="M${sx} ${y1 + 8} Q${(sx + ex) / 2} ${cy} ${ex} ${y2 + 8}"/><path class="head" d="M${ex - 8} ${y2 + (r.change < 0 ? 0 : 4)} L${ex} ${y2 + 8} L${ex - 9} ${y2 + (r.change < 0 ? 11 : 14)}"/>`; } }
  });
}

function drawTable(now) {
  const live = new Set(E.readingsAt(c, step).map(r => r.id)), name = id => c.docs.find(d => d.id === id)?.name;
  const cell = (p, what, t) => { const all = c.readings.filter(r => r.at <= step && r.place === p.id && r.what === what && r.period === t); return all.length ? [...all].sort((a, b) => live.has(b.id) - live.has(a.id)).map(r => live.has(r.id) ? `${E.fmt(r.value)} ${esc(c[what].unit)}<small class="small">${esc(name(r.doc))}</small>` : `<s>${E.fmt(r.value)}, replaced</s>`).join('') : `<span class="miss">Missing</span>`; };
  const cap = s => s[0].toUpperCase() + s.slice(1);
  $('table').innerHTML = `<table><thead><tr><th></th>${['use', 'output'].flatMap(w => [1, 2].map(t => `<th>${esc(cap(c[w].noun))}, period ${t}</th>`)).join('')}</tr></thead><tbody>${c.places.map(p => `<tr><th>${esc(p.name)}</th>${['use', 'output'].flatMap(w => [0, 1].map(t => `<td>${cell(p, w, t)}</td>`)).join('')}</tr>`).join('')}</tbody></table><p class="small">The periods are ${esc(c.length)}.</p>`;
}

// ---------- records: a correction pushes the old file out ----------
function drawRecords(now) {
  const box = $('records'), was = new Map([...box.children].map(k => [k.dataset.id, k.getBoundingClientRect()])), here = c.docs.filter(d => d.kind !== 'story' && d.at <= step);
  const fixOf = d => { const r = c.readings.find(x => x.at <= step && x.replaces && c.readings.find(o => o.id === x.replaces).doc === d.id && x.doc !== d.id); return r && c.docs.find(x => x.id === r.doc); };
  const strike = d => c.readings.filter(r => r.doc === d.id && c.readings.some(x => x.replaces === r.id && x.at <= step)).reduce((t, r) => { const v = r.value.toLocaleString('en-GB'); return t.replace(v, `<s>${v}</s>`); }, esc(d.text));
  const order = here.filter(d => !fixOf(d)).sort((a, b) => b.at - a.at).concat(here.filter(fixOf));
  const html = order.map(d => { const fix = fixOf(d), fixes = c.readings.some(r => r.doc === d.id && r.replaces && r.at <= step);
    const mark = fix ? `Partly replaced${d.cited ? `. Still cited ${d.cited} times` : ''}` : d.kind === 'check' ? 'A check, not a new measurement' : fixes ? `Use this one${d.cited ? `. Cited ${d.cited === 1 ? 'once' : `${d.cited} times`}` : ''}` : 'Original record';
    return `<div class="doc ${fix ? 'old' : ''} ${d.kind} ${d.at === step && step ? 'new' : ''}" data-id="${d.id}"><b>${esc(d.name)}</b><p>${strike(d)}</p><span class="mark">${esc(mark)}</span></div>`; }).join('');
  if (box.dataset.was !== html) {
    box.dataset.was = html; box.innerHTML = html || '<p class="sub">No original records yet.</p>';
    if (!calm && was.size) for (const k of box.children) { const a = was.get(k.dataset.id), b = k.getBoundingClientRect(), rest = k.classList.contains('old') ? 'rotate(-2.5deg) scale(.95)' : 'none';
      k.animate(a ? [{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px)` }, { transform: rest }] : [{ transform: 'translateX(-60px) scale(.9)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 850, easing: 'cubic-bezier(.3,1.25,.4,1)' }); }
  }
  const d = here.find(x => x.confirms); $('expert').hidden = !d;
  if (d) { const k = E.covers(c, d, reading.claims), place = c.places.find(p => p.id === d.confirms.place).name;
    $('expert').innerHTML = `<b>Does the expert prove the headline? No.</b> The team checked how much ${esc(c[d.confirms.what].noun)} the ${esc(place)} made. ${k.touches ? `That supports ${k.touches} of the ${k.of} sets of figures this headline needs.` : `This headline needs ${k.of} sets of figures, and the expert checked none of them.`} It says nothing about how much ${esc(c.use.noun)} anyone used, and nothing about the other ${esc(c.placeWord)}.`; }
}

// ---------- five stories collapse into one ----------
function drawStories() {
  const stories = c.docs.filter(d => d.kind === 'story'), box = $('trace-box'); box.hidden = !stories.length; if (!stories.length) return;
  const n = stories.length, word = ['', 'One story', 'Two stories', 'Three stories', 'Four stories', 'Five stories'][n] || `${n} stories`;
  $('trace-title').textContent = `${word}. How many sources?`; $('trace-sub').textContent = 'Each story says where it got the number. Follow them back.';
  $('stage').className = ''; $('stage').style.height = ''; $('trace-out').className = ''; $('trace-out').innerHTML = '';
  $('stories').innerHTML = stories.map(d => `<div class="story" data-id="${d.id}"><b>${esc(d.name)}</b><p>${esc(d.text).replace(/\d+(\.\d+)?%/g, '<mark>$&</mark>')}</p></div>`).join('');
  $('stage').querySelector('svg').innerHTML = '<defs><linearGradient id="flow" gradientUnits="userSpaceOnUse" x1="0" x2="900"><stop stop-color="#ff4d0d"/><stop offset="1" stop-color="#ffb648"/></linearGradient></defs>';
}
async function runTrace() {
  const mine = c, go = runTrace.go = (runTrace.go || 0) + 1, same = () => mine === c && go === runTrace.go; drawStories();
  const stories = c.docs.filter(d => d.kind === 'story'); if (!stories.length) return;
  $('retrace').disabled = true;
  if (!trace) {
    const r = await ai('stories', { frame: frame(c), origins: c.origins.map(({ id, name }) => ({ id, name })), stories: stories.map(({ id, name, text }) => ({ id, name, text })) }); if (!same()) return; trace = (r.out && cleanStories(c, r.out)) || readStories(c); trace.by = r.out ? r.by : '';
  }
  const o = E.origins(c, trace.links), stage = $('stage'), svg = stage.querySelector('svg'), cards = new Map([...$('stories').children].map(k => [k.dataset.id, k]));
  // Layout positions, not screen ones, so scrolling in the middle does no harm.
  const box = { width: stage.clientWidth, height: stage.clientHeight }, mid = k => [k.offsetLeft + k.offsetWidth / 2, k.offsetTop + k.offsetHeight / 2, k.offsetHeight / 2];
  for (const d of stories) {
    const to = cards.get(trace.links[d.id]); cards.get(d.id).classList.add('hit'); if (!to) continue;
    const [x1, y1, h1] = mid(cards.get(d.id)), [x2, y2, h2] = mid(to), side = Math.abs(x1 - x2) > 60, r1 = x1 + to.offsetWidth / 2 + 3, p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('pathLength', 1); p.setAttribute('d', side ? `M${x1} ${y1 + h1 - 6} C${x1} ${y1 + h1 + 60} ${x2} ${y2 + h2 + 60} ${x2} ${y2 + h2 - 6}` : `M${r1} ${y1 - 8} C${r1 + 44} ${y1 - 8} ${r1 + 44} ${y2 + 8} ${r1} ${y2 + 8}`);
    svg.append(p); void p.getBoundingClientRect(); p.classList.add('on'); await wait(420); if (!same()) return;
  }
  await wait(500); if (!same()) return;
  const unclear = o.unclear.length, roots = o.traced.length + unclear, name = o.traced.length === 1 && !unclear ? c.origins.find(x => x.id === o.traced[0]).name : '';
  $('origin').innerHTML = `<span>${roots}</span><b>${esc(name || (roots === 1 ? 'source' : o.traced.length ? 'starting points at most' : 'stories that do not show a source'))}</b>${stories.length} ${stories.length === 1 ? 'story' : 'stories'}, ${o.traced.length === 1 && !unclear ? 'one starting point' : `${unclear} with no source given`}`;
  svg.querySelectorAll('path').forEach(p => p.style.opacity = 0);
  const cx = box.width / 2, cy = 24 + $('origin').offsetHeight / 2;
  stage.style.height = `${box.height}px`; void stage.offsetHeight; stage.classList.add('in'); stage.style.height = `${$('origin').offsetHeight + 64}px`;
  [...cards.values()].forEach((k, i) => { const [x, y, h] = mid(k), w = k.offsetWidth, turnBy = (i - (stories.length - 1) / 2) * 7; k.style.transform = `translate(${cx - x}px,${cy - y}px) rotate(${turnBy}deg) scale(${Math.min(1.5, $('origin').offsetWidth / w)},${$('origin').offsetHeight / (h * 2)})`; });
  const label = id => c.docs.find(d => d.id === id)?.name || c.origins.find(x => x.id === id)?.name, small = Object.entries(trace.small || {})[0];
  $('trace-out').innerHTML = `<div class="card"><h3>Who copied whom</h3><ul>${stories.map(d => `<li><b>${esc(d.name)}</b> ${trace.links[d.id] ? `got it from <b>${esc(label(trace.links[d.id]))}</b>` : 'does not say where it got the number'}</li>`).join('')}</ul></div><div class="card"><h3>What the copies lost</h3>${small ? `<p>The ${esc(label(small[0]).toLowerCase())}'s small print says the number is ${esc(E.measureName(c, small[1].measure))} at ${esc(E.placeName(c, small[1].place))}. The stories that followed left that out.</p>` : '<p>No story explains what was measured, or where.</p>'}<br><p><b>${stories.length === 1 ? '1 story adds' : `${stories.length} stories add`} 0 new measurements.</b> Only the original records can prove the number.</p><p class="small">Traced by ${trace.by ? 'live AI' : 'simple word rules'}.</p></div>`;
  $('trace-out').className = 'on'; await wait(900); $('retrace').disabled = false;
}

// ---------- the shortcuts people use ----------
function shortcuts() {
  const said = reading.claims.find(x => x.percent !== null)?.percent ?? null, stories = c.docs.filter(d => d.kind === 'story'), agree = stories.filter(d => said !== null && new RegExp(`\\b${String(said).replace('.', '\\.')}%`).test(d.text)).length;
  // Trust the most-cited file: a correction loses to an older file with more citations.
  const cite = r => c.docs.find(d => d.id === r.doc).cited || 0, popular = { ...c, readings: c.readings.filter(r => !r.replaces || cite(r) >= cite(c.readings.find(o => o.id === r.replaces))) };
  return { agree, n: stories.length, count: agree * 2 > stories.length ? 'true' : 'wrong', cited: E.check(popular, step, reading), popular };
}
function drawShortcuts(now) {
  const s = shortcuts(), best = E.strongest(s.popular, step).text, real = E.strongest(c, step).text;
  $('shortcuts-sub').textContent = `The same headline, judged three ways at ${step === 3 ? 'the end' : c.steps[step].name}.`;
  $('shortcuts').innerHTML = `<div class="card"><h3>Count the stories</h3>${stamp(s.count, s.count === 'true' ? 'Print it' : 'Do not print')}<p>${s.agree} of ${s.n} stories give this number. Copies count as proof.</p></div>
    <div class="card"><h3>Trust the most-cited file</h3>${stamp(s.cited.verdict)}<p>${best !== real ? `It would still print: “${esc(best)}” The correction never reaches it.` : 'The same as checking the records, until someone corrects a file.'}</p></div>
    <div class="card ours"><h3>Safe to Print</h3>${stamp(now.verdict)}<p>Checks the exact question against the newest original records.</p></div>`;
}

// ---------- the question bar ----------
// The plan stays when the clock moves, so the answer changes with the records.
let asked = null, asking = 0;
async function question(q) {
  q = q.trim(); if (!q) return;
  const mine = ++asking, at = step, k = c; $('q').value = q; asked = { q, waiting: true }; $('q-go').disabled = true; drawAnswer();
  const r = await ai('ask', { frame: frame(k), docs: onDesk(k, at).map(({ id, kind, name, text }) => ({ id, kind, name, text })), question: q }, { pressed: true });
  if (mine !== asking || k !== c) return;
  const plan = r.out && cleanAsk(k, at, q, r.out); $('q-go').disabled = false;
  asked = { q, plan: plan || ruleAsk(k, q), live: !!plan, why: r.error }; drawAnswer(); health();
}
const marked = l => { let t = l.text; const spots = l.marks.map(m => [t.indexOf(m), m.length]).filter(x => x[0] >= 0).sort((a, b) => a[0] - b[0]); let out = '', end = 0; for (const [i, n] of spots) { if (i < end) continue; out += `${esc(t.slice(end, i))}<mark>${esc(t.slice(i, i + n))}</mark>`; end = i + n; } return out + esc(t.slice(end)); };
function drawAnswer() {
  const box = $('q-out'); if (!asked) { box.innerHTML = ''; box.dataset.was = ''; return; }
  if (asked.waiting) { box.dataset.was = ''; box.innerHTML = '<p class="waiting">Reading the reports…</p>'; return; }
  const a = answer(c, step, asked.plan, (trace || readStories(c)).links), clock = c.steps[step].name, by = a.by === 'code' ? `${asked.live ? 'AI read your question. ' : 'Live AI did not answer, so simple word rules read your question. '}Code found the answer in the reports.` : asked.plan?.kind === 'none' ? 'AI read every report on the desk and found nothing that answers this.' : a.by === 'ai' ? 'AI wrote this answer. Code checked that the marked lines are really there.' : asked.why || 'Live AI did not give a usable answer.';
  const html = a.stale ? `<p class="small">${esc(asked.q)}</p><p>The reports have changed since you asked this.</p><div class="row"><button type="button" id="q-again">Ask again now</button></div>`
    : `<p class="small">${esc(asked.q)} <b>${clock === 'After' ? 'At the end' : `At ${esc(clock)}`}</b></p>${a.lead ? `<p class="lead-line">${esc(a.lead)}</p>` : ''}${a.text.map(t => `<p>${esc(t)}</p>`).join('')}${a.sums.length ? `<div class="sums">${a.sums.map(t => `<p>${esc(t)}</p>`).join('')}</div>` : ''}${a.lines.length ? `<h3 class="quiet">Where it says so</h3><div class="lines">${a.lines.map(l => `<blockquote><b>${esc(l.name)}</b><p>${marked(l)}</p>${l.note ? `<small>${esc(l.note)}</small>` : ''}</blockquote>`).join('')}</div>` : ''}<p class="small by">${esc(by)}</p>`;
  if (box.dataset.was === html) return; box.dataset.was = html; box.innerHTML = `<div class="card">${html}<button type="button" id="q-close" aria-label="Close this answer">×</button></div>`;
  $('q-close').onclick = () => { asked = null; $('q').value = ''; drawAnswer(); $('q').focus(); }; if ($('q-again')) $('q-again').onclick = () => question(asked.q);
}
$('q-form').onsubmit = e => { e.preventDefault(); question($('q').value); };
$('q-tries').onclick = e => { const b = e.target.closest('button'); if (b && !$('q-go').disabled) question(b.textContent); };

// ---------- moving about ----------
// One view at a time. Charts and story lines are measured, so draw them when shown.
const panels = [...document.querySelectorAll('.panel')];
function view(id) { for (const p of panels) p.hidden = p.id !== id; for (const b of $('views').children) b.setAttribute('aria-selected', b.dataset.id === id); if (id === 'v-charts') drawCharts(); }
$('views').innerHTML = panels.map(p => `<button type="button" role="tab" data-id="${p.id}">${p.dataset.name}</button>`).join(''); $('views').onclick = e => { const b = e.target.closest('button'); if (b) view(b.dataset.id); }; view('v-desk');
function open(next) {
  c = next; step = 0; trace = null; asked = null; asking++; $('q').value = ''; $('q-go').disabled = false; stop(); drawTries(); draw(); drawStories(); read(c.headline, { pressed: false }); seen = false; watch();
  $('room').scrollIntoView();
}
function drawTries() {
  $('tries').innerHTML = c.tries.map(t => `<button type="button">${esc(t)}</button>`).join('');
  $('tries').querySelectorAll('button').forEach(b => b.onclick = () => { read(b.textContent); document.querySelector('.paper').scrollIntoView({ block: 'center' }); });
  $('q-tries').innerHTML = (c.asks || []).map(t => `<button type="button">${esc(t)}</button>`).join('');
  $('tries-box').hidden = c.tries.length < 2; frontPage();
  $('play').hidden = c.steps.length < 2;
  document.querySelector('header h1').innerHTML = `${c.id === 'riverloom' ? 'Five stories say 40%.' : 'Three stories say 25%.'}<br><em>Can you print it?</em>`;
}
function go(i) { step = i; draw(); }
function stop() { clearTimeout(playing); playing = 0; $('steps').classList.remove('playing'); $('play').textContent = 'Play the story'; }
const PACE = 6500;
$('play').onclick = () => {
  if (playing) return stop();
  $('play').textContent = 'Stop'; $('room').scrollIntoView(); read(c.headline, { quick: true }); go(0);
  $('steps').style.setProperty('--wait', `${PACE}ms`); $('steps').classList.add('playing');
  const next = () => { if (step >= c.steps.length - 1) return stop(); go(step + 1); playing = setTimeout(next, PACE); }; playing = setTimeout(next, PACE);
};
$('steps').onclick = e => { const b = e.target.closest('button'); if (b) { stop(); go(Number(b.dataset.i)); } };
$('ask').onsubmit = e => { e.preventDefault(); read($('headline').value); };
$('headline').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); read($('headline').value); } };
$('reading').onchange = e => {
  const { i, k } = e.target.dataset, x = reading.claims[i], v = e.target.value; x[k] = k === 'percent' ? (v === '' ? null : Math.abs(Number(v))) : v || null; if (k === 'place') delete x.assumed; second = ''; draw();
};
$('use-best').onclick = () => { read(E.strongest(c, step).text); document.querySelector('.paper').scrollIntoView({ block: 'center' }); };
$('write').onclick = async () => {
  const b = E.strongest(c, step), at = c.id + step, box = $('written'); $('write').disabled = true; box.innerHTML = '<p class="small">Writing…</p>'; box.dataset.at = at;
  const r = await ai('write', { frame: frame(c), facts: b.rests, safest: b.text }, { pressed: true }), lines = keepSafe(c, step, r.out?.headlines);
  if (c.id + step !== at) return; $('write').disabled = false;
  const mine = lines.length ? lines : keepSafe(c, step, plainLines(b));
  box.innerHTML = `<ul>${mine.map(l => `<li><button type="button">${esc(l)}</button></li>`).join('')}</ul><p class="small">${lines.length ? `Written by live AI, then checked by code. ${(r.out.headlines.length - lines.length) ? `${r.out.headlines.length - lines.length} failed the check and ${r.out.headlines.length - lines.length === 1 ? 'is' : 'are'} not shown.` : 'All passed.'}` : 'Made by a fixed pattern, because live AI did not give a usable line.'}</p>`;
  box.querySelectorAll('button').forEach(k => k.onclick = () => read(k.textContent)); health();
};
const plainLines = b => [b.text, ...(b.claims.length === 1 ? b.rests.map(x => `${c.company}: ${x[0].toLowerCase()}${x.slice(1)}`) : []), ...(b.claims.length === 2 ? [b.rests.map((x, i) => i ? x[0].toLowerCase() + x.slice(1) : x.replace(/\.$/, '')).join(', but ')] : [])];
$('retrace').onclick = runTrace;
$('look').onclick = () => look(document.documentElement.dataset.look === 'dark' ? 'light' : 'dark');
function look(v) { document.documentElement.dataset.look = v; try { localStorage.setItem('look', v); } catch { /* still works */ } }
let seen = false, eye;
function watch() { eye?.disconnect(); eye = new IntersectionObserver(x => { if (x[0].isIntersecting && !seen) { seen = true; runTrace(); } }, { threshold: 0.5 }); eye.observe($('stories')); }
document.addEventListener('pointerover', e => { const s = e.target.closest?.('[data-tip]'), t = $('tip'); t.hidden = !s; if (s) { t.textContent = s.dataset.tip; const r = s.getBoundingClientRect(); t.style.left = `${Math.min(innerWidth - 250, Math.max(8, r.left - 40))}px`; t.style.top = `${Math.max(8, r.top - 46)}px`; } });
let sizing; addEventListener('resize', () => { clearTimeout(sizing); sizing = setTimeout(() => { fitBox(); drawCharts(); if (seen && $('stage').classList.contains('in')) runTrace(); }, 250); });

const other = document.createElement('button'); other.type = 'button'; other.textContent = 'Try a second story'; other.onclick = () => { const next = c.id === 'riverloom' ? CASES.swiftlane : CASES.riverloom; open(next); other.textContent = next.id === 'riverloom' ? 'Try a second story' : 'Back to the first story'; }; document.querySelector('header .row').append(other);
look(document.documentElement.dataset.look); drawTries(); draw(); drawStories(); watch(); wake().then(() => read(headline, { pressed: false }));
fetch('results.json').then(r => r.json()).then(r => { $('bench').textContent = `Tested on ${r.cases.toLocaleString('en-GB')} made-up cases with gaps, copies and corrections. Counting stories gave the right verdict ${r.count}% of the time, trusting the most-cited file ${r.cited}%, and checking the records ${r.ours}%. This measures the checking, not how well AI reads.`; }).catch(() => {});
